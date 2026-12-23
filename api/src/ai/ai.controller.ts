import { Controller, Post, Get, Patch, Body, Query, Req, Param, Delete, UseGuards, HttpCode, BadRequestException } from '@nestjs/common';
import { AiService } from './ai.service';
import { AuthGuard } from '../auth/auth.guard';
import { KnowledgeIngestionService } from './knowledge/knowledge-ingestion.service';
import { KnowledgeRetrievalService } from './knowledge-retrieval.service';
import { AiChatValidator } from './validators/ai-chat.validator';
import { MemoryCategory } from '../database/entities/astro_memory.entity';

@Controller('ai')
@UseGuards(AuthGuard)
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly ingestionService: KnowledgeIngestionService,
    private readonly retrievalService: KnowledgeRetrievalService,
  ) {}

  @Post(['ask', 'ask-astro-baba'])
  @HttpCode(200)
  async askAstroBaba(
    @Req() req: any,
    @Body() rawBody: any,
  ) {
    // Strict validation of input parameters, length, language, ownership, and conversation ID
    const validated = AiChatValidator.validate(rawBody, req.user);

    return this.aiService.askAstroBaba(
      validated.question,
      validated.date,
      validated.location,
      {
        language: validated.language,
        userId: validated.userId,
        conversationId: validated.conversationId,
        saveMemoryConsent: validated.saveMemoryConsent,
        profileId: validated.profileId,
        birthDetails: validated.birthDetails,
        simpleMode: rawBody?.simpleMode === true,
      }
    );
  }

  // --------------------------------------------------------------------------
  // Milestone 6: Conversation History Management
  // --------------------------------------------------------------------------

  @Get('conversations')
  async getConversations(@Req() req: any) {
    const userId = req.user?.uid;
    const conversations = await this.aiService.getUserConversations(userId);
    return {
      success: true,
      count: conversations.length,
      conversations,
    };
  }

  @Get('conversations/:id')
  async getConversationDetails(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    const userId = req.user?.uid;
    const result = await this.aiService.getConversationMessages(userId, id);
    return {
      success: true,
      conversation: result.conversation,
      messages: result.messages,
    };
  }

  @Delete('conversations/:id')
  async deleteConversation(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    const userId = req.user?.uid;
    const success = await this.aiService.deleteConversation(userId, id);
    return {
      success,
      message: `Conversation ${id} deleted successfully.`,
    };
  }

  // --------------------------------------------------------------------------
  // Milestone 6: User-Approved Long-Term Memory Management
  // --------------------------------------------------------------------------

  @Get('memories')
  async getMemories(@Req() req: any) {
    const userId = req.user?.uid;
    const memories = await this.aiService.getUserMemories(userId);
    return {
      success: true,
      count: memories.length,
      memories,
    };
  }

  @Post('memories')
  async saveMemory(
    @Req() req: any,
    @Body('key') key: string,
    @Body('value') value: string,
    @Body('category') category?: MemoryCategory,
    @Body('conversationId') conversationId?: string,
  ) {
    const userId = req.user?.uid;
    if (!key || typeof key !== 'string' || key.trim().length === 0) {
      throw new BadRequestException('Memory "key" is required.');
    }
    if (!value || typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException('Memory "value" is required.');
    }

    const memory = await this.aiService.saveUserMemory(
      userId,
      key.trim(),
      value.trim(),
      category || 'life_context',
      conversationId,
    );

    return {
      success: true,
      message: 'Memory saved with verified user consent.',
      memory,
    };
  }

  @Patch('memories/:id')
  async updateMemory(
    @Req() req: any,
    @Param('id') id: string,
    @Body('value') value: string,
  ) {
    const userId = req.user?.uid;
    if (!value || typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException('Updated memory "value" is required.');
    }

    const updated = await this.aiService.updateUserMemory(userId, id, value.trim());
    return {
      success: true,
      message: 'Memory entry updated successfully.',
      memory: updated,
    };
  }

  @Delete('memories/:id')
  async deleteMemory(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    const userId = req.user?.uid;
    const success = await this.aiService.deleteUserMemory(userId, id);
    return {
      success,
      message: `Memory entry ${id} deleted. It will be excluded from future AI context retrieval.`,
    };
  }

  @Delete('memories')
  async clearAllMemories(@Req() req: any) {
    const userId = req.user?.uid;
    const deletedCount = await this.aiService.clearAllUserMemories(userId);
    return {
      success: true,
      deletedCount,
      message: 'All user memory records cleared successfully (Right to be Forgotten).',
    };
  }

  // --------------------------------------------------------------------------
  // Provider, Registry & Knowledge Endpoints
  // --------------------------------------------------------------------------

  @Get('provider-status')
  async getProviderStatus() {
    return this.aiService.getProviderStatus();
  }

  @Get('books-registry')
  async getBooksRegistry() {
    return this.ingestionService.getRegistryStats();
  }

  @Get('search-citations')
  async searchCitations(@Query('q') query: string) {
    if (!query) return { citations: [] };
    const citations = await this.retrievalService.retrieveBookCitations(query, 5);
    return {
      query,
      count: citations.length,
      citations,
    };
  }

  @Post('ingest-document')
  async ingestDocument(
    @Body('bookId') bookId: string,
    @Body('rawText') rawText: string,
    @Body('chapter') chapter?: string,
    @Body('section') section?: string,
    @Body('startPage') startPage?: number,
  ) {
    return this.ingestionService.ingestDocument({
      bookId,
      rawText,
      defaultChapter: chapter,
      section,
      startPage,
    });
  }

  @Delete('books/:id/chunks')
  async removeBookChunks(@Param('id') id: string) {
    return this.ingestionService.removeBookChunks(id);
  }
}

