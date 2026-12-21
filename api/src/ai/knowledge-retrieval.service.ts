import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KnowledgeRashi } from '../database/entities/knowledge_rashi.entity';
import { KnowledgeBhava } from '../database/entities/knowledge_bhava.entity';
import { KnowledgeGraha } from '../database/entities/knowledge_graha.entity';
import { KnowledgeChunk } from '../database/entities/knowledge_chunk.entity';
import { KnowledgeBook } from '../database/entities/knowledge_book.entity';
import { EmbeddingService, cosineSimilarity } from './knowledge/embedding.service';

export interface BookCitationResult {
  bookId: string;
  bookTitle: string;
  author: string;
  chapter: string;
  section?: string;
  pageNumber: number;
  shloka?: string;
  translation: string;
  commentary?: string;
  keywords?: string[];
  relevanceScore: number;
  vectorScore?: number;
  keywordScore?: number;
  disagreements?: string[];
}

export interface RetrievalResult {
  rashiAndGrahaFacts: any[];
  bookCitations: BookCitationResult[];
  evidenceAvailable: boolean;
  searchSummary: string;
}

@Injectable()
export class KnowledgeRetrievalService {
  private readonly logger = new Logger(KnowledgeRetrievalService.name);

  constructor(
    @InjectRepository(KnowledgeRashi)
    private readonly rashiRepo: Repository<KnowledgeRashi>,
    @InjectRepository(KnowledgeBhava)
    private readonly bhavaRepo: Repository<KnowledgeBhava>,
    @InjectRepository(KnowledgeGraha)
    private readonly grahaRepo: Repository<KnowledgeGraha>,
    @InjectRepository(KnowledgeChunk)
    private readonly chunkRepo: Repository<KnowledgeChunk>,
    @InjectRepository(KnowledgeBook)
    private readonly bookRepo: Repository<KnowledgeBook>,
    private readonly embeddingService: EmbeddingService,
  ) {}

  /**
   * Retrieves relevant passages from indexed Vedic astrology books with genuine page citations,
   * using hybrid vector similarity + keyword semantic matching.
   * Strictly filters out unlicensed, unverified, or failed books.
   */
  async retrieveBookCitations(query: string, limit: number = 3): Promise<BookCitationResult[]> {
    try {
      if (!query || query.trim().length === 0) {
        return [];
      }

      // 1. Get all authorized and indexed books
      const indexedBooks = await this.bookRepo.find({
        where: { ingestionStatus: 'indexed' },
      });
      const authorizedBookIds = new Set(indexedBooks.map(b => b.id));

      if (authorizedBookIds.size === 0) {
        this.logger.warn('No indexed books available in knowledge registry.');
        return [];
      }

      // 2. Fetch chunks belonging exclusively to authorized and indexed books
      const allChunks = await this.chunkRepo.find();
      const validChunks = allChunks.filter(c => authorizedBookIds.has(c.bookId));

      if (validChunks.length === 0) {
        return [];
      }

      // 3. Generate query embedding vector
      const queryVec = await this.embeddingService.generateEmbedding(query);

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'when', 'where',
  'which', 'who', 'whom', 'whose', 'why', 'how', 'does', 'about', 'into', 'over',
  'after', 'before', 'between', 'under', 'again', 'further', 'then', 'once', 'here',
  'there', 'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some',
  'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  'can', 'will', 'just', 'should', 'now', 'says', 'say', 'tell', 'explain', 'are',
  'day', 'night', 'high', 'low', 'time', 'good', 'bad', 'give', 'gives', 'get', 'gets',
  'returns', 'return', 'bot', 'bots',
  'ancient', 'text', 'texts', 'book', 'books', 'scripture', 'scriptures',
  'shloka', 'shlokas', 'sloka', 'slokas', 'verse', 'verses', 'stanza', 'stanzas',
  'chapter', 'chapters', 'predicts', 'predict', 'prediction', 'predictions', 'vedic'
]);

      const q = query.toLowerCase();
      // Tokenize query words without common stopwords
      const queryTokens = q
        .replace(/[^\w\s\u0900-\u097F\u0A80-\u0AFF]/g, ' ')
        .split(/\s+/)
        .filter(t => t.length > 2 && !STOP_WORDS.has(t));

      // Expansion dictionary for astrological semantics
      const semanticTags = this.expandAstrologyTokens(q);

      const scoredChunks: {
        chunk: KnowledgeChunk;
        hybridScore: number;
        vectorScore: number;
        keywordScore: number;
      }[] = [];

