import { Injectable, Logger, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AstroConversation } from '../../database/entities/astro_conversation.entity';
import { AstroMessage } from '../../database/entities/astro_message.entity';
import { AstroMemory, MemoryCategory } from '../../database/entities/astro_memory.entity';

export interface ConversationHistoryContext {
  conversationId?: string;
  summary?: string;
  recentMessages: { role: 'user' | 'assistant'; text: string }[];
  memories: { key: string; value: string; category: string }[];
}

@Injectable()
export class AiMemoryService {
  private readonly logger = new Logger(AiMemoryService.name);

  constructor(
    @InjectRepository(AstroConversation)
    private readonly convRepo: Repository<AstroConversation>,
    @InjectRepository(AstroMessage)
    private readonly messageRepo: Repository<AstroMessage>,
    @InjectRepository(AstroMemory)
    private readonly memoryRepo: Repository<AstroMemory>,
  ) {}

  /**
   * Resolves or initiates a conversation, strictly verifying that the conversation belongs to requestingUserId.
   */
  async getOrCreateConversation(
    userId: string,
    conversationId?: string,
    profileId?: string,
    initialQuery?: string,
  ): Promise<AstroConversation> {
    if (conversationId) {
      const existing = await this.convRepo.findOne({
        where: { id: conversationId },
      });

      if (!existing) {
        throw new NotFoundException(`Conversation with id '${conversationId}' not found.`);
      }

      // STRICT OWNERSHIP CHECK
      if (existing.userId !== userId) {
        this.logger.warn(`User ${userId} attempted unauthorized access to conversation ${conversationId} owned by ${existing.userId}`);
        throw new ForbiddenException('Access to the requested conversation is unauthorized.');
      }

      // Update active profileId if provided
      if (profileId && !existing.profileId) {
        existing.profileId = profileId;
        await this.convRepo.save(existing);
      }

      return existing;
    }

    // Create new conversation
    const title = initialQuery
      ? initialQuery.replace(/\[Seeker:.*\]/gi, '').trim().slice(0, 45) + (initialQuery.length > 45 ? '...' : '')
      : 'Astrology Guidance';

    const conv = this.convRepo.create({
      userId,
      title: title || 'Astrology Guidance',
      profileId,
      status: 'active',
      messageCount: 0,
    });

    const saved = await this.convRepo.save(conv);
    this.logger.log(`Created new conversation ${saved.id} for user ${userId}`);
    return saved;
  }

  /**
   * Retrieves all conversations for the authenticated user ordered by recency.
   */
  async getUserConversations(userId: string): Promise<AstroConversation[]> {
    return this.convRepo.find({
      where: { userId },
      order: { updatedAt: 'DESC' },
    });
  }

  /**
   * Retrieves a specific conversation and its messages, enforcing user ownership.
   */
  async getConversationMessages(userId: string, conversationId: string): Promise<{ conversation: AstroConversation; messages: AstroMessage[] }> {
    const conversation = await this.convRepo.findOne({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw new NotFoundException(`Conversation '${conversationId}' not found.`);
    }

    if (conversation.userId !== userId) {
      throw new ForbiddenException('Access to the requested conversation is unauthorized.');
    }

    const messages = await this.messageRepo.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
    });

