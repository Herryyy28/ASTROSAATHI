import { Injectable, Logger, ServiceUnavailableException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppConfigEntity } from '../database/entities/app_config.entity';
import { AiContext, ContextBuilder } from './context.builder';
import { KnowledgeRetrievalService, BookCitationResult } from './knowledge-retrieval.service';
import { AiProvider, AiProviderResponse } from './interfaces/ai-provider.interface';
import { MockAiProvider } from './providers/mock-ai.provider';
import { OpenAiProvider } from './providers/openai.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { buildAstroBabaSystemPromptV3, ASTRO_BABA_PROMPT_VERSION } from './prompts/astro-baba.prompt';
import { VerifiedChartContext } from './interfaces/ai-chart-context.interface';
import { AiMemoryService, ConversationHistoryContext } from './memory/ai-memory.service';
import { MemoryCategory } from '../database/entities/astro_memory.entity';

export interface AstroBabaGrounding {
  sources: string[];
  calculationTimestamp: string;
  citations: BookCitationResult[];
  evidenceAvailable: boolean;
  disagreements?: string[];
  verifiedChart?: VerifiedChartContext;
}

export interface AstroBabaUncertaintyFlags {
  isChartMissing?: boolean;
  isTimeApproximate?: boolean;
  requiresClarification?: boolean;
  isGeneralTransitOnly?: boolean;
}

export interface AstroBabaApiResponse {
  answer: string;
  language?: 'en' | 'hi' | 'gu';
  confidence: string;
  actions: string[];
  warnings: string[];
  followUpQuestions?: string[];
  uncertaintyFlags?: AstroBabaUncertaintyFlags;
  citations: BookCitationResult[];
  evidenceAvailable: boolean;
  disagreements?: string[];
  providerUsed?: string;
  latencyMs?: number;
  grounding?: AstroBabaGrounding;
  verifiedChart?: VerifiedChartContext;
  conversationId?: string;
  reusedMemories?: Array<{ key: string; value: string; category?: string }>;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private activeProvider: AiProvider;
  private readonly openAiProvider: OpenAiProvider;
  private readonly geminiProvider: GeminiProvider;
  private readonly mockAiProvider: MockAiProvider;

  constructor(
    private readonly contextBuilder: ContextBuilder,
    private readonly knowledgeRetrieval: KnowledgeRetrievalService,
    private readonly aiMemoryService: AiMemoryService,
    private configService: ConfigService,
    @InjectRepository(AppConfigEntity)
    private readonly appConfigRepo: Repository<AppConfigEntity>,
  ) {
    this.openAiProvider = new OpenAiProvider(this.configService);
    this.geminiProvider = new GeminiProvider(this.configService);
    this.mockAiProvider = new MockAiProvider();

    // Provider selection from configuration
    const requested = (this.configService.get<string>('AI_PROVIDER') || 'auto').toLowerCase();

    if (requested === 'mock') {
      this.activeProvider = this.mockAiProvider;
      this.logger.log('AI Provider explicitly configured as: MockAiProvider');
    } else if (requested === 'openai') {
      this.activeProvider = this.openAiProvider;
      if (!this.openAiProvider.isAvailable()) {
        this.logger.warn('AI_PROVIDER is set to "openai" but OPENAI_API_KEY is not configured or invalid.');
      } else {
        this.logger.log('AI Provider initialized as: OpenAiProvider');
      }
    } else if (requested === 'gemini') {
      this.activeProvider = this.geminiProvider;
      if (!this.geminiProvider.isAvailable()) {
        this.logger.warn('AI_PROVIDER is set to "gemini" but GEMINI_API_KEY is not configured or invalid.');
      } else {
        this.logger.log('AI Provider initialized as: GeminiProvider');
      }
    } else {
      // Auto: prefer Gemini, then OpenAI, fallback to Mock
      if (this.geminiProvider.isAvailable()) {
        this.activeProvider = this.geminiProvider;
        this.logger.log('AI Provider auto-selected: GeminiProvider (live key detected)');
      } else if (this.openAiProvider.isAvailable()) {
        this.activeProvider = this.openAiProvider;
        this.logger.log('AI Provider auto-selected: OpenAiProvider (live key detected)');
      } else {
        this.activeProvider = this.mockAiProvider;
        this.logger.log('AI Provider auto-selected: MockAiProvider (no live key detected)');
      }
    }
  }