      for (const chunk of validChunks) {
        const chunkLower = (chunk.content + ' ' + (chunk.shloka || '') + ' ' + chunk.translation).toLowerCase();
        const keywords = chunk.keywords || [];

        // 3a. Keyword score calculation
        let rawKeywordScore = 0;
        for (const token of queryTokens) {
          if (chunkLower.includes(token)) rawKeywordScore += 2.5;
        }
        for (const tag of semanticTags) {
          if (keywords.includes(tag)) rawKeywordScore += 3.0;
          if (chunkLower.includes(tag)) rawKeywordScore += 1.5;
        }
        if (chunk.shloka && queryTokens.some(t => t.length >= 4 && chunk.shloka!.toLowerCase().includes(t))) {
          rawKeywordScore += 4.0;
        }
        const keywordScore = Math.min(1.0, rawKeywordScore / 10.0);

        // 3b. Vector cosine similarity calculation
        let vectorScore = 0;
        let rawCosSim = 0;
        if (chunk.embedding) {
          try {
            const chunkVec = JSON.parse(chunk.embedding);
            rawCosSim = cosineSimilarity(queryVec, chunkVec);
            vectorScore = Math.max(0, rawCosSim);
          } catch (_) {
            vectorScore = 0;
          }
        }

        // 3c. Hybrid blend (0.5 vector + 0.5 keyword)
        const hybridScore = chunk.embedding
          ? 0.5 * vectorScore + 0.5 * keywordScore
          : keywordScore;

        // Minimum threshold: require authentic astrological keyword overlap or semantic domain match
        const hasAstroKeyword =
          keywords.some(k => q.includes(k.toLowerCase()) || queryTokens.some(t => t.length >= 3 && (t.startsWith(k.toLowerCase()) || k.toLowerCase().startsWith(t)))) ||
          semanticTags.some(tag => chunkLower.includes(tag) || keywords.includes(tag));
        if (hybridScore >= 0.35 && hasAstroKeyword) {
          scoredChunks.push({
            chunk,
            hybridScore,
            vectorScore,
            keywordScore,
          });
        }
      }

      // Sort by hybridScore descending
      scoredChunks.sort((a, b) => b.hybridScore - a.hybridScore);

      const top = scoredChunks.slice(0, limit);

      // Check for multi-tradition divergence (Parashara vs Jaimini)
      const hasParashara = top.some(c => c.chunk.bookId === 'bphs' || c.chunk.bookId === 'laghu-parashari');
      const hasJaimini = top.some(c => c.chunk.bookId === 'jaimini-sutras');

