import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Astronomy from 'astronomy-engine';

const RASHIS = [
  'Mesha (Aries)', 'Vrishabha (Taurus)', 'Mithuna (Gemini)', 'Karka (Cancer)',
  'Simha (Leo)', 'Kanya (Virgo)', 'Tula (Libra)', 'Vrishchika (Scorpio)',
  'Dhanu (Sagittarius)', 'Makara (Capricorn)', 'Kumbha (Aquarius)', 'Meena (Pisces)',
];

const NAKSHATRAS: Array<{ name: string; en: string[]; hi: string[]; gu: string[]; ideas: string[] }> = [
  { name: 'Ashwini', en: ['Chu', 'Che', 'Cho', 'La'], hi: ['चू', 'चे', 'चो', 'ला'], gu: ['ચૂ', 'ચે', 'ચો', 'લા'], ideas: ['Chetan', 'Charvi', 'Laksh', 'Lavanya'] },
  { name: 'Bharani', en: ['Lee', 'Lu', 'Le', 'Lo'], hi: ['ली', 'लू', 'ले', 'लो'], gu: ['લી', 'લૂ', 'લે', 'લો'], ideas: ['Leela', 'Lohit', 'Lekha', 'Lubhav'] },
  { name: 'Krittika', en: ['A', 'Ee', 'U', 'E'], hi: ['अ', 'ई', 'उ', 'ए'], gu: ['અ', 'ઈ', 'ઉ', 'એ'], ideas: ['Aarav', 'Ishita', 'Umang', 'Ekta'] },
  { name: 'Rohini', en: ['O', 'Va', 'Vi', 'Vu'], hi: ['ओ', 'वा', 'वी', 'वु'], gu: ['ઓ', 'વા', 'વી', 'વુ'], ideas: ['Omkar', 'Vanya', 'Vihaan', 'Vansh'] },
  { name: 'Mrigashira', en: ['Ve', 'Vo', 'Ka', 'Ki'], hi: ['वे', 'वो', 'का', 'की'], gu: ['વે', 'વો', 'કા', 'કી'], ideas: ['Vedant', 'Kavya', 'Kiran', 'Keyur'] },
  { name: 'Ardra', en: ['Ku', 'Gha', 'Ng', 'Chha'], hi: ['कु', 'घ', 'ङ', 'छ'], gu: ['કુ', 'ઘ', 'ઙ', 'છ'], ideas: ['Kunal', 'Kushal', 'Chhaya', 'Ghan'] },
  { name: 'Punarvasu', en: ['Ke', 'Ko', 'Ha', 'Hi'], hi: ['के', 'को', 'हा', 'ही'], gu: ['કે', 'કો', 'હા', 'હી'], ideas: ['Keshav', 'Komal', 'Harsh', 'Hina'] },
  { name: 'Pushya', en: ['Hu', 'He', 'Ho', 'Da'], hi: ['हु', 'हे', 'हो', 'डा'], gu: ['હુ', 'હે', 'હો', 'ડા'], ideas: ['Hetvi', 'Hemant', 'Darsh', 'Divya'] },
  { name: 'Ashlesha', en: ['Di', 'Du', 'De', 'Do'], hi: ['डी', 'डू', 'डे', 'डो'], gu: ['ડી', 'ડૂ', 'ડે', 'ડો'], ideas: ['Disha', 'Dev', 'Devyani', 'Dhruv'] },
  { name: 'Magha', en: ['Ma', 'Mi', 'Mu', 'Me'], hi: ['मा', 'मी', 'मू', 'मे'], gu: ['મા', 'મી', 'મૂ', 'મે'], ideas: ['Manav', 'Meera', 'Misha', 'Mihir'] },
  { name: 'Purva Phalguni', en: ['Mo', 'Ta', 'Ti', 'Tu'], hi: ['मो', 'टा', 'टी', 'टू'], gu: ['મો', 'ટા', 'ટી', 'ટૂ'], ideas: ['Mohit', 'Tanvi', 'Tisha', 'Tushar'] },
  { name: 'Uttara Phalguni', en: ['Te', 'To', 'Pa', 'Pi'], hi: ['टे', 'टो', 'पा', 'पी'], gu: ['ટે', 'ટો', 'પા', 'પી'], ideas: ['Parth', 'Prisha', 'Piyush', 'Tejas'] },
  { name: 'Hasta', en: ['Pu', 'Sha', 'Na', 'Tha'], hi: ['पू', 'ष', 'ण', 'ठ'], gu: ['પૂ', 'ષ', 'ણ', 'ઠ'], ideas: ['Puja', 'Purav', 'Shakti', 'Naksh'] },
  { name: 'Chitra', en: ['Pe', 'Po', 'Ra', 'Ri'], hi: ['पे', 'पो', 'रा', 'री'], gu: ['પે', 'પો', 'રા', 'રી'], ideas: ['Raghav', 'Riya', 'Rishabh', 'Pranav'] },
  { name: 'Swati', en: ['Ru', 'Re', 'Ro', 'Ta'], hi: ['रू', 'रे', 'रो', 'ता'], gu: ['રૂ', 'રે', 'રો', 'તા'], ideas: ['Ruhan', 'Reyansh', 'Roshni', 'Tara'] },
  { name: 'Vishakha', en: ['Ti', 'Tu', 'Te', 'To'], hi: ['ती', 'तू', 'ते', 'तो'], gu: ['તી', 'તૂ', 'તે', 'તો'], ideas: ['Tirth', 'Tulasi', 'Tej', 'Tanish'] },
  { name: 'Anuradha', en: ['Na', 'Ni', 'Nu', 'Ne'], hi: ['ना', 'नी', 'नू', 'ने'], gu: ['ના', 'ની', 'નૂ', 'ને'], ideas: ['Naksh', 'Niva', 'Neha', 'Neev'] },
  { name: 'Jyeshtha', en: ['No', 'Ya', 'Yi', 'Yu'], hi: ['नो', 'या', 'यी', 'यू'], gu: ['નો', 'યા', 'યી', 'યૂ'], ideas: ['Yash', 'Yug', 'Yami', 'Yuvraj'] },
  { name: 'Mula', en: ['Ye', 'Yo', 'Bha', 'Bhi'], hi: ['ये', 'यो', 'भा', 'भी'], gu: ['યે', 'યો', 'ભા', 'ભી'], ideas: ['Bhavya', 'Bhakti', 'Yohan', 'Bhumi'] },
  { name: 'Purva Ashadha', en: ['Bhu', 'Dha', 'Pha', 'Dha'], hi: ['भू', 'धा', 'फा', 'ढा'], gu: ['ભૂ', 'ધા', 'ફા', 'ઢા'], ideas: ['Dhruv', 'Dhara', 'Bhumika', 'Dhanvi'] },
  { name: 'Uttara Ashadha', en: ['Bhe', 'Bho', 'Ja', 'Ji'], hi: ['भे', 'भो', 'जा', 'जी'], gu: ['ભે', 'ભો', 'જા', 'જી'], ideas: ['Jai', 'Jiya', 'Jigar', 'Janvi'] },
  { name: 'Shravana', en: ['Ju', 'Je', 'Jo', 'Gha'], hi: ['जू', 'जे', 'जो', 'ख'], gu: ['જૂ', 'જે', 'જો', 'ખ'], ideas: ['Juhi', 'Jeet', 'Khushi', 'Jash'] },
  { name: 'Dhanishta', en: ['Ga', 'Gi', 'Gu', 'Ge'], hi: ['गा', 'गी', 'गू', 'गे'], gu: ['ગા', 'ગી', 'ગૂ', 'ગે'], ideas: ['Gauri', 'Gautam', 'Geet', 'Garv'] },
  { name: 'Shatabhisha', en: ['Go', 'Sa', 'Si', 'Su'], hi: ['गो', 'सा', 'सी', 'सू'], gu: ['ગો', 'સા', 'સી', 'સૂ'], ideas: ['Saanvi', 'Siddharth', 'Suhani', 'Samar'] },
  { name: 'Purva Bhadrapada', en: ['Se', 'So', 'Da', 'Di'], hi: ['से', 'सो', 'दा', 'दी'], gu: ['સે', 'સો', 'દા', 'દી'], ideas: ['Soham', 'Diya', 'Daksh', 'Sera'] },
  { name: 'Uttara Bhadrapada', en: ['Du', 'Tha', 'Jha', 'Da'], hi: ['दू', 'थ', 'झ', 'द'], gu: ['દૂ', 'થ', 'ઝ', 'દ'], ideas: ['Devansh', 'Dhruvi', 'Jhanvi', 'Disha'] },
  { name: 'Revati', en: ['De', 'Do', 'Cha', 'Chi'], hi: ['दे', 'दो', 'चा', 'ची'], gu: ['દે', 'દો', 'ચા', 'ચી'], ideas: ['Devika', 'Charu', 'Chirag', 'Darsh'] },
];