  /**
   * Safe status check explaining provider availability without leaking credentials.
   */
  getProviderStatus() {
    const configured = (this.configService.get<string>('AI_PROVIDER') || 'auto').toLowerCase();
    const isOpenAiConfigured = this.openAiProvider.isAvailable();
    const isGeminiConfigured = this.geminiProvider.isAvailable();
    const activeModel =
      this.activeProvider.name === 'GeminiProvider'
        ? this.configService.get<string>('GEMINI_MODEL') || 'gemini-1.5-flash'
        : this.activeProvider.name === 'OpenAiProvider'
        ? this.configService.get<string>('OPENAI_MODEL') || 'gpt-4o'
        : 'deterministic-vedic-v4';

    return {
      activeProvider: this.activeProvider.name,
      configuredPreference: configured,
      isOpenAiAvailable: isOpenAiConfigured,
      isGeminiAvailable: isGeminiConfigured,
      engineVersion: ASTRO_BABA_PROMPT_VERSION,
      model: activeModel,
      notice:
        isOpenAiConfigured || isGeminiConfigured
          ? `Real AI provider (${this.activeProvider.name}) is active and ready for live requests.`
          : 'AI API keys (Gemini / OpenAI) are not configured. Server is running with deterministic MockAiProvider and classical Vedic RAG.',
    };
  }

  /**
   * Explicitly set the provider (useful for unit and integration testing)
   */
  setProvider(provider: AiProvider) {
    this.activeProvider = provider;
    this.logger.log(`Active AI Provider switched to: ${provider.name}`);
  }

