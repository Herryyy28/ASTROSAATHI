import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

export interface EmbeddingProvider {
  readonly name: string;
  readonly dimension: number;
  generateEmbedding(text: string): Promise<number[]>;
  generateEmbeddings(texts: string[]): Promise<number[][]>;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Deterministic local semantic embedding provider for offline tests and low-latency local execution.
 * Constructs a 64-dimensional L2-normalized vector aligning classical Vedic astrology ontology
 * (9 Grahas, 12 Bhavas, Yogas, Remedies, Transits) and character n-gram projections.
 */
export class LocalSemanticEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'LocalSemanticEmbeddingProvider';
  readonly dimension = 64;

  private readonly ontologyDimensions: { regex: RegExp; index: number; weight: number }[] = [
    // Grahas (0 - 8)
    { regex: /\b(sun|surya|aditya|ravi)\b|સૂર્ય|રવિ|सूर्य|रवि/i, index: 0, weight: 2.5 },
    { regex: /\b(moon|chandra|soma)\b|ચંદ્ર|સોમ|चंद्र|सोम/i, index: 1, weight: 2.5 },
    { regex: /\b(mars|mangal|kuja|angarak)\b|મંગળ|મંગલ|કુજ|ભૌમ|मंगल|भौम/i, index: 2, weight: 2.5 },
    { regex: /\b(mercury|budh|soumya)\b|બુધ|सौम्य|बुध/i, index: 3, weight: 2.5 },
    { regex: /\b(jupiter|guru|brihaspati|devaguru)\b|ગુરુ|બૃહસ્પતિ|गुरु|बृहस्पति/i, index: 4, weight: 2.5 },
    { regex: /\b(venus|shukra|bhargava)\b|શુક્ર|ભાર્ગવ|शुक्र|भार्गव/i, index: 5, weight: 2.5 },
    { regex: /\b(saturn|shani|manda|sani)\b|શનિ|મંદ|શનૈશ્ચર|शनि|मंद/i, index: 6, weight: 2.5 },
    { regex: /\b(rahu|dragon's head|north node)\b|રાહુ|राहु/i, index: 7, weight: 2.5 },
    { regex: /\b(ketu|dragon's tail|south node)\b|કેતુ|केतु/i, index: 8, weight: 2.5 },

    // Bhavas / Houses (9 - 20)
    { regex: /\b(1st house|lagna|ascendant|thanoo|self|vitality)\b|લગ્ન|પ્રથમ|लग्न/i, index: 9, weight: 2.0 },
    { regex: /\b(2nd house|dhana|wealth|speech|kutumba|family)\b|દ્વિતીય|ધન|કુટુંબ|द्वितीय|धन/i, index: 10, weight: 2.0 },
    { regex: /\b(3rd house|bhratri|courage|siblings|parakrama)\b|તૃતીય|પરાક્રમ|तृतीय|पराक्रम/i, index: 11, weight: 2.0 },
    { regex: /\b(4th house|sukha|mother|home|vehicles|property|matru)\b|ચતુર્થ|સુખ|માતૃ|चतुर्थ|सुख/i, index: 12, weight: 2.0 },
    { regex: /\b(5th house|putra|children|intellect|purvapunya|buddhi)\b|પંચમ|પુત્ર|સંતાન|બુદ્ધિ|पंचम|पुत्र|संतान/i, index: 13, weight: 2.0 },
    { regex: /\b(6th house|ari|enemies|disease|debts|roga|shatru|litigation)\b|ષષ્ઠ|રોગ|શત્રુ|ઋણ|षष्ठ|रोग|शत्रु/i, index: 14, weight: 2.0 },
    { regex: /\b(7th house|kalatra|marriage|spouse|partner|business|vivah)\b|સપ્તમ|લગ્ન|વિવાહ|પતિ|પત્ની|કળત્ર|सप्तम|विवाह|पत्नी|कलत्र/i, index: 15, weight: 2.5 },
    { regex: /\b(8th house|ayur|longevity|death|occult|transformation|randhra)\b|અષ્ટમ|આયુષ્ય|આયુર્દાય|મૃત્યુ|अष्टम|आयु|मृत्यु/i, index: 16, weight: 2.0 },
    { regex: /\b(9th house|dharma|fortune|bhagya|father|guru|higher learning)\b|નવમ|ભાગ્ય|ધર્મ|પિતા|नवम|भाग्य|धर्म/i, index: 17, weight: 2.2 },
    { regex: /\b(10th house|karma|career|profession|livelihood|status|job|work)\b|દશમ|કર્મ|આજીવિકા|વ્યવસાય|કારકિર્દી|દસમ|दशम|कर्म|आजीविका|नौकरी/i, index: 18, weight: 2.5 },
    { regex: /\b(11th house|labha|gains|income|elder siblings|aspirations)\b|એકાદશ|લાભ|આવક|एकादश|लाभ|आय/i, index: 19, weight: 2.0 },
    { regex: /\b(12th house|vyaya|loss|expenditure|foreign|moksha|liberation)\b|દ્વાદશ|વ્યય|મોક્ષ|द्वादश|व्यय|मोक्ष/i, index: 20, weight: 2.0 },

    // Core Yogas & Astrological Phenomena (21 - 32)
    { regex: /\b(raja yoga|dhana yoga|kendradhipati)\b|રાજયોગ|ધનયોગ|રાજ્યાધિકાર|राजयोग|धनयोग/i, index: 21, weight: 3.0 },
    { regex: /\b(gaja kesari|pancha mahapurusha|ruchaka|bhadra|hamsa|malavya|shasha)\b|ગજકેસરી|પંચમહાપુરુષ|રુચક|ભદ્ર|હંસ|માલવ્ય|શશ|गजकेसरी/i, index: 22, weight: 3.0 },
    { regex: /\b(sade sati|ashtama shani|kantaka shani)\b|સાડાસાતી|અષ્ટમ શનિ|સાઢાસાતી|साढ़े साती/i, index: 23, weight: 3.0 },
    { regex: /\b(dasha|mahadasha|vimshottari|antardasha)\b|દશા|મહાદશા|અંતર્દશા|વિંશોત્તરી|दशा|महादशा/i, index: 24, weight: 2.5 },
    { regex: /\b(gochara|transit|retrograde|combustion|astangata)\b|ગોચર|વક્રી|અસ્ત|गोचर|वक्री/i, index: 25, weight: 2.0 },
    { regex: /\b(muhurta|abhijit|rahukaal|gulika|tithi)\b|મુહૂર્ત|અભિજીત|રાહુકાળ|તિથિ|मुहूर्त|अभिजीत|राहुकाल/i, index: 26, weight: 2.2 },
    { regex: /\b(remedy|remedies|upaya|shanti|mantra|japa|dana|charity)\b|ઉપાય|શાંતિ|મંત્ર|જપ|દાન|પૂજા|उपाय|शांति|मंत्र|दान/i, index: 27, weight: 2.5 },
    { regex: /\b(nakshatra|ashwini|bharani|rohini|mriga|chitra|swati|revati)\b|નક્ષત્ર|અશ્વિની|રોહિણી|ચિત્રા|સ્વાતિ|રેવતી|नक्षत्र/i, index: 28, weight: 2.0 },
    { regex: /\b(atmakaraka|amatyakaraka|jaimini|chara karaka)\b|આત્મકારક|અમાત્યકારક|જૈમિની|आत्मकारक/i, index: 29, weight: 2.5 },
    { regex: /\b(exalted|debilitated|uccha|neecha|moolatrikona)\b|ઉચ્ચ|નીચ|મૂળત્રિકોણ|उच्च|नीच|मूलत्रिकोण/i, index: 30, weight: 2.2 },
    { regex: /\b(marriage|wedding|spouse|vivah|matrimony)\b|વિવાહ|લગ્ન|દાંપત્ય|विवाह|शादी/i, index: 31, weight: 2.5 },
    { regex: /\b(career|job|profession|promotion|work|business)\b|નોકરી|કારકિર્દી|ધંધો|વેપાર|કામ|नौकरी|करियर|व्यापार/i, index: 32, weight: 2.5 },
  ];

  async generateEmbedding(text: string): Promise<number[]> {
    const vec = new Array(this.dimension).fill(0);
    if (!text || text.trim().length === 0) return vec;

    const lower = text.toLowerCase();

    // 1. Project Vedic Astrology Ontology
    for (const rule of this.ontologyDimensions) {
      if (rule.regex.test(lower)) {
        vec[rule.index] += rule.weight;
      }
    }

    // 2. Character & Token n-gram projections across remaining dimensions (33 - 63)
    const tokens = lower.replace(/[^\w\s\u0900-\u097F\u0A80-\u0AFF]/g, ' ').split(/\s+/).filter(t => t.length > 2);
    for (const token of tokens) {
      let hash = 0;
      for (let i = 0; i < token.length; i++) {
        hash = (hash * 31 + token.charCodeAt(i)) >>> 0;
      }
      const dim = 33 + (hash % (this.dimension - 33));
      vec[dim] += 1.0;
    }

    // 3. L2 Normalize
    let sumSq = 0;
    for (let i = 0; i < this.dimension; i++) {
      sumSq += vec[i] * vec[i];
    }
    if (sumSq > 0) {
      const norm = Math.sqrt(sumSq);
      for (let i = 0; i < this.dimension; i++) {
        vec[i] = parseFloat((vec[i] / norm).toFixed(5));
      }
    }

    return vec;
  }

  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map(t => this.generateEmbedding(t)));
  }
}

/**
 * OpenAI text-embedding-3-small provider (falls back seamlessly if key unavailable).
 */
export class OpenAiEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'OpenAiEmbeddingProvider';
  readonly dimension = 1536;
  private client: OpenAI | null = null;

  constructor(apiKey?: string) {
    if (apiKey && apiKey.startsWith('sk-') && !apiKey.includes('test')) {
      this.client = new OpenAI({ apiKey });
    }
  }

  isAvailable(): boolean {
    return !!this.client;
  }

  async generateEmbedding(text: string): Promise<number[]> {
    if (!this.client) {
      throw new Error('OpenAI client not configured.');
    }
    const response = await this.client.embeddings.create({
      model: 'text-embedding-3-small',
      input: text,
    });
    return response.data[0].embedding;
  }

  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    if (!this.client) {
      throw new Error('OpenAI client not configured.');
    }
    const response = await this.client.embeddings.create({
      model: 'text-embedding-3-small',
      input: texts,
    });
    return response.data.map(d => d.embedding);
  }
}

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private activeProvider: EmbeddingProvider;
  private readonly openAiProvider: OpenAiEmbeddingProvider;
  private readonly localProvider: LocalSemanticEmbeddingProvider;

  constructor(private readonly configService: ConfigService) {
    const openAiKey = this.configService.get<string>('OPENAI_API_KEY') || process.env.OPENAI_API_KEY;
    this.openAiProvider = new OpenAiEmbeddingProvider(openAiKey);
    this.localProvider = new LocalSemanticEmbeddingProvider();

    const configuredPreference = (this.configService.get<string>('EMBEDDING_PROVIDER') || 'auto').toLowerCase();
    if (configuredPreference === 'openai' && this.openAiProvider.isAvailable()) {
      this.activeProvider = this.openAiProvider;
    } else if (configuredPreference === 'local') {
      this.activeProvider = this.localProvider;
    } else {
      // Auto: prefer OpenAI if key available, else local
      this.activeProvider = this.openAiProvider.isAvailable() ? this.openAiProvider : this.localProvider;
    }

    this.logger.log(`Active Embedding Provider: ${this.activeProvider.name} (dim=${this.activeProvider.dimension})`);
  }

  getProviderName(): string {
    return this.activeProvider.name;
  }

  getDimension(): number {
    return this.activeProvider.dimension;
  }

  setProvider(provider: EmbeddingProvider) {
    this.activeProvider = provider;
  }

  async generateEmbedding(text: string): Promise<number[]> {
    try {
      return await this.activeProvider.generateEmbedding(text);
    } catch (e) {
      this.logger.warn(`Primary embedding provider ${this.activeProvider.name} failed, falling back to local: ${e}`);
      return await this.localProvider.generateEmbedding(text);
    }
  }

  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    try {
      return await this.activeProvider.generateEmbeddings(texts);
    } catch (e) {
      this.logger.warn(`Primary embedding provider failed, falling back to local: ${e}`);
      return await this.localProvider.generateEmbeddings(texts);
    }
  }

  calculateSimilarity(a: number[], b: number[]): number {
    return cosineSimilarity(a, b);
  }
}
