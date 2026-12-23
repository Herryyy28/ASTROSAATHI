import { createHash } from 'crypto';
import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BlockchainService,
  buildFieldDiffs,
  formatDiffSummary,
} from '../database/services/blockchain.service';
import { AppConfigEntity } from '../database/entities/app_config.entity';
import { AstroMessage } from '../database/entities/astro_message.entity';
import { FeedbackItem } from '../database/entities/feedback_item.entity';
import { FestivalItem } from '../database/entities/festival_item.entity';
import { KnowledgeChunk } from '../database/entities/knowledge_chunk.entity';
import { SubscriptionOrder } from '../database/entities/subscription_order.entity';
import { User } from '../database/entities/user.entity';
import { ContentReport } from '../database/entities/content_report.entity';

const DEFAULT_SYSTEM_PROMPT =
  'You are AstroSaathi, a warm, grounded Vedic astrology guide. Be practical, compassionate, and non-fatalistic. Never give medical diagnoses, legal guarantees, lottery tips, or death predictions. Support English, Hindi, and Gujarati clearly.';

@Injectable()
export class AiOpsService {
  private readonly logger = new Logger(AiOpsService.name);
  private readonly geminiKey: string | null;
  private readonly geminiModel: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly blockchainService: BlockchainService,
    @InjectRepository(AppConfigEntity) private readonly configRepo: Repository<AppConfigEntity>,
    @InjectRepository(AstroMessage) private readonly msgRepo: Repository<AstroMessage>,
    @InjectRepository(FeedbackItem) private readonly feedbackRepo: Repository<FeedbackItem>,
    @InjectRepository(FestivalItem) private readonly festivalRepo: Repository<FestivalItem>,
    @InjectRepository(KnowledgeChunk) private readonly chunkRepo: Repository<KnowledgeChunk>,
    @InjectRepository(SubscriptionOrder) private readonly orderRepo: Repository<SubscriptionOrder>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(ContentReport) private readonly reportRepo: Repository<ContentReport>,
  ) {
    const raw =
      this.configService.get<string>('GEMINI_API_KEY') ||
      this.configService.get<string>('GOOGLE_API_KEY') ||
      '';
    this.geminiKey = raw.trim().length > 10 && !raw.includes('placeholder') ? raw.trim() : null;
    this.geminiModel = this.configService.get<string>('GEMINI_MODEL') || 'gemini-2.5-flash';
  }

  private async callGeminiText(systemPrompt: string, userPrompt: string, temperature = 0.35): Promise<string | null> {
    if (!this.geminiKey) return null;
    try {
      const cfg = await this.getOrCreateConfig();
      const blocked = (cfg.aiBlockedTopics || '')
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const lowerPrompt = userPrompt.toLowerCase();
      if (blocked.some((topic) => topic.length > 3 && lowerPrompt.includes(topic))) {
        this.logger.warn('Blocked AI prompt due to configured safety topic.');
        return null;
      }
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${this.geminiKey}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: { temperature, maxOutputTokens: 1200 },
        }),
      });
      if (!res.ok) {
        this.logger.warn(`Gemini call failed HTTP ${res.status}`);
        return null;
      }
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    } catch (e: any) {
      this.logger.warn(`Gemini call error: ${e?.message || e}`);
      return null;
    }
  }

  async getOrCreateConfig(): Promise<AppConfigEntity> {
    let cfg = await this.configRepo.findOne({ where: { id: 'default' } });
    if (!cfg) {
      cfg = this.configRepo.create({ id: 'default' });
      cfg = await this.configRepo.save(cfg);
    }
    return cfg;
  }

  async getAiConfig() {
    const cfg = await this.getOrCreateConfig();
    return {
      aiChatEnabled: cfg.aiChatEnabled,
      aiFreeDailyLimit: cfg.aiFreeDailyLimit ?? 3,
      aiDailyRequestCap: cfg.aiDailyRequestCap ?? 500,
      aiTemperature: cfg.aiTemperature ?? 0.35,
      aiSystemPrompt: cfg.aiSystemPrompt || DEFAULT_SYSTEM_PROMPT,
      aiBlockedTopics:
        cfg.aiBlockedTopics ||
        'medical diagnosis, legal guarantees, death predictions, lottery numbers',
      geminiConfigured: Boolean(this.geminiKey),
      geminiModel: this.geminiModel,
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    };
  }

  async updateAiConfig(adminEmail: string, body: any) {
    const cfg = await this.getOrCreateConfig();
    const beforeAi = {
      aiChatEnabled: Boolean(cfg.aiChatEnabled),
      aiFreeDailyLimit: cfg.aiFreeDailyLimit ?? 3,
      aiDailyRequestCap: cfg.aiDailyRequestCap ?? 500,
      aiTemperature: cfg.aiTemperature ?? 0.35,
      aiSystemPrompt: cfg.aiSystemPrompt || DEFAULT_SYSTEM_PROMPT,
      aiBlockedTopics: cfg.aiBlockedTopics || '',
    };
    if (typeof body?.aiChatEnabled === 'boolean') cfg.aiChatEnabled = body.aiChatEnabled;
    if (Number.isFinite(Number(body?.aiFreeDailyLimit))) {
      cfg.aiFreeDailyLimit = Math.max(0, Math.min(50, Math.round(Number(body.aiFreeDailyLimit))));
    }
    if (Number.isFinite(Number(body?.aiDailyRequestCap))) {
      cfg.aiDailyRequestCap = Math.max(10, Math.min(100000, Math.round(Number(body.aiDailyRequestCap))));
    }
    if (Number.isFinite(Number(body?.aiTemperature))) {
      cfg.aiTemperature = Math.max(0, Math.min(1.5, Number(body.aiTemperature)));
    }
    if (typeof body?.aiSystemPrompt === 'string') {
      cfg.aiSystemPrompt = body.aiSystemPrompt.trim().slice(0, 4000);
    }
    if (typeof body?.aiBlockedTopics === 'string') {
      cfg.aiBlockedTopics = body.aiBlockedTopics.trim().slice(0, 400);
    }
    cfg.updatedBy = adminEmail;
    await this.configRepo.save(cfg);

    const afterAi = {
      aiChatEnabled: Boolean(cfg.aiChatEnabled),
      aiFreeDailyLimit: cfg.aiFreeDailyLimit ?? 3,
      aiDailyRequestCap: cfg.aiDailyRequestCap ?? 500,
      aiTemperature: cfg.aiTemperature ?? 0.35,
      aiSystemPrompt: cfg.aiSystemPrompt || DEFAULT_SYSTEM_PROMPT,
      aiBlockedTopics: cfg.aiBlockedTopics || '',
    };
    const changes = buildFieldDiffs(beforeAi, afterAi, {
      aiChatEnabled: 'AI Chat Enabled',
      aiFreeDailyLimit: 'Free Daily Limit',
      aiDailyRequestCap: 'Daily Request Cap',
      aiTemperature: 'Temperature',
      aiSystemPrompt: 'System Prompt',
      aiBlockedTopics: 'Blocked Topics',
    });

    await this.blockchainService.recordBlock('ADMIN_AI_CONFIG', {
      place: 'AI Command Center',
      actorEmail: adminEmail,
      targetResource: 'app_config:ai',
      before: beforeAi,
      after: afterAi,
      changes,
      aiChatEnabled: cfg.aiChatEnabled,
      aiFreeDailyLimit: cfg.aiFreeDailyLimit,
      aiDailyRequestCap: cfg.aiDailyRequestCap,
      aiTemperature: cfg.aiTemperature,
      summary: formatDiffSummary(
        changes,
        `Updated AI settings (enabled=${cfg.aiChatEnabled}, freeLimit=${cfg.aiFreeDailyLimit}, cap=${cfg.aiDailyRequestCap})`,
      ),
    });
    return this.getAiConfig();
  }

  async getAiMetrics() {
    const cfg = await this.getOrCreateConfig();
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const allMsgs = await this.msgRepo.find({ order: { createdAt: 'DESC' }, take: 500 });
    const totalMessages = await this.msgRepo.count();
    const messages24h = allMsgs.filter((m) => new Date(m.createdAt) >= dayAgo).length;
    const messages7d = allMsgs.filter((m) => new Date(m.createdAt) >= weekAgo).length;

    const estTokens = allMsgs.reduce(
      (sum, m) => sum + Math.ceil(((m.userQuestion?.length || 0) + (m.aiAnswer?.length || 0)) / 4),
      0,
    );
    // Rough Gemini Flash blend cost (~₹0.025 per 1k tokens)
    const estCostInr = Number(((estTokens / 1000) * 0.025).toFixed(2));

    const topicCounts: Record<string, number> = {
      Career: 0,
      Marriage: 0,
      Money: 0,
      Health: 0,
      Family: 0,
      Timing: 0,
    };
    for (const m of allMsgs) {
      const q = (m.userQuestion || '').toLowerCase();
      if (/job|career|work|business|office/.test(q)) topicCounts.Career++;
      if (/marriage|love|partner|match|shaadi|relationship/.test(q)) topicCounts.Marriage++;
      if (/money|wealth|finance|income|loan|invest/.test(q)) topicCounts.Money++;
      if (/health|wellbeing|stress|sleep/.test(q)) topicCounts.Health++;
      if (/family|mother|father|child|kid|parent/.test(q)) topicCounts.Family++;
      if (/muhurat|timing|when|date|month|year|dasha/.test(q)) topicCounts.Timing++;
    }

    const openReports = await this.reportRepo.count({ where: { status: 'OPEN' } });
    const highRiskReports = await this.reportRepo.count({ where: { status: 'OPEN', aiRiskLevel: 'HIGH' } });

    return {
      geminiConfigured: Boolean(this.geminiKey),
      geminiModel: this.geminiModel,
      aiChatEnabled: cfg.aiChatEnabled,
      dailyRequestCap: cfg.aiDailyRequestCap ?? 500,
      totalMessages,
      messages24h,
      messages7d,
      estimatedTokensRecent: estTokens,
      estimatedCostInrRecent: estCostInr,
      openReports,
      highRiskReports,
      topTopics: Object.entries(topicCounts)
        .map(([topic, count]) => ({ topic, count }))
        .sort((a, b) => b.count - a.count),
    };
  }

  async translateToRegional(title: string, body: string) {
    const cleanTitle = String(title || '').trim();
    const cleanBody = String(body || '').trim();
    if (!cleanTitle && !cleanBody) {
      throw new BadRequestException('Provide English title or description to translate.');
    }
    const prompt = `Translate the following English Hindu astrology app text into natural Hindi (Devanagari) and Gujarati (Gujarati script). Return ONLY valid JSON with keys titleHi, titleGu, bodyHi, bodyGu.\nTitle: ${cleanTitle}\nBody: ${cleanBody}`;
    const raw = await this.callGeminiText(
      'You are a careful English-to-Hindi-and-Gujarati translator for a respectful Indian Vedic astrology app.',
      prompt,
      0.2,
    );
    if (raw) {
      try {
        const cleaned = raw.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleaned);
        return {
          mode: 'gemini',
          titleHi: String(parsed.titleHi || cleanTitle),
          titleGu: String(parsed.titleGu || cleanTitle),
          bodyHi: String(parsed.bodyHi || cleanBody),
          bodyGu: String(parsed.bodyGu || cleanBody),
        };
      } catch (_) {}
    }
    return {
      mode: 'fallback',
      note: 'GEMINI_API_KEY not configured on Render yet — copied English text so you can edit or add your key for auto-translation.',
      titleHi: cleanTitle,
      titleGu: cleanTitle,
      bodyHi: cleanBody,
      bodyGu: cleanBody,
    };
  }

  async summarizeFeedback() {
    const items = await this.feedbackRepo.find({ order: { createdAt: 'DESC' }, take: 80 });
    if (!items.length) {
      return { mode: 'empty', summary: 'No feedback messages yet.', totalAnalyzed: 0, clusters: [] };
    }
    const cityReqs = items.filter((f) => f.category === 'CITY_REQUEST' || f.cityName);
    const bugs = items.filter((f) => f.category === 'BUG');
    const ideas = items.filter((f) => !['CITY_REQUEST', 'BUG'].includes(f.category));
    const lines = items.slice(0, 40).map((f) => `[${f.category}] ${f.cityName ? f.cityName + ': ' : ''}${f.message}`).join('\n');

    const aiSummary = await this.callGeminiText(
      'You are a concise product analyst. Summarize user feedback into 3-5 short bullet points focusing on top requested cities, bugs, and feature requests.',
      lines,
      0.2,
    );

    return {
      mode: aiSummary ? 'gemini' : 'local',
      totalAnalyzed: items.length,
      clusters: [
        { label: 'City Requests', count: cityReqs.length },
        { label: 'Bug Reports', count: bugs.length },
        { label: 'General Ideas', count: ideas.length },
      ],
      summary:
        aiSummary ||
        `Analyzed ${items.length} feedback item(s): ${cityReqs.length} city request(s), ${bugs.length} bug report(s), and ${ideas.length} general suggestion(s).${
          cityReqs.length
            ? ` Top requested cities: ${cityReqs
                .slice(0, 5)
                .map((c) => c.cityName || c.message.slice(0, 24))
                .join(', ')}.`
            : ''
        }`,
    };
  }

  async generateFounderDigest() {
    const [users, paidOrders, metrics, openFeedback, festivals] = await Promise.all([
      this.userRepo.count(),
      this.orderRepo.find({ where: { status: 'PAID' } }),
      this.getAiMetrics(),
      this.feedbackRepo.count({ where: { status: 'OPEN' } }),
      this.festivalRepo.find({ order: { date: 'ASC' }, take: 5 }),
    ]);
    const revenueInr = paidOrders.reduce((s, o) => s + (o.amountInr || 0), 0);
    const nextFest = festivals[0];
    const statsText = `Users: ${users}, Paid Orders: ${paidOrders.length} (₹${revenueInr}), AI msgs 24h: ${metrics.messages24h}, Open Reports: ${metrics.openReports}, Open Feedback: ${openFeedback}, Next Festival: ${nextFest ? `${nextFest.titleEn} on ${nextFest.date}` : 'None seeded yet'}.`;
    const aiDigest = await this.callGeminiText(
      'You are an executive startup advisor for AstroSaathi (an Indian Vedic astrology app). Give a crisp 4-bullet weekly founder digest with one concrete growth recommendation.',
      statsText,
      0.3,
    );
    return {
      mode: aiDigest ? 'gemini' : 'local',
      statsText,
      digest:
        aiDigest ||
        `• Users: ${users} registered · Paid Revenue: ₹${revenueInr} across ${paidOrders.length} verified orders.\n• AI Activity: ${metrics.messages24h} messages in last 24h (~₹${metrics.estimatedCostInrRecent} est. recent cost).\n• Inbox & Safety: ${openFeedback} open feedback item(s), ${metrics.openReports} open moderation report(s).\n• Next Action: ${nextFest ? `Schedule a home banner for ${nextFest.titleEn} (${nextFest.date}).` : 'Click "Seed 2027 Hindu Festivals" in Festivals tab to power your Calendar.'}`,
    };
  }

  async listKnowledgeChunks() {
    const items = await this.chunkRepo.find({ order: { createdAt: 'DESC' }, take: 100 });
    return { total: items.length, items };
  }

  async addKnowledgeChunk(
    body: {
      bookTitle?: string;
      author?: string;
      chapter?: string;
      shloka?: string;
      translation?: string;
      commentary?: string;
      keywords?: string;
    },
    adminEmail = 'admin',
  ) {
    const translation = String(body?.translation || '').trim();
    if (!translation) throw new BadRequestException('Translation / teaching text is required.');
    const bookTitle = String(body?.bookTitle || 'Verified Vedic Note').trim();
    const author = String(body?.author || 'AstroSaathi Team').trim();
    const chapter = String(body?.chapter || 'General').trim();
    const shloka = String(body?.shloka || '').trim();
    const commentary = String(body?.commentary || '').trim();
    const keywords = String(body?.keywords || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const content = [bookTitle, chapter, shloka, translation, commentary].filter(Boolean).join('\n');
    const hash = createHash('sha256').update(content).digest('hex');

    const exists = await this.chunkRepo.findOne({ where: { hash } });
    if (exists) return exists;

    const item = this.chunkRepo.create({
      bookId: bookTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'custom',
      bookTitle,
      author,
      chapter,
      shloka: shloka || undefined,
      translation,
      commentary: commentary || undefined,
      keywords,
      content,
      hash,
    });
    const saved = await this.chunkRepo.save(item);
    await this.blockchainService.recordBlock('ADMIN_KNOWLEDGE_ADDED', {
      place: 'AI Command → Vedic Knowledge',
      actorEmail: adminEmail,
      chunkId: saved.id,
      bookTitle: saved.bookTitle,
      chapter: saved.chapter,
      changes: [{ field: 'knowledge', label: 'Added Note', before: '', after: `${saved.bookTitle} (${saved.chapter})` }],
      summary: `Added verified Vedic knowledge note "${saved.bookTitle} (${saved.chapter})"`,
    });
    return saved;
  }

  async deleteKnowledgeChunk(id: string, adminEmail = 'admin') {
    const item = await this.chunkRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Knowledge note not found.');
    const title = item.bookTitle;
    await this.chunkRepo.remove(item);
    await this.blockchainService.recordBlock('ADMIN_KNOWLEDGE_DELETED', {
      place: 'AI Command → Vedic Knowledge',
      actorEmail: adminEmail,
      chunkId: id,
      bookTitle: title,
      changes: [{ field: 'knowledge', label: 'Deleted Note', before: title, after: 'DELETED' }],
      summary: `Deleted Vedic knowledge note "${title}"`,
    });
    return { deleted: true, id };
  }

  /// Cached once per festival per language so Gemini cost stays near zero.
  async getFestivalGuide(festivalId: string, lang: string) {
    const fest = await this.festivalRepo.findOne({ where: { id: festivalId } });
    if (!fest) throw new NotFoundException('Festival not found.');
    const norm = lang === 'hi' ? 'hi' : lang === 'gu' ? 'gu' : 'en';
    const existing = norm === 'hi' ? fest.aiGuideHi : norm === 'gu' ? fest.aiGuideGu : fest.aiGuideEn;
    if (existing && existing.trim().length > 20) {
      return { festivalId: fest.id, title: norm === 'hi' ? fest.titleHi || fest.titleEn : norm === 'gu' ? fest.titleGu || fest.titleEn : fest.titleEn, lang: norm, cached: true, guide: existing };
    }

    const langName = norm === 'hi' ? 'Hindi (Devanagari)' : norm === 'gu' ? 'Gujarati (Gujarati script)' : 'English';
    const generated = await this.callGeminiText(
      `Write a concise, respectful Hindu Festival / Vrat Puja guide in ${langName} with 4 short sections: Significance, Fasting/Observance, Simple Puja Steps, and One Short Mantra. Keep it under 220 words.`,
      `Festival: ${fest.titleEn} (${fest.kind}) on ${fest.date}. Context: ${fest.description}`,
      0.35,
    );

    const fallback =
      norm === 'hi'
        ? `${fest.titleHi || fest.titleEn} (${fest.date})\n\nमहत्व: ${fest.description || 'यह पावन तिथि श्रद्धा, शांति और सकारात्मक संकल्प के लिए शुभ मानी जाती है।'}\n\nसरल पूजा विधि:\n• प्रातः स्नान कर स्वच्छ वस्त्र धारण करें और दीपक जलाएं।\n• फूल, जल व प्रसाद अर्पित कर शांत मन से प्रार्थना करें।\n\nसंकल्प मंत्र: "ॐ सर्वे भवन्तु सुखिनः"`
        : norm === 'gu'
          ? `${fest.titleGu || fest.titleEn} (${fest.date})\n\nમહત્વ: ${fest.description || 'આ પાવન તિથિ શ્રદ્ધા, શાંતિ અને સકારાત્મક સંકલ્પ માટે શુભ માનવામાં આવે છે.'}\n\nસરળ પૂજા વિધિ:\n• સવારે સ્નાન કરી સ્વચ્છ વસ્ત્રો ધારણ કરો અને દીવો પ્રગટાવો.\n• ફૂલ, જળ અને પ્રસાદ અર્પણ કરી શાંત મને પ્રાર્થના કરો.\n\nસંકલ્પ મંત્ર: "ૐ સર્વે ભવન્તુ સુખિનઃ"`
          : `${fest.titleEn} (${fest.date})\n\nSignificance: ${fest.description || 'A sacred observance honoring devotion, mindfulness, and gratitude.'}\n\nSimple Puja Steps:\n• Bathe in the morning, light a diya, and offer fresh water or flowers.\n• Spend 5 quiet minutes in prayer or mantra chanting.\n\nReflection Mantra: "Om Sarve Bhavantu Sukhinah"`;

    const finalText = generated || fallback;
    if (generated) {
      if (norm === 'hi') fest.aiGuideHi = finalText;
      else if (norm === 'gu') fest.aiGuideGu = finalText;
      else fest.aiGuideEn = finalText;
      await this.festivalRepo.save(fest);
    }

    return {
      festivalId: fest.id,
      title: norm === 'hi' ? fest.titleHi || fest.titleEn : norm === 'gu' ? fest.titleGu || fest.titleEn : fest.titleEn,
      lang: norm,
      cached: Boolean(generated),
      guide: finalText,
    };
  }

  async generateDailyBrief(input: {
    name?: string;
    rashi?: string;
    lagna?: string;
    choghadiya?: string;
    tithi?: string;
    lang?: string;
  }) {
    const norm = input.lang === 'hi' ? 'hi' : input.lang === 'gu' ? 'gu' : 'en';
    const langName = norm === 'hi' ? 'Hindi' : norm === 'gu' ? 'Gujarati' : 'English';
    const prompt = `Create a warm 30-second spoken morning audio brief (max 70 words) in ${langName} for ${input.name || 'the user'}. Moon Rashi: ${input.rashi || 'unknown'}, Lagna: ${input.lagna || 'unknown'}, Active Choghadiya: ${input.choghadiya || 'Shubh'}, Tithi: ${input.tithi || 'today'}. Include 1 best focus and 1 calm caution.`;
    const aiText = await this.callGeminiText(DEFAULT_SYSTEM_PROMPT, prompt, 0.4);
    const fallback =
      norm === 'hi'
        ? `सुप्रभात ${input.name || ''}। आज ${input.choghadiya || 'शुभ'} चौघड़िया के साथ ${input.rashi || 'आपकी राशि'} के लिए मन शांत रखकर मुख्य काम शुरू करना अच्छा रहेगा। जल्दबाज़ी में बड़े वादे करने से बचें और 5 मिनट ध्यान करें।`
        : norm === 'gu'
          ? `સુપ્રભાત ${input.name || ''}. આજે ${input.choghadiya || 'શુભ'} ચોઘડિયા સાથે ${input.rashi || 'આપની રાશિ'} માટે શાંત મને મહત્વનું કામ શરૂ કરવું સારું રહેશે. ઉતાવળમાં નિર્ણય લેવાનું ટાળો અને 5 મિનિટ ધ્યાન કરો.`
          : `Good morning ${input.name || ''}. With ${input.choghadiya || 'Shubh'} Choghadiya active${input.rashi ? ` for your ${input.rashi} Moon` : ''}, prioritize meaningful conversations and steady work today. Pause before rushed commitments and take five calm minutes to center yourself.`;
    return { mode: aiText ? 'gemini' : 'local', lang: norm, brief: aiText || fallback };
  }

  async generateYearHeatmap(input: { rashi?: string; lagna?: string; year?: number }) {
    const year = Number(input.year) || new Date().getFullYear() + 1;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const seed = (input.rashi || 'aries').toLowerCase().charCodeAt(0) + (input.lagna || 'a').toLowerCase().charCodeAt(0);
    const score = (m: number, offset: number) => 58 + ((seed * 7 + m * 13 + offset * 17) % 38);
    const rows = months.map((month, idx) => {
      const career = score(idx, 1);
      const money = score(idx, 2);
      const love = score(idx, 3);
      const wellbeing = score(idx, 4);
      const avg = Math.round((career + money + love + wellbeing) / 4);
      const focus =
        avg >= 82
          ? 'Strong window for growth & key launches'
          : avg >= 72
            ? 'Steady progress and supportive collaborations'
            : 'Focus on discipline, health & consolidation';
      return { month, career, money, love, wellbeing, avg, focus };
    });
    return { year, rashi: input.rashi || 'Natal Chart', rows };
  }

  async generateRemedyPlan(input: { focus?: string; rashi?: string; lang?: string }) {
    const focus = input.focus || 'Peace & Clarity';
    const aiText = await this.callGeminiText(
      DEFAULT_SYSTEM_PROMPT,
      `Give a practical 7-day Vedic micro-habit remedy plan (7 short one-line items, Day 1 to Day 7) for "${focus}" (Moon Rashi: ${input.rashi || 'general'}). No expensive gemstones or fear language.`,
      0.35,
    );
    const defaultDays = [
      'Day 1: Light a morning diya and chant 27 beads of your chosen mantra.',
      'Day 2: Write down 3 things you are grateful for before checking messages.',
      'Day 3: Offer water to the rising sun and declutter your study or work desk.',
      'Day 4: Complete one 108-bead Japa mala with calm, unhurried breathing.',
      'Day 5: Share food, kindness, or a thoughtful call with family or elders.',
      'Day 6: Spend 15 minutes outdoors without your phone around sunset.',
      'Day 7: Reflect on your week’s progress and set one clear intention.',
    ];
    return {
      mode: aiText ? 'gemini' : 'local',
      focus,
      planText: aiText || defaultDays.join('\n'),
    };
  }
}