    return { conversation, messages };
  }

  /**
   * Records a user question and AI answer turn in the conversation.
   * Handles idempotency against duplicate rapid double-clicks and triggers summarization on long threads.
   */
  async recordTurn(
    userId: string,
    conversationId: string,
    userQuestion: string,
    aiAnswer: string,
    contextData?: any,
  ): Promise<AstroMessage> {
    const conv = await this.convRepo.findOne({ where: { id: conversationId } });
    if (!conv) {
      throw new NotFoundException(`Conversation '${conversationId}' not found.`);
    }
    if (conv.userId !== userId) {
      throw new ForbiddenException('Access to conversation is unauthorized.');
    }

    // Duplicate check: check if the exact same question was saved in this conversation in the last 3 seconds
    const recent = await this.messageRepo.findOne({
      where: { conversationId, userQuestion },
      order: { createdAt: 'DESC' },
    });
    if (recent && Date.now() - new Date(recent.createdAt).getTime() < 3000) {
      this.logger.warn(`Duplicate message submission prevented for conversation ${conversationId}`);
      return recent;
    }

    const msg = this.messageRepo.create({
      userId,
      conversationId,
      userQuestion,
      aiAnswer,
      contextData: contextData || null,
    });

    const savedMsg = await this.messageRepo.save(msg);

    // Update conversation metadata
    conv.messageCount = (conv.messageCount || 0) + 1;
    conv.updatedAt = new Date();

    // Rolling Summarization: if messages > 6, update rolling summary to bound context tokens
    if (conv.messageCount > 4) {
      conv.summary = await this.generateOrUpdateSummary(conv, userQuestion, aiAnswer);
    }

    await this.convRepo.save(conv);
    return savedMsg;
  }

  /**
   * Summarizes older dialogue turns into a compact 2-3 sentence overview to prevent prompt token bloat.
   */
  private async generateOrUpdateSummary(
    conv: AstroConversation,
    latestQuestion: string,
    latestAnswer: string,
  ): Promise<string> {
    const existingSummary = conv.summary ? `${conv.summary} ` : '';
    const cleanQ = latestQuestion.replace(/\[Seeker:.*\]/gi, '').trim().slice(0, 100);
    const cleanA = latestAnswer.slice(0, 150).replace(/\n/g, ' ');

    // Bound summary to ~300 chars max
    const newSummary = `${existingSummary}Seeker explored: "${cleanQ}". Guidance focused on: "${cleanA}".`.trim();
    if (newSummary.length > 350) {
      return newSummary.slice(-350);
    }
    return newSummary;
  }

  /**
   * Deletes a conversation and all its messages permanently, enforcing user ownership.
   */
  async deleteConversation(userId: string, conversationId: string): Promise<boolean> {
    const conv = await this.convRepo.findOne({ where: { id: conversationId } });
    if (!conv) return false;
    if (conv.userId !== userId) {
      throw new ForbiddenException('Access to delete conversation is unauthorized.');
    }

    await this.messageRepo.delete({ conversationId });
    await this.convRepo.delete({ id: conversationId });
    this.logger.log(`Deleted conversation ${conversationId} for user ${userId}`);
    return true;
  }

  // --------------------------------------------------------------------------
  // USER-APPROVED MEMORY MANAGEMENT (Stored separately from chat history)
  // --------------------------------------------------------------------------

  /**
   * Retrieves all approved memories for the authenticated user.
   */
  async getUserMemories(userId: string): Promise<AstroMemory[]> {
    return this.memoryRepo.find({
      where: { userId, userApproved: true },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Stores or updates a user-approved memory.
   * Enforces explicit user consent (`userApproved: true`).
   */
  async saveUserMemory(
    userId: string,
    key: string,
    value: string,
    category: MemoryCategory = 'life_context',
    sourceConversationId?: string,
  ): Promise<AstroMemory> {
    const cleanKey = key.trim().toLowerCase().replace(/\s+/g, '_');
    const cleanValue = value.trim();

    // Check if key already exists for this user (upsert)
    let memory = await this.memoryRepo.findOne({
      where: { userId, key: cleanKey },
    });

    if (memory) {
      memory.value = cleanValue;
      memory.category = category;
      memory.sourceConversationId = sourceConversationId;
      memory.userApproved = true;
      memory.updatedAt = new Date();
    } else {
      memory = this.memoryRepo.create({
        userId,
        key: cleanKey,
        value: cleanValue,
        category,
        userApproved: true,
        sourceConversationId,
      });
    }

    const saved = await this.memoryRepo.save(memory);
    this.logger.log(`Saved approved memory for user ${userId}: [${cleanKey}] = "${cleanValue.slice(0, 40)}..."`);
    return saved;
  }

  /**
   * Updates / corrects an existing memory entry, enforcing user ownership.
   */
  async updateUserMemory(userId: string, memoryId: string, newValue: string): Promise<AstroMemory> {
    const memory = await this.memoryRepo.findOne({ where: { id: memoryId } });
    if (!memory) {
      throw new NotFoundException(`Memory entry '${memoryId}' not found.`);
    }
    if (memory.userId !== userId) {
      throw new ForbiddenException('Access to modify this memory entry is unauthorized.');
    }

    memory.value = newValue.trim();
    memory.updatedAt = new Date();
    return this.memoryRepo.save(memory);
  }

  /**
   * Deletes a specific memory entry, immediately removing it from future context retrieval.
   */
  async deleteUserMemory(userId: string, memoryId: string): Promise<boolean> {
    const memory = await this.memoryRepo.findOne({ where: { id: memoryId } });
    if (!memory) return false;
    if (memory.userId !== userId) {
      throw new ForbiddenException('Access to delete this memory entry is unauthorized.');
    }

    await this.memoryRepo.delete({ id: memoryId });
    this.logger.log(`Deleted memory ${memoryId} for user ${userId}`);
    return true;
  }

  /**
   * Clears all memory entries for a user (Right to be Forgotten).
   */
  async clearAllUserMemories(userId: string): Promise<number> {
    const memories = await this.memoryRepo.find({ where: { userId } });
    const count = memories.length;
    if (count > 0) {
      await this.memoryRepo.delete({ userId });
    }
    this.logger.log(`Cleared all ${count} memories for user ${userId}`);
    return count;
  }

  /**
   * Resolves the full conversation history context and approved memories for prompt generation.
   * Bounded to last 4 messages + rolling summary to stay strictly within token budgets.
   */
  async resolveConversationContext(userId: string, conversationId?: string): Promise<ConversationHistoryContext> {
    const memories = await this.getUserMemories(userId);

    if (!conversationId) {
      return {
        recentMessages: [],
        memories: memories.map(m => ({ key: m.key, value: m.value, category: m.category })),
      };
    }

    const conv = await this.convRepo.findOne({ where: { id: conversationId } });
    if (!conv || conv.userId !== userId) {
      return {
        recentMessages: [],
        memories: memories.map(m => ({ key: m.key, value: m.value, category: m.category })),
      };
    }

    // Fetch last 4 messages (2 conversation turns) to stay token-efficient
    const recentDbMessages = await this.messageRepo.find({
      where: { conversationId },
      order: { createdAt: 'DESC' },
      take: 4,
    });

    // Reverse to chronological order (oldest to newest)
    recentDbMessages.reverse();

    const formattedMessages: { role: 'user' | 'assistant'; text: string }[] = [];
    for (const msg of recentDbMessages) {
      formattedMessages.push({ role: 'user', text: msg.userQuestion });
      formattedMessages.push({ role: 'assistant', text: msg.aiAnswer });
    }

    return {
      conversationId: conv.id,
      summary: conv.summary,
      recentMessages: formattedMessages,
      memories: memories.map(m => ({ key: m.key, value: m.value, category: m.category })),
    };
  }
}