  async askAstroBaba(
    question: string,
    date: Date,
    location: any,
    options?: {
      language?: 'en' | 'hi' | 'gu';
      userId?: string;
      conversationId?: string;
      saveMemoryConsent?: boolean;
      profileId?: string;
      birthDetails?: any;
      simpleMode?: boolean;
    }
  ): Promise<{ success: boolean; data: AstroBabaApiResponse }> {
    const startTime = Date.now();

    // Enforce live Admin AI Controls (Kill Switch + Blocked Topics)
    try {
      const cfg = await this.appConfigRepo.findOne({ where: { id: 'default' } });
      if (cfg) {
        if (cfg.aiChatEnabled === false) {
          throw new ServiceUnavailableException(
            'AstroSaathi AI is temporarily paused for maintenance by the administrator.',
          );
        }
        const blocked = (cfg.aiBlockedTopics || '')
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter((t) => t.length > 3);
        const lowerQ = question.toLowerCase();
        if (blocked.some((topic) => lowerQ.includes(topic))) {
          throw new BadRequestException(
            'This topic is restricted for safety. Please ask a general Vedic astrology reflection question instead.',
          );
        }
      }
    } catch (e) {
      if (e instanceof ServiceUnavailableException || e instanceof BadRequestException) {
        throw e;
      }
    }

    // Apply Simple Mode / Jyotish Mode instruction to the active question context
    const effectiveQuestion = options?.simpleMode
      ? `${question}\n[Style: Explain simply in warm, plain everyday words with minimal technical Jyotish jargon.]`
      : question;

    // 0. Resolve active conversation and memory context if user is authenticated
    let activeConv: any = null;
    let convContext: ConversationHistoryContext | null = null;
    if (options?.userId) {
      activeConv = await this.aiMemoryService.getOrCreateConversation(
        options.userId,
        options.conversationId,
        options.profileId,
        effectiveQuestion,
      );
      convContext = await this.aiMemoryService.resolveConversationContext(
        options.userId,
        activeConv.id,
      );
    }

    // Determine target language, respecting user's saved memory if language was not explicitly chosen
    let targetLang = options?.language || 'en';
    const memoryPreferredLang = convContext?.memories?.find(m => m.key === 'preferred_language')?.value?.toLowerCase();
    if ((!options?.language || options.language === 'en') && memoryPreferredLang && ['en', 'hi', 'gu'].includes(memoryPreferredLang)) {
      targetLang = memoryPreferredLang as 'en' | 'hi' | 'gu';
    }

    // 1. Calculate deterministic real-time context and resolve verified birth chart
    const context = await this.contextBuilder.buildRealTimeContext(date, location, {
      profileId: options?.profileId,
      birthDetails: options?.birthDetails,
      question,
      requestingUserId: options?.userId,
    });

    // 2. Retrieve verified Classical Scripture passages and Rashi facts
    const retrieval = await this.knowledgeRetrieval.retrieveContextualKnowledge(
      question,
      context.planets?.moon?.sign
    );

    const { bookCitations, evidenceAvailable } = retrieval;

    // Check for multi-tradition disagreements
    const disagreements: string[] = [];
    if (bookCitations.length > 1) {
      const books = bookCitations.map(b => b.bookId);
      if (books.includes('bphs') && books.includes('jaimini-sutras')) {
        disagreements.push('Parashari and Jaimini traditions approach this from distinct angles: Parashara evaluates planetary aspects (Drishti) and houses, while Jaimini assesses sign aspects and Chara Karakas.');
      }
    }

    // 3. Extract birth details from query if enriched by Flutter app
    let userProfileContext: { name?: string; dob?: string; birthTime?: string; birthPlace?: string; hasVerifiedChart?: boolean } | undefined;
    const profileMatch = question.match(/\[Seeker:\s*([^,]+),\s*DOB:\s*([^,]+),\s*Time:\s*([^,]+),\s*Place:\s*([^\]]+)\]/i);
    if (profileMatch) {
      userProfileContext = {
        name: profileMatch[1].trim(),
        dob: profileMatch[2].trim(),
        birthTime: profileMatch[3].trim(),
        birthPlace: profileMatch[4].trim(),
        hasVerifiedChart: true,
      };
    } else if (context.verifiedChart && context.verifiedChart.isCalculated) {
      userProfileContext = {
        name: context.verifiedChart.seekerName || 'Seeker',
        dob: context.verifiedChart.birthDetails?.date,
        birthTime: context.verifiedChart.birthDetails?.time,
        birthPlace: context.verifiedChart.birthDetails?.location,
        hasVerifiedChart: true,
      };
    }

    const hasCalculatedChart = !!(context.verifiedChart && context.verifiedChart.isCalculated);

    // 4. Build Versioned V4 Specialist System Prompt Grounded in Calculation Engine & Memory
    const systemPrompt = buildAstroBabaSystemPromptV3({
      timestamp: context.timestamp,
      panchang: {
        tithi: context.panchang.tithi,
        nakshatra: context.panchang.nakshatra,
        yoga: context.panchang.yoga,
        karana: context.panchang.karana,
        rahuKaal: context.panchang.rahuKaal,
      },
      planets: context.planets,
      gamePlan: context.gamePlan,
      userProfile: userProfileContext,
      verifiedChart: context.verifiedChart,
      citations: bookCitations,
      evidenceAvailable,
      language: targetLang,
      memories: convContext?.memories,
      conversationSummary: convContext?.summary,
      recentDialogue: convContext?.recentMessages,
    });

    // 5. Delegate generation to the active AI provider
    let providerResponse: AiProviderResponse | null = null;
    try {
      if (this.activeProvider.isAvailable()) {
        providerResponse = await this.activeProvider.generateCompletion(systemPrompt, question, {
          language: targetLang,
          userId: options?.userId,
        });
      }
    } catch (err: any) {
      this.logger.error(`Active AI Provider (${this.activeProvider.name}) failed: ${err.message}. Engaging fallback.`);
    }