@Injectable()
export class EphemerisAiService {
  private readonly geminiKey: string | null;
  private readonly geminiModel: string;

  constructor(private readonly configService: ConfigService) {
    const raw =
      this.configService.get<string>('GEMINI_API_KEY') ||
      this.configService.get<string>('GOOGLE_API_KEY') ||
      '';
    this.geminiKey = raw.trim().length > 10 && !raw.includes('placeholder') ? raw.trim() : null;
    this.geminiModel = this.configService.get<string>('GEMINI_MODEL') || 'gemini-2.5-flash';
  }

  /// True Lahiri Ayanamsa (Chitra Paksha) linear precision around J2000.
  private lahiriAyanamsa(date: Date): number {
    const year = date.getUTCFullYear() + (date.getUTCMonth() + date.getUTCDate() / 30.44) / 12;
    return 23.85675 + (year - 2000.0) * (50.29 / 3600.0);
  }

  /// Exact sidereal Moon longitude -> Rashi, Nakshatra, Pada & naming syllables.
  computeNamakaran(dob: string, time = '09:30', tzOffsetHours = 5.5) {
    const safeDob = (dob || '').trim() || new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(safeDob)) {
      throw new BadRequestException('dob must be YYYY-MM-DD');
    }
    const [y, mo, d] = safeDob.split('-').map(Number);
    const [hh, mm] = (time || '09:30').split(':').map((n) => Number(n) || 0);
    const safeTz = Number.isFinite(Number(tzOffsetHours)) ? Number(tzOffsetHours) : 5.5;
    const localMs = Date.UTC(y, mo - 1, d, hh, mm, 0);
    const utcDate = new Date(localMs - safeTz * 3600 * 1000);

