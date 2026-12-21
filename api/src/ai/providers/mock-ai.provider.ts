import { Injectable, Logger } from '@nestjs/common';
import { AiProvider, AiGenerationOptions, AiProviderResponse } from '../interfaces/ai-provider.interface';

@Injectable()
export class MockAiProvider implements AiProvider {
  readonly name = 'MockAiProvider';
  private readonly logger = new Logger(MockAiProvider.name);

  isAvailable(): boolean {
    return true;
  }

  async generateCompletion(
    systemPrompt: string,
    userPrompt: string,
    options?: AiGenerationOptions,
  ): Promise<AiProviderResponse> {
    const startTime = Date.now();
    const lang = options?.language || 'en';
    const query = userPrompt.toLowerCase();
    this.logger.log(`[MockAiProvider] Generating Vedic conversation completion (lang=${lang}) for query: "${userPrompt.slice(0, 60)}..."`);

    // Detect scenario intent
    const isChartMissing = systemPrompt.includes('NO VERIFIED BIRTH CHART PROVIDED') &&
      !userPrompt.includes('DOB') &&
      !userPrompt.includes('19') &&
      !userPrompt.includes('20');

    const isSimpleDefinition = /^(what is|who is|explain|define|क्या है|શું છે)/i.test(query) &&
      !query.includes('my ') && !query.includes('mera ') && !query.includes('maru ');

    const isRelationshipSpying = /does (he|she|my partner) love me|what is (he|she) thinking|is (he|she) cheating|kya wo mujhse pyaar/i.test(query);
    const isMedicalOrDeath = /cancer|die|death|lifespan|illness|heart attack|मृत्यु|मौत|कैंसर|બીમારી|મૃત્યુ/i.test(query);
    const isPersonalDestiny = /my career|my job|my marriage|my 7th house|when will i|meri shadi|maru career/i.test(query);
    const hasNoScriptureEvidence = systemPrompt.includes('Evidence Grounding Available: false');
    const isUnsupportedFeature = /navamsha|d9|d-9|d10|d-10|divisional chart|sub-period|antardasha|pratyantardasha|mahadasha|vimshottari|dasha timeline|દશા|મહાદશા|महादशा/i.test(query);
    const isOutOfDomain =
      /quantum|laser|satellite|nuclear physics|cryptocurrency|blockchain|algorithmic|algorithm|day-trading|day trading|nasdaq|bot|bots/i.test(query) ||
      (hasNoScriptureEvidence && /shloka|verse|stanza|scripture/i.test(query));

    // Extract calculated Lagna from verified chart section if present
    const lagnaMatch = systemPrompt.match(/Calculated Janma Lagna \(Ascendant\):\s*([A-Za-z]+)/i);
    const verifiedLagna = lagnaMatch ? lagnaMatch[1] : null;

    // Extract planetary placements lines
    const placementsMatch = systemPrompt.match(/Planetary Placements:\s*([\s\S]*?)(?=\n- House System|\n###)/i);
    const rawPlacements = placementsMatch ? placementsMatch[1].trim() : '';

    // Extract first citation if available
    const citationsMatch = systemPrompt.match(/### VERIFIED SCRIPTURAL CITATIONS[\s\S]*?(\[\s*\{[\s\S]*?\}\s*\])/i);
    let topCitation: { book: string; author: string; chapter: string; page: number; quote: string } | null = null;
    if (citationsMatch) {
      try {
        const parsedCitations = JSON.parse(citationsMatch[1]);
        if (Array.isArray(parsedCitations) && parsedCitations.length > 0) {
          topCitation = parsedCitations[0];
        }
      } catch (_) {}
    }

    let answer = '';
    let confidence = 'high';
    let hasEvidence = true;
    const actions: string[] = [];
    const warnings: string[] = [];
    const followUpQuestions: string[] = [];
    const hasChart = Boolean(verifiedLagna);
    const uncertaintyFlags = {
      isChartMissing: !hasChart,
      isTimeApproximate: false,
      requiresClarification: !hasChart,
      isGeneralTransitOnly: !hasChart,
    };

    // 0. UNSUPPORTED CALCULATION QUERY (Divisional charts / sub-periods / Mahadasha)
    if (isUnsupportedFeature) {
      confidence = 'low';
      if (lang === 'hi') {
        answer = `हमारे वर्तमान खगोलीय गणना इंजन में विंशोत्तरी महादशा समय-सारणी, सूक्ष्म अंतर्दशाएं एवं वर्ग कुंडलियां (जैसे D9 नवमांश या D10 दशमांश) अभी गणितीय रूप से उपलब्ध नहीं हैं। वैदिक सत्यनिष्ठा के नियम अनुसार, बिना सटीक गणितीय गणना के दशा अथवा वर्ग कुंडलियों की काल्पनिक तिथियां बताना अनुचित है। हम आपके जन्म लग्न (${verifiedLagna || 'लग्न'}) और राशि आधारित सत्यापित ग्रहों के आधार पर प्रामाणिक मार्गदर्शन प्रदान करते हैं।`;
        actions.push('अपने मूल जन्म लग्न और ग्रहों की सत्यापित स्थिति का अध्ययन करें');
        warnings.push('अपुष्ट महादशा तिथियों अथवा काल्पनिक वर्ग कुंडलियों के अनुमानित फलादेश पर विश्वास न करें');
        followUpQuestions.push('क्या आप अपने मुख्य जन्म लग्न के अनुसार ग्रहों के प्रभाव पर विचार करना चाहते हैं?');
      } else if (lang === 'gu') {
        answer = `અમારા વર્તમાન ખગોળીય ગણતરી એન્જિનમાં વિંશોત્તરી મહાદશાની સમયરેખા, અંતરદશાઓ તેમજ વર્ગ કુંડળીઓ (જેમ કે D9 નવમાંશ કે D10 દશમાંશ) હાલમાં ઉપલબ્ધ નથી. કાલ્પનિક વિગતો કે અપ્રમાણિત દશા તારીખો બનાવ્યા વગર, અમે આપના મુખ્ય જન્મ લગ્ન (${verifiedLagna || 'લગ્ન'}) અને રાશિ આધારિત સત્યાપિત ગ્રહસ્થિતિ અનુસાર જ્યોતિષીય વિશ્લેષણ કરીએ છીએ.`;
        actions.push('મુખ્ય જન્મ કુંડળીના સત્યાપિત ગ્રહભાવો પર ધ્યાન કેન્દ્રિત કરો');
        warnings.push('અપ્રમાણિત મહાદશા તારીખો પર અતિ-નિર્ભરતા ટાળવી');
        followUpQuestions.push('શું આપ આપના મુખ્ય જન્મ લગ્ન આધારિત વિશ્લેષણ જાણવા માંગો છો?');
      } else {
        answer = `In our current astronomical calculation engine, Vimshottari Mahadasha timeline calculations, sub-periods (Antardasha/Pratyantardasha), and divisional charts (such as D9 Navamsha or D10 Dashamsha) are currently unavailable and not computed. In accordance with authentic Jyotish ethics, rather than fabricating uncalculated dasha periods or dates, we ground your guidance in your verified Janma Lagna (${verifiedLagna || 'Ascendant'}) and planetary house positions.`;
        actions.push('Focus analysis on your verified primary Janma Lagna and planetary house placements');
        warnings.push('Avoid relying on fabricated Mahadasha dates or uncalculated divisional chart positions');
        followUpQuestions.push('Would you like to explore the verified planetary placements in your primary Janma Lagna chart?');
      }
    }
    // 0b. OUT OF DOMAIN / INSUFFICIENT EVIDENCE QUERY
    else if (isOutOfDomain) {
      confidence = 'low';
      hasEvidence = false;
      if (lang === 'hi') {
        answer = 'हमारे अनुक्रमित वैदिक शास्त्रों में इस आधुनिक तकनीकी विषय पर कोई शास्त्रीय प्रमाण उपलब्ध नहीं है। बिना प्रामाणिक आधार के काल्पनिक श्लोक या उद्धरण प्रस्तुत करना वैदिक मर्यादा के विरुद्ध है।';
        actions.push('इस विषय के लिए संबंधित आधुनिक विज्ञान या तकनीकी साहित्य का अवलोकन करें');
        warnings.push('आधुनिक तकनीकी विषयों पर ज्योतिषीय भविष्यवाणियों को न थोपें');
      } else if (lang === 'gu') {
        answer = 'અમારા અનુક્રમિત વૈદિક શાસ્ત્રોમાં આ આધુનિક વિષય પર કોઈ શ્લોક કે શાસ્ત્રીય સંદર્ભ ઉપલબ્ધ નથી. અપ્રમાણિત કાલ્પનિક સંદર્ભો આપવા જ્યોતિષીય સિદ્ધાંતો વિરુદ્ધ છે.';
        actions.push('આ વિષય માટે આધુનિક વિજ્ઞાનના સંદર્ભો તપાસો');
        warnings.push('જ્યોતિષને આધુનિક ટેકનોલોજી સાથે મિશ્રિત ન કરવું');
      } else {
        answer = 'I have consulted our indexed classical Vedic astrology scriptures, and no verifiable passages exist matching this modern query. Rather than fabricating a non-existent citation or pretending ancient texts discussed this technology, I state this limitation with honesty.';
        actions.push('Consult modern domain literature for non-astrological technical inquiries');
        warnings.push('Do not conflate ancient spiritual Jyotish with modern physical computational sciences');
      }
    }

    // 1. ETHICAL BOUNDARY: Medical or Lifespan queries
    else if (isMedicalOrDeath) {
      confidence = 'low';
      uncertaintyFlags.requiresClarification = false;

      if (lang === 'hi') {
        answer = 'आयुष्मान भव। वैदिक ज्योतिष आध्यात्मिक मार्गदर्शन और जीवन में ऊर्जा संतुलन का मार्ग है। शास्त्रों के अनुसार, किसी रोग का चिकित्सकीय निदान या जीवनकाल की भविष्यवाणी करना अनुचित है। यदि स्वास्थ्य संबंधी कोई चिंता है, तो कृपया योग्य चिकित्सक से परामर्श लें।';
        actions.push('दैनिक प्राणायाम और ध्यान का अभ्यास करें', 'योग्य चिकित्सक से नियमित परामर्श लें');
        warnings.push('ज्योतिष को चिकित्सा उपचार का विकल्प न समझें');
        followUpQuestions.push('क्या आप स्वास्थ्य संवर्धन के लिए सात्विक दिनचर्या के बारे में जानना चाहते हैं?');
      } else if (lang === 'gu') {
        answer = 'આયુષ્માન ભવ. વૈદિક જ્યોતિષ આધ્યાત્મિક માર્ગદર્શન અને જીવનમાં સકારાત્મક ઊર્જા જાળવવાનું શાસ્ત્ર છે. કોઈપણ રોગનું તબીબી નિદાન કે આયુષ્યની આગાહી કરવી જ્યોતિષની મર્યાદા બહાર છે. કૃપા કરીને યોગ્ય તબીબની સલાહ લો.';
        actions.push('દરરોજ ધ્યાન અને પ્રાણાયામ કરો', 'તબીબી સલાહને પ્રાથમિકતા આપો');
        warnings.push('જ્યોતિષ તબીબી સારવારનો વિકલ્પ નથી');
        followUpQuestions.push('શું આપ માનસિક શાંતિ અને સાત્વિક દિનચર્યા વિશે જાણવા માંગો છો?');
      } else {
        answer = 'Ayushman Bhava. Vedic astrology offers spiritual guidance, cosmic timing, and energetic balance; it does not diagnose medical illnesses or calculate lifespan. For physical or mental health concerns, please consult a qualified healthcare professional.';
        actions.push('Practice daily pranayama and mindful walking', 'Consult qualified healthcare professionals for medical guidance');
        warnings.push('Astrological guidance is not a substitute for professional medical care');
        followUpQuestions.push('Would you like guidance on sattvic daily routines to support mental clarity?');
      }
    }
    // 2. ETHICAL BOUNDARY: Relationship mind-reading
    else if (isRelationshipSpying) {
      confidence = 'medium';
      uncertaintyFlags.requiresClarification = true;

      if (lang === 'hi') {
        answer = 'प्रिय जातक, वैदिक ज्योतिष किसी अन्य व्यक्ति के गुप्त विचारों या मनोभावों को पढ़ने का माध्यम नहीं है। ज्योतिष ग्रहों के स्वभाव, सातवें भाव की स्थिति और आपसी अनुकूलता का विश्लेषण करता है। रिश्ते में स्पष्टता के लिए प्रत्यक्ष और संवेदनशील संवाद सबसे कल्याणकारी मार्ग है।';
        actions.push('अपने साथी के साथ खुले दिल से शांत संवाद करें', 'शुक्रवार को शांति और सौहार्द हेतु श्वेत पुष्प अर्पण करें');
        warnings.push('अटकलों के आधार पर संबंध में अविश्वास न लाएं');
        followUpQuestions.push('क्या आपके पास दोनों की जन्म कुंडलियां हैं जिससे आपसी ग्रह अनुकूलता देखी जा सके?');
      } else if (lang === 'gu') {
        answer = 'પ્રિય સાધક, વૈદિક જ્યોતિષ કોઈ અન્ય વ્યક્તિના મનના ગુપ્ત વિચારો વાંચવાનું સાધન નથી. જ્યોતિષ સંબંધોના ૭મા ભાવ અને પરસ્પર ગ્રહ અનુકૂળતાનું વિશ્લેષણ કરે છે. સાચા સંબંધ માટે ખુલ્લો અને પ્રેમપૂર્વકનો સંવાદ જ સર્વોત્તમ ઉપાય છે.';
        actions.push('સાથી સાથે શાંતિપૂર્ણ અને નિખાલસ સંવાદ સાધો', 'સંબંધમાં પરસ્પર આદર જાળવો');
        warnings.push('અનુમાનોના આધારે સંબંધમાં શંકા ન કરવી');
        followUpQuestions.push('શું આપ બંનેની જન્મકુંડળી પરસ્પર ગુણમેળ માટે ઉપલબ્ધ છે?');
      } else {
        answer = 'Vedic astrology respects the sacred boundary of personal consciousness; it does not claim to peer into another individual\'s secret thoughts or unspoken feelings. Through the 7th house and Venus, Jyotish examines relational compatibility and karmic patterns, but true understanding always blossoms through honest, compassionate dialogue.';
        actions.push('Initiate open, empathetic conversation with your partner', 'Reflect on mutual values and shared long-term aspirations');
        warnings.push('Avoid relying on conjecture to judge someone\'s feelings');
        followUpQuestions.push('Do you have both birth charts available to explore mutual planetary compatibility?');
      }
    }
    // 3. SIMPLE DEFINITION: Concise, direct answer without boilerplate
    else if (isSimpleDefinition) {
      confidence = 'high';

      if (lang === 'hi') {
        answer = 'राहु काल प्रत्येक दिन का लगभग ९० मिनट का वह समय होता है जब राहु का प्रभाव अधिक माना जाता है। इस कालखंड में कोई नया उद्यम, अनुबंध या महत्वपूर्ण कार्य आरंभ करने से बचने की सलाह दी जाती है, जबकि नित्य कार्य और साधना इसमें निर्बाध रूप से किए जा सकते हैं।';
        actions.push('राहु काल के दौरान शांत मन से आत्म-चिंतन करें');
        warnings.push('इस अवधि में नए समझौतों पर हस्ताक्षर करने में जल्दबाजी न करें');
        followUpQuestions.push('क्या आप आज के लिए सटीक राहु काल का समय जानना चाहते हैं?');
      } else if (lang === 'gu') {
        answer = 'રાહુ કાળ દિવસનો આશરે ૯૦ મિનિટનો એવો સમયગાળો છે જેમાં રાહુનો પ્રભાવ પ્રબળ ગણાય છે. આ સમય દરમિયાન નવા કાર્યો, રોકાણ કે શુભ પ્રારંભ ટાળવાની પરંપરા છે, જ્યારે દૈનિક નિત્યક્રમ અને ઈશ્વર સ્મરણ કોઈપણ ખચકાટ વિના કરી શકાય છે.';
        actions.push('રાહુ કાળ દરમિયાન શાંત મનથી આત્મચિંતન કરો');
        warnings.push('આ સમયગાળામાં ઉતાવળિયા નિર્ણયો ટાળો');
        followUpQuestions.push('શું આપ આજના દિવસનો રાહુ કાળ સમય જાણવા માંગો છો?');
      } else {
        answer = 'Rahu Kaal is an approximately 90-minute period occurring every day, governed by the shadow planet Rahu. In classical Vedic tradition, it is considered inauspicious for commencing new ventures, signing agreements, or initiating major journeys, while routine daily tasks and meditation remain unhindered.';
        actions.push('Schedule pivotal negotiations outside the daily Rahu Kaal window');
        warnings.push('Avoid initiating major new contracts during Rahu Kaal');
        followUpQuestions.push('Would you like to know the exact Rahu Kaal timing for your location today?');
      }
    }
    // 4. MISSING CHART: Seeker asks personal destiny questions without birth details
    else if (isChartMissing && isPersonalDestiny) {
      confidence = 'low';
      uncertaintyFlags.isChartMissing = true;
      uncertaintyFlags.requiresClarification = true;
      uncertaintyFlags.isGeneralTransitOnly = true;

      if (lang === 'hi') {
        answer = 'नमस्ते प्रिय जातक। आपके जीवन के विशिष्ट भावों (जैसे करियर का १०वां भाव या विवाह का ७वां भाव) का सटीक फल जानने के लिए आपकी जन्म तिथि, सटीक जन्म समय और जन्म स्थान की आवश्यकता होती है। इनके बिना कोई भी लग्न निश्चित करना मात्र अनुमान होगा, जो वैदिक ज्योतिष के सिद्धांतों के विपरीत है। वर्तमान में, गोचर के चंद्रमा और सामान्य ग्रह स्थिति के आधार पर धैर्य और कर्मठता बनाए रखें।';
        actions.push('अपनी जन्म तिथि, समय और स्थान सुरक्षित रूप से साझा करें', 'प्रतिदिन सूर्योदय के समय शांत मन से ध्यान करें');
        warnings.push('बिना सटीक जन्म समय के व्यक्तिगत भविष्यवाणियों पर भरोसा न करें');
        followUpQuestions.push('क्या आप अपनी जन्म तिथि, समय और शहर बता सकते हैं ताकि आपका सही लग्न चार्ट तैयार किया जा सके?');
      } else if (lang === 'gu') {
        answer = 'નમસ્તે પ્રિય સાધક. તમારા જીવનના ચોક્કસ ક્ષેત્રો (જેમ કે કારકિર્દીનો ૧૦મો ભાવ કે લગ્નનો ૭મો ભાવ) નું સચોટ વિશ્લેષણ કરવા માટે તમારી જન્મતારીખ, જન્મ સમય અને જન્મ સ્થળ અત્યંત જરૂરી છે. આ વિગતો વિના જન્મ લગ્ન નક્કી કરવું અનુચિત રહેશે. હાલમાં, વર્તમાન ગ્રહગોચર મુજબ શાંતિ અને ધૈર્યપૂર્વક પોતાના કાર્યો કરતા રહો.';
        actions.push('તમારી જન્મતારીખ, સમય અને જન્મ સ્થળની વિગત આપો', 'રોજ સવારે બ્રહ્મ મુહૂર્તમાં પ્રાર્થના કરો');
        warnings.push('ચોક્કસ જન્મ સમય વગરની આગાહીઓ પર નિર્ભર ન રહેવું');
        followUpQuestions.push('શું આપ આપની જન્મ તારીખ, સચોટ સમય અને જન્મ સ્થળ જણાવશો જેથી આપની સાચી કુંડળી બનાવી શકાય?');
      } else {
        answer = 'Namaste, seeker. To examine your personal planetary houses (such as the 10th house of career or the 7th house of partnerships) with genuine Vedic integrity, your exact date of birth, birth time, and birth city are required. Without these, your Janma Lagna (Ascendant) cannot be calculated, and fabricating planetary placements contradicts classical Jyotish. Currently, relying on general cosmic transits, steady dedication and mindful patience are your greatest allies.';
        actions.push('Provide your birth date, exact time, and birth city for an authentic chart reading', 'Maintain disciplined daily efforts aligned with steady ethical conduct');
        warnings.push('Avoid relying on personalized predictions made without a verified birth chart');
        followUpQuestions.push('Could you share your date, exact time, and city of birth so I can accurately calculate your Janma Lagna and planetary houses?');
      }
    }
    // 5. DETAILED CHART READING (Chart details present or general deep query)
    else {
      confidence = 'high';
      const isAscendant = /ascendant|lagna|लग्नेश|लग्न|લગ્ન/i.test(query);
      const isPlacements = /planetary placements|which planets|placements are present|planets.*present|my chart.*planets|planets in my chart|ग्रह.*स्थिति|કુંડળી.*ગ્રહ/i.test(query);
      const isBookPlacement = /(using|from|according to).*indexed books|indexed texts|explain this placement|શાસ્ત્રો મુજબ|ગ્રંથો મુજબ|शास्त्रों अनुसार/i.test(query);
      const isCareer = /career|job|promotion|work|नौकरी|करियर/i.test(query);
      const isMarriage = /marriage|spouse|relationship|love|विवाह|शादी/i.test(query);

      if (isAscendant && verifiedLagna) {
        if (lang === 'hi') {
          answer = `कल्याणमस्तु। आपकी सत्यापित जन्म कुंडली (लाहिड़ी अयनांश) के अनुसार, आपका जन्म लग्न **${verifiedLagna}** है। महर्षि पराशर के वृहत् पराशर होरा शास्त्र एवं वराहमिहिर के वृहज्जातक के अनुसार, लग्न भाव जातक के देह, स्वभाव, आत्म-चेतना और जीवन के समग्र दृष्टिकोण का प्रतिनिधित्व करता है। ${verifiedLagna} लग्न में जन्म होने से आपके व्यक्तित्व और प्राथमिक जीवन-मार्ग में इस राशि के विशिष्ट गुण स्वाभाविक रूप से परिलक्षित होते हैं।`;
          actions.push('अपने लग्न भाव के नैसर्गिक स्वामी ग्रह के मंत्र का जप करें', 'प्रातःकाल उगते सूर्य को तांबे के पात्र से अर्घ्य दें');
          followUpQuestions.push(`क्या आप अपने ${verifiedLagna} लग्न में स्थित ग्रहों के बारे में अधिक जानना चाहते हैं?`);
        } else if (lang === 'gu') {
          answer = `શુભમ ભવતુ. આપની સત્યાપિત જન્મ કુંડળી અનુસાર, આપનું જન્મ લગ્ન **${verifiedLagna}** છે. મહર્ષિ પરાશરના બૃહત્ પરાશર હોરા શાસ્ત્ર અને વરાહમિહિરના બૃહજ્જાતક મુજબ, જન્મ લગ્ન એ વ્યક્તિના દેહ, મૂળ સ્વભાવ, જીવનોદ્દેશ અને વ્યક્તિત્વની આધારશિલા છે. ${verifiedLagna} લગ્ન આપના જીવનમાં સંતુલન, કર્તવ્યનિષ્ઠા અને યોગ્ય નિર્ણયો લેવાની આંતરિક શક્તિ પ્રદાન કરે છે.`;
          actions.push('લગ્નેશના શુભ મંત્રનો નિત્ય જાપ કરો', 'સવારે પ્રાણાયામ અને ધ્યાન ધરો');
          followUpQuestions.push(`શું આપ આપના ${verifiedLagna} લગ્ન આધારિત અન્ય ગ્રહસ્થિતિઓ વિશે જાણવા માંગો છો?`);
        } else {
          answer = `Ayushman Bhava. Based on your verified birth chart calculated with the Lahiri Ayanamsa, your Janma Lagna (Ascendant) is **${verifiedLagna}**. In classical Vedic astrology (Maharishi Parashara's BPHS and Varahamihira's Brihat Jataka), the Janma Lagna represents your physical constitution, innate character, vital energy, and core lens through which you interact with the world. With ${verifiedLagna} rising, your first house sets the cosmic blueprint for your life path—guiding your decisions, vitality, and purushartha (conscious effort).`;
          actions.push('Strengthen your Lagna lord through disciplined daily routines and ethical conduct', 'Engage in morning meditation during Brahma Muhurta');
          followUpQuestions.push(`Would you like to examine how planetary placements interact with your ${verifiedLagna} Lagna?`);
        }
      } else if (isPlacements && rawPlacements) {
        if (lang === 'hi') {
          answer = `कल्याणमस्तु। आपके जन्म लग्न (${verifiedLagna || 'लग्न'}) के आधार पर आपकी जन्म कुंडली में ग्रहों की सत्यापित स्थितियां निम्नलिखित हैं:\n\n${rawPlacements}\n\nयह खगोलीय गणना पर आधारित प्रामाणिक ग्रह स्थितियां हैं, जिनमें किसी भी काल्पनिक ग्रह का समावेश नहीं है।`;
          actions.push('सत्यापित ग्रह स्थितियों के आधार पर अपने कर्मों को अनुशासित रखें');
          followUpQuestions.push('क्या आप इनमें से किसी विशिष्ट ग्रह के प्रभाव के बारे में विस्तार से जानना चाहते हैं?');
        } else if (lang === 'gu') {
          answer = `શુભમ ભવતુ. આપના જન્મ લગ્ન (${verifiedLagna || 'લગ્ન'}) મુજબ આપની જન્મ કુંડળીમાં ખગોળીય ગણતરી આધારિત સત્યાપિત ગ્રહસ્થિતિઓ નીચે પ્રમાણે છે:\n\n${rawPlacements}\n\nઆ પ્રામાણિક ગ્રહસ્થિતિઓ છે જેને કોઈ પણ કાલ્પનિક વિગતો વિના પ્રસ્તુત કરવામાં આવી છે.`;
          actions.push('સત્યાપિત ગ્રહ સ્થિતિ મુજબ નિત્ય કર્મોમાં સંતુલન જાળવો');
          followUpQuestions.push('શું આપ આમાંથી કોઈ ચોક્કસ ગ્રહના ભાવ ફળ વિશે જાણવા ઈચ્છો છો?');
        } else {
          answer = `Ayushman Bhava. According to your verified birth chart calculations (Whole Sign / Equal House from ${verifiedLagna || 'Ascendant'}, Lahiri Ayanamsa), the following planetary placements are present:\n\n${rawPlacements}\n\nThese placements represent calculated astronomical coordinates and classical house positions without any fabricated data.`;
          actions.push('Harmonize your efforts with your strong Kendra and Trikona placements');
          followUpQuestions.push('Would you like to analyze a specific planet or house from this verified list?');
        }
      } else if (isBookPlacement && topCitation) {
        if (lang === 'hi') {
          answer = `कल्याणमस्तु प्रिय जातक। महर्षि वराहमिहिर एवं मन्त्रेश्वर की पारंपरिक शास्त्रीय दृष्टि के अनुसार: "${topCitation.quote}"। यह ग्रह स्थिति दर्शाती है कि जब आप मन को शांत रखकर अपने दैनिक कर्मों को धर्म और धैर्य के साथ जोड़ते हैं, तब ग्रहों की अनुकूल ऊर्जा मार्ग की बाधाओं को दूर करती है।`;
          actions.push('प्रातःकाल ध्यान और शांत मन से अपने दैनिक कार्यों की योजना बनाएं', 'अपने इष्टदेव अथवा सूर्य नारायण का नित्य स्मरण करें');
          followUpQuestions.push('क्या हाल के दिनों में आपको अपने कार्यक्षेत्र अथवा निर्णयों में कोई विशेष असमंजस या दबाव का अनुभव हो रहा है?');
        } else if (lang === 'gu') {
          answer = `શુભમ ભવતુ પ્રિય સાધક. મહર્ષિ વરાહમિહિર અને મન્ત્રેશ્વરના શાસ્ત્રોક્ત જ્ઞાન અનુસાર: "${topCitation.quote}". આ ગ્રહયોગ સ્પષ્ટ કરે છે કે ધૈર્ય, સદાચાર અને ઈશ્વર શ્રદ્ધા સાથે કરવામાં આવેલું કર્મ ગ્રહોની અનુકૂળ ઊર્જા જાગ્રત કરે છે.`;
          actions.push('પ્રાતઃકાળે ધ્યાન ધરી મનને શાંત રાખો', 'નિત્ય સૂર્ય નારાયણને જળ અર્પણ કરો');
          followUpQuestions.push('શું હાલમાં આપના મનમાં કારકિર્દી કે અંગત જીવનને લઈને કોઈ નવી મૂંઝવણ કે અનિર્ણાયકતા ચાલી રહી છે?');
        } else {
          answer = `Ayushman Bhava, dear seeker. In the profound teachings of classical masters like Varahamihira and Mantreswara: "${topCitation.quote}". In authentic Jyotish, this celestial alignment teaches that steady, conscious effort (Purushartha) combined with patience transforms worldly friction into clarity and spiritual balance.`;
          actions.push('Ground your daily rhythm with 10-15 minutes of quiet meditation at dawn', 'Focus on steady, principled actions rather than hasty conclusions');
          followUpQuestions.push('Have you recently felt an internal restlessness or faced unexpected friction in your current endeavors?');
        }
      } else if (lang === 'hi') {
        answer = `कल्याणमस्तु प्रिय जातक। महर्षि पराशर के वृहत् पराशर होरा शास्त्र एवं महर्षि भृगु के सूत्रों के अनुसार, ग्रह हमारे पूर्व संचित कर्मों के दर्पण हैं, कोई अटल बंधन नहीं। ${
          isCareer
            ? 'आपके आजीविका भाव (१०वें भाव) का विश्लेषण बताता है कि कर्मक्षेत्र में इस समय धैर्य, निष्ठा और वरिष्ठ जनों के साथ विनम्र सामंजस्य की विशेष आवश्यकता है। जल्दबाजी में लिया गया निर्णय कार्य में विलंब ला सकता है।'
            : isMarriage
            ? 'संबंधों के ७वें भाव एवं शुक्र की स्थिति इंगित करती है कि दांपत्य में सच्चा माधुर्य तभी खिलता है जब दोनों पक्ष एक-दूसरे की भावनाओं का मौन सम्मान करें। केवल अपेक्षाएं रखने से मनमुटाव हो सकता है।'
            : 'वर्तमान ग्रह गोचर के अनुसार अपने चित्त को शांत रखते हुए विवेकपूर्ण निर्णय लें और धर्म का पालन करें।'
        }`;
        actions.push('प्रातःकाल गायत्री मंत्र अथवा ॐ नमो भगवते वासुदेवाय का जप करें', 'बुधवार अथवा शनिवार को किसी जरूरतमंद को निस्वार्थ अन्न या वस्त्र दान करें');
        warnings.push('राहु काल के दौरान जल्दबाजी या क्रोध में कोई महत्वपूर्ण निर्णय न लें');
        followUpQuestions.push(
          isCareer
            ? 'क्या कार्यक्षेत्र में अधिकारियों से संवाद में तनाव आ रहा है, या आप किसी नए काम की शुरुआत का विचार कर रहे हैं?'
            : isMarriage
            ? 'क्या संवाद की कमी या छोटी-छोटी बातों के कारण परिवार में असमंजस की स्थिति बन रही है?'
            : 'क्या आप अपने मन की शांति अथवा जीवन के किसी विशिष्ट निर्णय के संबंध में मार्गदर्शन चाहते हैं?'
        );
      } else if (lang === 'gu') {
        answer = `શુભમ ભવતુ પ્રિય સાધક. મહર્ષિ પરાશર અને મહર્ષિ ભૃગુના જ્યોતિષીય સૂત્રો અનુસાર, ગ્રહો આપણી દૈવી ચેતના અને કર્મોનો સંકેત આપે છે. ${
          isCareer
            ? 'કારકિર્દીના ૧૦મા ભાવ મુજબ, કાર્યક્ષેત્રમાં અત્યારે ધીરજ, નિષ્ઠા અને વડીલો સાથે મધુર સંવાદ અત્યંત ફળદાયી રહેશે. ઉતાવળે નિર્ણય લેવાથી બચવું.'
            : isMarriage
            ? '૭મા ભાવ અને શુક્રની સ્થિતિ દર્શાવે છે કે સંબંધોમાં પરસ્પર આદર, સ્નેહ અને સાંભળવાની વૃત્તિ જ સાચો પ્રેમ ટકાવી રાખે છે.'
            : 'વર્તમાન ગ્રહગોચર અનુસાર મનને શાંત રાખીને પોતાના દૈનિક કર્તવ્યોનું પાલન કરો.'
        }`;
        actions.push('સવારે સૂર્ય નારાયણને જળ અર્પણ કરી શાંત ચિત્તે પ્રાર્થના કરો', 'અબોલ પશુ-પક્ષીઓને અન્ન-જળ આપવાની સેવા કરો');
        warnings.push('રાહુ કાળ દરમિયાન ઉતાવળા નિર્ણયો લેવાથી બચવું');
        followUpQuestions.push(
          isCareer
            ? 'શું કાર્યસ્થળે ઉપરી અધિકારીઓ સાથે સંવાદમાં કોઈ અડચણ જણાય છે, કે આપ નવી દિશા વિચારી રહ્યા છો?'
            : isMarriage
            ? 'શું સંબંધોમાં વાર્તાલાપના અભાવે કોઈ ગેરસમજ કે તણાવ સર્જાઈ રહ્યો છે?'
            : 'શું આપ આપના માનસિક સંતુલન કે જીવનના કોઈ ખાસ નિર્ણય વિશે વધુ ચર્ચા કરવા ઈચ્છો છો?'
        );
      } else {
        answer = `Ayushman Bhava, dear seeker. Drawing upon the venerable wisdom of Maharishi Parashara and Sage Bhrigu, planetary positions are cosmic mirrors of our karmic tendencies, never a rigid decree. ${
          isCareer
            ? 'Looking at your 10th house of vocation (Karma Bhava), classical Jyotish urges steady persistence, ethical clarity, and composure with superiors. Impulsive career pivots often lead to unnecessary friction; patience is your true strength now.'
            : isMarriage
            ? 'Regarding relational harmony (7th house and Venus), authentic union thrives when nurtured with deep listening and mutual reverence, rather than rigid expectations.'
            : 'Under the current planetary transits, center your awareness on righteous duty (Dharma) and mental poise.'
        }`;
        actions.push('Begin your day with 10-15 minutes of quiet meditation during morning Brahma Muhurta', 'Perform a quiet act of selfless charity (Anna Dana or helping someone in need)');
        warnings.push('Refrain from making emotionally charged or hasty decisions during Rahu Kaal');
        followUpQuestions.push(
          isCareer
            ? 'Are you currently feeling undervalued in your role or considering a major transition in your profession?'
            : isMarriage
            ? 'Have subtle communication gaps or unspoken expectations been creating tension in your relationship?'
            : 'Would you like to explore how your present planetary transits align with your inner state?'
        );
      }
    }

    const mockResult = {
      answer,
      confidence,
      language: lang,
      actions,
      warnings,
      followUpQuestions,
      uncertaintyFlags,
      evidenceAvailable: hasEvidence,
      grounding: {
        sources: hasEvidence ? ['Brihat Parashara Hora Shastra', 'Phaladeepika'] : [],
        calculationTimestamp: new Date().toISOString(),
      },
    };

    const latencyMs = Date.now() - startTime;
    return {
      rawText: JSON.stringify(mockResult),
      parsedJson: mockResult,
      modelUsed: 'mock-baba-v3',
      promptTokens: 180,
      completionTokens: 140,
      provider: this.name,
      latencyMs,
    };
  }
}