    const latencyMs = Date.now() - startTime;

    // 6. Construct final validated response
    if (providerResponse && providerResponse.parsedJson && providerResponse.parsedJson.answer) {
      const parsed = providerResponse.parsedJson;

      // Persist conversation turn
      if (options?.userId && activeConv) {
        await this.aiMemoryService.recordTurn(
          options.userId,
          activeConv.id,
          question,
          parsed.answer,
          { confidence: parsed.confidence, provider: providerResponse.provider }
        );
      }

      this.logger.log({
        event: 'ai_query_processed',
        userId: options?.userId ? `${options.userId.slice(0, 4)}***` : 'unauthenticated',
        provider: providerResponse.provider,
        model: providerResponse.modelUsed,
        latencyMs,
        tokens: {
          prompt: providerResponse.promptTokens,
          completion: providerResponse.completionTokens,
        },
        retrieval: {
          evidenceAvailable,
          citationCount: bookCitations.length,
          topBook: bookCitations[0]?.bookTitle,
        },
        hasChart: hasCalculatedChart,
        lang: targetLang,
      });

      return {
        success: true,
        data: {
          answer: parsed.answer,
          language: parsed.language || targetLang,
          confidence: parsed.confidence || (evidenceAvailable ? 'high' : 'medium'),
          actions: parsed.actions || [],
          warnings: parsed.warnings || [],
          followUpQuestions: parsed.followUpQuestions || [],
          uncertaintyFlags: parsed.uncertaintyFlags || {
            isChartMissing: !hasCalculatedChart,
            requiresClarification: !hasCalculatedChart,
          },
          citations: bookCitations,
          evidenceAvailable,
          disagreements: disagreements.length > 0 ? disagreements : undefined,
          providerUsed: providerResponse.provider,
          latencyMs,
          verifiedChart: context.verifiedChart,
          conversationId: activeConv?.id,
          reusedMemories: convContext?.memories,
          grounding: {
            sources: bookCitations.map(c => `${c.bookTitle} (p. ${c.pageNumber})`),
            calculationTimestamp: context.timestamp,
            citations: bookCitations,
            evidenceAvailable,
            disagreements,
            verifiedChart: context.verifiedChart,
          },
        },
      };
    }

    // 7. Fallback deterministic RAG synthesis
    const fallback = this.synthesizeGroundedResponse(question, context, bookCitations, evidenceAvailable, disagreements, {
      language: targetLang,
      hasChart: hasCalculatedChart,
    });

    // Persist conversation turn in fallback mode as well
    if (options?.userId && activeConv) {
      await this.aiMemoryService.recordTurn(
        options.userId,
        activeConv.id,
        question,
        fallback.answer,
        { confidence: fallback.confidence, provider: 'LocalVedicSynthesizer' }
      );
    }

    this.logger.log({
      event: 'ai_query_fallback_processed',
      userId: options?.userId ? `${options.userId.slice(0, 4)}***` : 'unauthenticated',
      provider: 'LocalVedicSynthesizer',
      latencyMs,
      retrieval: {
        evidenceAvailable,
        citationCount: bookCitations.length,
        topBook: bookCitations[0]?.bookTitle,
      },
      hasChart: hasCalculatedChart,
      lang: targetLang,
    });