      return top.map(item => {
        const disagreements: string[] = [];
        if (hasParashara && hasJaimini) {
          disagreements.push('Note: Parashara evaluates via Rashi Drishti & Bhavas, while Jaimini assesses Chara Karakas (Atmakaraka/Amatyakaraka) and Sign Aspects.');
        }

        return {
          bookId: item.chunk.bookId,
          bookTitle: item.chunk.bookTitle,
          author: item.chunk.author,
          chapter: item.chunk.chapter,
          section: item.chunk.section,
          pageNumber: item.chunk.pageNumber,
          shloka: item.chunk.shloka,
          translation: item.chunk.translation,
          commentary: item.chunk.commentary,
          keywords: item.chunk.keywords || [],
          relevanceScore: parseFloat(item.hybridScore.toFixed(2)),
          vectorScore: parseFloat(item.vectorScore.toFixed(2)),
          keywordScore: parseFloat(item.keywordScore.toFixed(2)),
          disagreements: disagreements.length > 0 ? disagreements : undefined,
        };
      });
    } catch (e) {
      this.logger.error('Error during book citation retrieval', e);
      return [];
    }
  }

  /**
   * Resolves contextual knowledge and book citations for the chat query.
   */
  async retrieveContextualKnowledge(query: string, currentTransitRashi?: string): Promise<RetrievalResult> {
    const rashiAndGrahaFacts: any[] = [];

    try {
      if (currentTransitRashi) {
        const rashiKnowledge = await this.rashiRepo.findOne({
          where: { name: currentTransitRashi },
        });
        if (rashiKnowledge) {
          rashiAndGrahaFacts.push({
            type: 'rashi_context',
            rashi: rashiKnowledge.name,
            lord: rashiKnowledge.lord,
            nature: rashiKnowledge.nature,
            careerThemes: rashiKnowledge.careerThemes,
          });
        }
      }

      const grahas = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
      for (const g of grahas) {
        if (query.toLowerCase().includes(g.toLowerCase())) {
          const grahaKnowledge = await this.grahaRepo.findOne({ where: { name: g } });
          if (grahaKnowledge) {
            rashiAndGrahaFacts.push({
              type: 'graha_context',
              graha: grahaKnowledge.name,
              nature: grahaKnowledge.nature,
              karakatwa: grahaKnowledge.karakatwa,
            });
          }
        }
      }
    } catch (e) {
      this.logger.error('Failed to retrieve rashi/graha chunks', e);
    }

    // Retrieve verified book passages
    const bookCitations = await this.retrieveBookCitations(query, 3);
    const evidenceAvailable = bookCitations.length > 0;

    return {
      rashiAndGrahaFacts,
      bookCitations,
      evidenceAvailable,
      searchSummary: evidenceAvailable
        ? `Found ${bookCitations.length} verified scripture citations`
        : 'No direct scripture passages found matching query in indexed classical texts',
    };
  }

  private expandAstrologyTokens(q: string): string[] {
    const tags: string[] = [];
    if (/career|job|profession|promotion|work|officer|business|boss|livelihood|नौकरी|करियर|काम|નોકરી|કારકિર્દી|રોજગાર|આજીવિકા|વ્યવસાય|કર્મ/i.test(q)) {
      tags.push('career', 'job', '10th house', 'profession', 'livelihood', 'sun', 'saturn', 'karma jiva', 'કર્મ', 'આજીવિકા');
    }
    if (/marriage|spouse|wife|husband|wedding|love|relationship|partner|विवाह|शादी|प्यार|લગ્ન|વિવાહ|પતિ|પત્ની|સંબંધ/i.test(q)) {
      tags.push('marriage', 'spouse', '7th house', 'venus', 'jupiter', 'kalatra', 'relationship', 'વિવાહ', 'લગ્ન');
    }
    if (/money|wealth|finance|rich|cash|loss|invest|धन|पैसा|संपत्ति|ધન|સંપત્તિ|પૈસા|લાભ/i.test(q)) {
      tags.push('wealth', 'raja yoga', 'lakshmi yoga', 'fortune', 'trikona', 'ધન', 'ધનયોગ');
    }
    if (/sade\s*sati|shani|saturn|સાડાસાતી|શનિ|साढ़े साती/i.test(q)) {
      tags.push('sade sati', 'saturn', 'shani', 'transit', 'gochara', 'શનિ', 'સાડાસાતી');
    }
    if (/remedy|remedies|mantra|gem|stone|puja|upaya|उपाय|पूजा|शांति|ઉપાય|પૂજા|શાંતિ|મંત્ર/i.test(q)) {
      tags.push('remedies', 'shanti', 'mantra', 'japa', 'dana', 'charity', 'ઉપાય', 'શાંતિ');
    }
    if (/timing|time|muhurat|muhurta|auspicious|शुभ समय|मुहूर्त|મુહૂર્ત|શુભ સમય/i.test(q)) {
      tags.push('muhurta', 'abhijit', 'auspicious timing', 'મુહૂર્ત');
    }
    if (/dasha|mahadasha|vimshottari|दशा|દશા|મહાદશા/i.test(q)) {
      tags.push('dasha', 'vimshottari', 'mahadasha', 'trik houses', 'દશા');
    }
    if (/purpose|destiny|soul|atmakaraka|spiritual|આત્મકારક/i.test(q)) {
      tags.push('atmakaraka', 'jaimini', 'soul purpose', 'chara karakas', 'આત્મકારક');
    }
    if (/yoga|yogas|mahapurusha|ruchaka|bhadra|hamsa|malavya|shasha|gajakesari|gaja\s*kesari|योग|યોગ/i.test(q)) {
      tags.push('yoga', 'yogas', 'raja yoga', 'pancha mahapurusha', 'mahapurusha', 'nabhasa', 'યોગ', 'યોગો');
    }
    if (/graha|planet|planets|surya|chandra|mangal|budh|guru|shukra|shani|rahu|ketu|sun|moon|mars|mercury|jupiter|venus|saturn|ગ્રહ|ગ્રહો/i.test(q)) {
      tags.push('graha', 'planet', 'aspect', 'drishti', 'kendra', 'trikona');
    }
    if (/bhava|house|houses|lagna|ascendant|ભાવ|લગ્ન/i.test(q)) {
      tags.push('bhava', 'house', 'lagna', 'ascendant', 'kendra', 'trikona');
    }
    return tags;
  }
}