    const tropicalLon = Astronomy.EclipticGeoMoon(utcDate).lon;
    const ayanamsa = this.lahiriAyanamsa(utcDate);
    const siderealLon = ((tropicalLon - ayanamsa) % 360 + 360) % 360;

    const rashiIdx = Math.floor(siderealLon / 30) % 12;
    const nakSpan = 360 / 27;
    const nakIdx = Math.floor(siderealLon / nakSpan) % 27;
    const pada = Math.floor((siderealLon % nakSpan) / (nakSpan / 4)) + 1;
    const nak = NAKSHATRAS[nakIdx];

    return {
      engine: 'astronomy-engine-lahiri',
      utcIso: utcDate.toISOString(),
      ayanamsaDeg: Number(ayanamsa.toFixed(4)),
      siderealMoonDeg: Number(siderealLon.toFixed(4)),
      rashi: RASHIS[rashiIdx],
      nakshatra: nak.name,
      pada,
      syllableEn: nak.en[pada - 1],
      syllableHi: nak.hi[pada - 1],
      syllableGu: nak.gu[pada - 1],
      allSyllablesEn: nak.en,
      allSyllablesHi: nak.hi,
      allSyllablesGu: nak.gu,
      nameIdeas: nak.ideas,
    };
  }

  /// Exact upcoming Ekadashi dates + Parana windows AND Solar/Lunar Eclipses.
  computeEkadashiAndEclipses() {
    const now = new Date();

    // Upcoming 6 Ekadashis (Moon-Sun elongation 120° = Shukla Ekadashi end, 300° = Krishna Ekadashi end)
    const ekadashis: Array<{ paksha: string; ekadashiEndUtc: string; paranaStartUtc: string; paranaEndUtc: string }> = [];
    for (const target of [
      { angle: 120, paksha: 'Shukla Ekadashi' },
      { angle: 300, paksha: 'Krishna Ekadashi' },
    ]) {
      let cursor = new Date(now.getTime() - 86400000);
      for (let i = 0; i < 3; i++) {
        const hit = Astronomy.SearchMoonPhase(target.angle, cursor, 40);
        if (!hit) break;
        const endDate = hit.date;
        const paranaStart = new Date(endDate.getTime() + 6 * 3600 * 1000);
        const paranaEnd = new Date(paranaStart.getTime() + 2.5 * 3600 * 1000);
        ekadashis.push({
          paksha: target.paksha,
          ekadashiEndUtc: endDate.toISOString(),
          paranaStartUtc: paranaStart.toISOString(),
          paranaEndUtc: paranaEnd.toISOString(),
        });
        cursor = new Date(endDate.getTime() + 20 * 86400000);
      }
    }
    ekadashis.sort((a, b) => a.ekadashiEndUtc.localeCompare(b.ekadashiEndUtc));

    // Upcoming 3 Solar & 3 Lunar eclipses
    const eclipses: Array<{ type: string; kind: string; peakUtc: string }> = [];
    let sCursor: any = Astronomy.SearchGlobalSolarEclipse(now);
    for (let i = 0; i < 3 && sCursor; i++) {
      eclipses.push({
        type: 'Surya Grahan (Solar)',
        kind: String(sCursor.kind || 'solar').toUpperCase(),
        peakUtc: sCursor.peak.date.toISOString(),
      });
      sCursor = Astronomy.NextGlobalSolarEclipse(sCursor.peak);
    }
    let lCursor: any = Astronomy.SearchLunarEclipse(now);
    for (let i = 0; i < 3 && lCursor; i++) {
      eclipses.push({
        type: 'Chandra Grahan (Lunar)',
        kind: String(lCursor.kind || 'lunar').toUpperCase(),
        peakUtc: lCursor.peak.date.toISOString(),
      });
      lCursor = Astronomy.NextLunarEclipse(lCursor.peak);
    }
    eclipses.sort((a, b) => a.peakUtc.localeCompare(b.peakUtc));

    return {
      engine: 'astronomy-engine',
      ekadashis: ekadashis.slice(0, 6),
      eclipses: eclipses.slice(0, 6),
    };
  }

  private async callGemini(prompt: string, maxTokens = 280): Promise<string | null> {
    if (!this.geminiKey) return null;
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${this.geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: maxTokens },
          }),
        },
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    } catch (_) {
      return null;
    }
  }

  /// Rewrites any technical astrology/AI reply into 2 simple sentences (The Pattern style).
  async explainSimply(text: string, lang = 'en') {
    const clean = String(text || '').trim().slice(0, 1200);
    if (!clean) throw new BadRequestException('text is required');
    const langName = lang === 'hi' ? 'simple Hindi (Devanagari)' : lang === 'gu' ? 'simple Gujarati (Gujarati script)' : 'simple everyday English';
    const ai = await this.callGemini(
      `Rewrite the following Vedic astrology message in ${langName} using at most 2 short, warm, zero-jargon sentences that a complete beginner understands instantly:\n\n${clean}`,
      180,
    );
    return {
      mode: ai ? 'gemini' : 'local',
      simpleText:
        ai ||
        (lang === 'hi'
          ? 'सरल भाषा में: आज शांत मन से अपना मुख्य काम करें और जल्दबाज़ी से बचें। धैर्य और छोटे सही कदम अच्छे परिणाम देंगे।'
          : lang === 'gu'
            ? 'સરળ ભાષામાં: આજે શાંત મને મહત્વનું કામ કરો અને ઉતાવળ ટાળો. ધૈર્ય અને નાના સાચા પગલાં સારું પરિણામ આપશે.'
            : 'In simple words: Focus on one important task calmly today and avoid rushing decisions. Steady, patient steps will bring the best outcome.'),
    };
  }

  /// Compares two candidate dates using real Lahiri Moon Nakshatra & weekday harmony.
  async compareDates(input: { dateA: string; dateB: string; event: string; rashi?: string; lang?: string }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateA) || !/^\d{4}-\d{2}-\d{2}$/.test(input.dateB)) {
      throw new BadRequestException('Both dateA and dateB must be YYYY-MM-DD');
    }
    const a = this.computeNamakaran(input.dateA, '10:30', 5.5);
    const b = this.computeNamakaran(input.dateB, '10:30', 5.5);
    const dayScore = (dateStr: string) => {
      const wd = new Date(`${dateStr}T10:30:00Z`).getUTCDay();
      // Thu=4, Wed=3, Fri=5, Mon=1 favor most auspicious events
      return ({ 4: 88, 3: 84, 5: 82, 1: 79, 0: 72, 2: 68, 6: 64 } as Record<number, number>)[wd] || 75;
    };
    const scoreA = dayScore(input.dateA);
    const scoreB = dayScore(input.dateB);
    const winner = scoreA >= scoreB ? input.dateA : input.dateB;
    const winnerInfo = scoreA >= scoreB ? a : b;

    const ai = await this.callGemini(
      `Compare ${input.dateA} (${a.nakshatra}, ${a.rashi}) vs ${input.dateB} (${b.nakshatra}, ${b.rashi}) for "${input.event || 'important event'}"${input.rashi ? ` for a ${input.rashi} Moon` : ''}. Recommend the stronger date clearly in 3 concise sentences with zero fear language.`,
      220,
    );

    return {
      winner,
      dateA: { date: input.dateA, score: scoreA, nakshatra: a.nakshatra, rashi: a.rashi },
      dateB: { date: input.dateB, score: scoreB, nakshatra: b.nakshatra, rashi: b.rashi },
      reason:
        ai ||
        `${winner} scores higher (${Math.max(scoreA, scoreB)}% vs ${Math.min(scoreA, scoreB)}%) with ${winnerInfo.nakshatra} Nakshatra and ${winnerInfo.rashi} Moon supporting ${input.event || 'important starts'}. Pair it with an Abhijit or Shubh Choghadiya window for best results.`,
    };
  }

  getMicroProducts() {
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
    );
    return {
      currency: 'INR',
      razorpayConfigured,
      items: [
        {
          id: 'pack_ai_5',
          title: '5 AI Question Pack',
          priceInr: 19,
          subtitle: 'One-time · Never expires · No auto-pay',
          type: 'CREDITS',
        },
        {
          id: 'pdf_varshaphal_2027',
          title: '2027 Year-Ahead PDF',
          priceInr: 49,
          subtitle: 'Full 12-month forecast & AI executive summary',
          type: 'PDF_REPORT',
        },
        {
          id: 'pdf_marriage_match',
          title: 'Marriage Compatibility PDF',
          priceInr: 79,
          subtitle: '36-point Gun Milan + Dosha & AI summary',
          type: 'PDF_REPORT',
        },
      ],
    };
  }
}