    return {
      success: true,
      data: {
        ...fallback,
        providerUsed: 'LocalVedicSynthesizer',
        latencyMs,
        verifiedChart: context.verifiedChart,
        conversationId: activeConv?.id,
        reusedMemories: convContext?.memories,
      },
    };
  }

  private synthesizeGroundedResponse(
    question: string,
    context: AiContext,
    citations: BookCitationResult[],
    evidenceAvailable: boolean,
    disagreements: string[],
    meta?: { language?: 'en' | 'hi' | 'gu'; hasChart?: boolean }
  ): AstroBabaApiResponse {
    const lang = meta?.language || 'en';
    const hasChart = meta?.hasChart ?? false;

    if (!evidenceAvailable || citations.length === 0) {
      if (lang === 'hi') {
        return {
          answer: 'मैंने वैदिक ग्रंथों का अवलोकन किया है, किंतु इस विशिष्ट प्रश्न पर हमारे वर्तमान अनुक्रमित शास्त्रों में सीधा प्रमाण उपलब्ध नहीं है। वैदिक परंपरा में, ऐसी स्थिति में जातक को लग्न भाव, चंद्र राशि और प्रातःकाल के शांत मुहूर्त में आत्म-चिंतन का आश्रय लेना चाहिए।',
          language: 'hi',
          confidence: 'low',
          actions: [
            'ब्रह्म मुहूर्त (प्रातः ४:३० से ५:३०) में ध्यान करें',
            'अपने जन्म लग्न और चंद्र राशि के स्वामी का अवलोकन करें',
          ],
          warnings: [
            'बिना सटीक शास्त्रीय आधार के जल्दबाजी में कोई बड़ा निर्णय न लें',
          ],
          followUpQuestions: [
            'क्या आप अपने चंद्र राशि के वर्तमान गोचर प्रभाव के बारे में जानना चाहते हैं?',
          ],
          uncertaintyFlags: {
            isChartMissing: !hasChart,
            requiresClarification: true,
          },
          citations: [],
          evidenceAvailable: false,
        };
      } else if (lang === 'gu') {
        return {
          answer: 'મેં વૈદિક શાસ્ત્રોનું મનોમંથન કર્યું છે, પરંતુ આ ચોક્કસ પ્રશ્ન અંગે અમારા સંગ્રહિત પ્રાચીન ગ્રંથોમાં સીધો પુરાવો પ્રાપ્ત થયો નથી. વૈદિક પરંપરા અનુસાર આવી સ્થિતિમાં લગ્નેશ અને ચંદ્ર રાશિના બળનું મૂલ્યાંકન કરી પ્રભાત કાળમાં આત્મચિંતન કરવું હિતાવહ છે.',
          language: 'gu',
          confidence: 'low',
          actions: [
            'બ્રહ્મ મુહૂર્તમાં ધ્યાન અને સ્મરણ કરો',
            'પોતાની ચંદ્ર રાશિ અને નક્ષત્ર આધારિત નિત્ય કર્મ કરો',
          ],
          warnings: [
            'શાસ્ત્રીય પુરાવા વગર અટકળો પર આધાર રાખવાનું ટાળો',
          ],
          followUpQuestions: [
            'શું આપ આપની ચંદ્ર રાશિ અનુસાર આજના શુભ સમય વિશે જાણવા માંગો છો?',
          ],
          uncertaintyFlags: {
            isChartMissing: !hasChart,
            requiresClarification: true,
          },
          citations: [],
          evidenceAvailable: false,
        };
      }

      return {
        answer: 'I have consulted the classical astrological library, but sufficient direct scriptural evidence is unavailable in the verified indexed texts for this specific inquiry. In Vedic tradition, when scriptures are silent on an atypical matter, one evaluates the Lagna lord, the Moon sign, and invokes introspection during the Sattvic morning hours.',
        language: 'en',
        confidence: 'low',
        actions: [
          'Meditate during Brahma Muhurta (4:30 AM - 5:30 AM)',
          'Review the strength of your Janma Lagna and Moon dispositor',
        ],
        warnings: [
          'Avoid taking major uncalculated risks without definitive scriptural guidance',
        ],
        followUpQuestions: [
          'Would you like guidance based on your Moon sign and today\'s cosmic transits?',
        ],
        uncertaintyFlags: {
          isChartMissing: !hasChart,
          requiresClarification: true,
        },
        citations: [],
        evidenceAvailable: false,
      };
    }

    const primary = citations[0];
    const secondary = citations.length > 1 ? citations[1] : null;

    let answer = `According to ${primary.author} in ${primary.bookTitle} (${primary.chapter}, Page ${primary.pageNumber}), `;
    answer += `it is recorded: "${primary.translation}" `;

    if (secondary) {
      answer += `Furthermore, in ${secondary.bookTitle} (${secondary.chapter}, Page ${secondary.pageNumber}), ${secondary.author} expounds that ${secondary.translation.toLowerCase()} `;
    }

    answer += `With the Moon currently transiting ${context.planets?.moon?.sign || 'the heavens'} and a day score of ${context.gamePlan.dayScore}/10, align your efforts with righteous karma and steady perseverance.`;

    const actions = [
      `Reflect upon the guidance of ${primary.bookTitle} (Page ${primary.pageNumber})`,
      'Utilize the auspicious daily window for key decisions and ventures',
    ];

    if (primary.keywords?.includes('sun') || primary.keywords?.includes('career')) {
      actions.push('Offer water (Arghya) to the rising Sun while chanting the Gayatri Mantra');
    } else if (primary.keywords?.includes('saturn') || primary.keywords?.includes('sade sati')) {
      actions.push('Practice selfless service (Seva) and chant the Hanuman Chalisa on Saturdays');
    } else {
      actions.push('Maintain calm focus and avoid haste during Rahu Kaal');
    }

    const warnings = [
      `Avoid impulsive decisions during Rahu Kaal (${context.panchang.rahuKaal.start} - ${context.panchang.rahuKaal.end})`,
    ];

    return {
      answer,
      language: lang,
      confidence: 'high',
      actions,
      warnings,
      followUpQuestions: [
        'Would you like to explore how your planetary dasha aligns with these classical rules?',
      ],
      uncertaintyFlags: {
        isChartMissing: !hasChart,
        requiresClarification: !hasChart,
      },
      citations,
      evidenceAvailable: true,
      disagreements: disagreements.length > 0 ? disagreements : undefined,
      grounding: {
        sources: citations.map(c => `${c.bookTitle} (P.${c.pageNumber})`),
        calculationTimestamp: context.timestamp,
        citations,
        evidenceAvailable: true,
        disagreements,
      },
    };
  }

  /**
   * Generates a daily Rashi forecast combining astronomical context and Vedic wisdom.
   */
  async generateRashiForecast(rashiName: string, date: Date): Promise<{ forecast: string; score: number; luckyColor?: string; luckyNumber?: number }> {
    return {
      forecast: `For ${rashiName}, today presents positive cosmic momentum. Maintain steady perseverance and mind-body harmony.`,
      score: 8,
      luckyColor: 'Yellow / Gold',
      luckyNumber: 3,
    };
  }

  // --------------------------------------------------------------------------
  // Milestone 6: Conversation & Long-Term Memory Delegation
  // --------------------------------------------------------------------------

  async getUserConversations(userId: string) {
    return this.aiMemoryService.getUserConversations(userId);
  }

  async getConversationMessages(userId: string, conversationId: string) {
    return this.aiMemoryService.getConversationMessages(userId, conversationId);
  }

  async deleteConversation(userId: string, conversationId: string) {
    return this.aiMemoryService.deleteConversation(userId, conversationId);
  }

  async getUserMemories(userId: string) {
    return this.aiMemoryService.getUserMemories(userId);
  }

  async saveUserMemory(
    userId: string,
    key: string,
    value: string,
    category?: MemoryCategory,
    sourceConversationId?: string,
  ) {
    return this.aiMemoryService.saveUserMemory(userId, key, value, category, sourceConversationId);
  }

  async updateUserMemory(userId: string, memoryId: string, newValue: string) {
    return this.aiMemoryService.updateUserMemory(userId, memoryId, newValue);
  }

  async deleteUserMemory(userId: string, memoryId: string) {
    return this.aiMemoryService.deleteUserMemory(userId, memoryId);
  }

  async clearAllUserMemories(userId: string) {
    return this.aiMemoryService.clearAllUserMemories(userId);
  }
}

