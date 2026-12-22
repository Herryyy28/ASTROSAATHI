import '../astro/vedic_engine.dart';
import '../engine/models/astrology_validation.dart';
class ZodiacInfo {
  final String englishName;
  final String hindiName;
  final String gujaratiName;
  final String symbol;
  final String element;
  final String rulingPlanet;
  final String rashiLetters;
  final String luckyColor;
  final String luckyNumber;
  final String deity;

  const ZodiacInfo({
    required this.englishName,
    required this.hindiName,
    this.gujaratiName = '',
    required this.symbol,
    required this.element,
    required this.rulingPlanet,
    this.rashiLetters = '',
    this.luckyColor = '',
    this.luckyNumber = '',
    this.deity = '',
  });

  String get displayName => '$symbol $englishName ($hindiName)';
  String get fullTitle => '$symbol $englishName • $hindiName • $gujaratiName';
}

class ZodiacSignUtils {
  /// Auto-capitalize the first letter of each word in a name string.
  static String capitalizeName(String input) {
    if (input.trim().isEmpty) return '';
    return input
        .split(' ')
        .map((word) {
          if (word.isEmpty) return '';
          return word[0].toUpperCase() + word.substring(1).toLowerCase();
        })
        .join(' ');
  }

  // Pre-defined static ZodiacInfo instances for memory efficiency and rich metadata
  static const aries = ZodiacInfo(
    englishName: 'Aries',
    hindiName: 'मेष',
    gujaratiName: 'મેષ',
    symbol: '♈',
    element: 'Fire',
    rulingPlanet: 'Mars (मंगल)',
    rashiLetters: 'A, L, E, I, O (अ, ल, ई)',
    luckyColor: 'Red, Coral',
    luckyNumber: '1, 9',
    deity: 'Lord Hanuman',
  );

  static const taurus = ZodiacInfo(
    englishName: 'Taurus',
    hindiName: 'वृषभ',
    gujaratiName: 'વૃષભ',
    symbol: '♉',
    element: 'Earth',
    rulingPlanet: 'Venus (शुक्र)',
    rashiLetters: 'B, V, U, W (ब, व, उ)',
    luckyColor: 'White, Pink',
    luckyNumber: '2, 7',
    deity: 'Goddess Lakshmi',
  );

  static const gemini = ZodiacInfo(
    englishName: 'Gemini',
    hindiName: 'मिथुन',
    gujaratiName: 'મિથુન',
    symbol: '♊',
    element: 'Air',
    rulingPlanet: 'Mercury (बुध)',
    rashiLetters: 'K, CHH, GH, C, Q (क, छ, घ)',
    luckyColor: 'Light Green, Yellow',
    luckyNumber: '3, 5',
    deity: 'Lord Ganesha',
  );

  static const cancer = ZodiacInfo(
    englishName: 'Cancer',
    hindiName: 'कर्क',
    gujaratiName: 'કર્ક',
    symbol: '♋',
    element: 'Water',
    rulingPlanet: 'Moon (चंद्र)',
    rashiLetters: 'H, D (ह, ड)',
    luckyColor: 'Silver, Pearl White',
    luckyNumber: '2, 4',
    deity: 'Lord Shiva',
  );

  static const leo = ZodiacInfo(
    englishName: 'Leo',
    hindiName: 'सिंह',
    gujaratiName: 'સિંહ',
    symbol: '♌',
    element: 'Fire',
    rulingPlanet: 'Sun (सूर्य)',
    rashiLetters: 'M, TT (म, ट)',
    luckyColor: 'Gold, Orange, Ruby',
    luckyNumber: '1, 5',
    deity: 'Lord Surya',
  );

  static const virgo = ZodiacInfo(
    englishName: 'Virgo',
    hindiName: 'कन्या',
    gujaratiName: 'કન્યા',
    symbol: '♍',
    element: 'Earth',
    rulingPlanet: 'Mercury (बुध)',
    rashiLetters: 'P, TTH, SH (प, ठ, ण)',
    luckyColor: 'Dark Green, Emerald',
    luckyNumber: '3, 8',
    deity: 'Goddess Saraswati',
  );

  static const libra = ZodiacInfo(
    englishName: 'Libra',
    hindiName: 'तुला',
    gujaratiName: 'તુલા',
    symbol: '♎',
    element: 'Air',
    rulingPlanet: 'Venus (शुक्र)',
    rashiLetters: 'R, T (र, त, त्र)',
    luckyColor: 'White, Light Blue',
    luckyNumber: '6, 7',
    deity: 'Goddess Lakshmi',
  );

  static const scorpio = ZodiacInfo(
    englishName: 'Scorpio',
    hindiName: 'वृश्चिक',
    gujaratiName: 'વૃશ્ચિક',
    symbol: '♏',
    element: 'Water',
    rulingPlanet: 'Mars (मंगल)',
    rashiLetters: 'N, Y (न, य)',
    luckyColor: 'Maroon, Dark Red',
    luckyNumber: '4, 9',
    deity: 'Lord Kartikeya',
  );

  static const sagittarius = ZodiacInfo(
    englishName: 'Sagittarius',
    hindiName: 'धनु',
    gujaratiName: 'ધનુ',
    symbol: '🏹',
    element: 'Fire',
    rulingPlanet: 'Jupiter (बृहस्पति / गुरु)',
    rashiLetters: 'BH, DH, PH, F (भ, ध, फ, ढ़)',
    luckyColor: 'Bright Yellow, Saffron',
    luckyNumber: '3, 12',
    deity: 'Lord Vishnu',
  );

  static const capricorn = ZodiacInfo(
    englishName: 'Capricorn',
    hindiName: 'मकर',
    gujaratiName: 'મકર',
    symbol: '♑',
    element: 'Earth',
    rulingPlanet: 'Saturn (शनि)',
    rashiLetters: 'KH, J, GN (ख, ज, ज्ञ)',
    luckyColor: 'Navy Blue, Charcoal',
    luckyNumber: '8, 10',
    deity: 'Lord Shani',
  );

  static const aquarius = ZodiacInfo(
    englishName: 'Aquarius',
    hindiName: 'कुंभ',
    gujaratiName: 'કુંભ',
    symbol: '♒',
    element: 'Air',
    rulingPlanet: 'Saturn (शनि)',
    rashiLetters: 'G, S, SH, SHR (ग, स, श, ष)',
    luckyColor: 'Electric Blue, Cyan',
    luckyNumber: '8, 11',
    deity: 'Lord Hanuman',
  );

  static const pisces = ZodiacInfo(
    englishName: 'Pisces',
    hindiName: 'मीन',
    gujaratiName: 'મીન',
    symbol: '🐟',
    element: 'Water',
    rulingPlanet: 'Jupiter (बृहस्पति / गुरु)',
    rashiLetters: 'D, CH, JH, TH, Z (द, च, झ, थ)',
    luckyColor: 'Sea Green, Golden Yellow',
    luckyNumber: '3, 7',
    deity: 'Lord Vishnu / Shiva',
  );

  /// Authentic Vedic Naam Rashi:
  /// Maps a person's name phonetics (Latin transliterated, Devanagari Hindi, or Gujarati)
  /// directly to their Vedic Moon Sign (नाम राशि).
  static ZodiacInfo? getZodiacFromName(String name) {
    final trimmed = name.trim();
    if (trimmed.isEmpty) return null;

    final firstChar = trimmed[0];

    // 1. Direct Indic Script (Hindi / Gujarati) check
    if (RegExp(r'^[अआइईएऐओऔअंલઇઈ]').hasMatch(firstChar) ||
        firstChar == 'અ' ||
        firstChar == 'આ' ||
        firstChar == 'ઇ' ||
        firstChar == 'ઈ' ||
        firstChar == 'એ' ||
        firstChar == 'ઐ' ||
        firstChar == 'ઓ' ||
        firstChar == 'ઔ' ||
        firstChar == 'લ' ||
        firstChar == 'अ' ||
        firstChar == 'आ' ||
        firstChar == 'इ' ||
        firstChar == 'ई' ||
        firstChar == 'ए' ||
        firstChar == 'ऐ' ||
        firstChar == 'ओ' ||
        firstChar == 'औ' ||
        firstChar == 'ल') {
      return aries;
    }
    if (firstChar == 'બ' ||
        firstChar == 'વ' ||
        firstChar == 'ઉ' ||
        firstChar == 'ઊ' ||
        firstChar == 'ब' ||
        firstChar == 'व' ||
        firstChar == 'उ' ||
        firstChar == 'ऊ') {
      return taurus;
    }
    if (firstChar == 'ક' ||
        firstChar == 'છ' ||
        firstChar == 'ઘ' ||
        firstChar == 'क' ||
        firstChar == 'छ' ||
        firstChar == 'घ') {
      return gemini;
    }
    if (firstChar == 'હ' ||
        firstChar == 'ડ' ||
        firstChar == 'ह' ||
        firstChar == 'ड') {
      return cancer;
    }
    if (firstChar == 'મ' ||
        firstChar == 'ટ' ||
        firstChar == 'म' ||
        firstChar == 'ट') {
      return leo;
    }
    if (firstChar == 'પ' ||
        firstChar == 'ઠ' ||
        firstChar == 'ણ' ||
        firstChar == 'प' ||
        firstChar == 'ठ' ||
        firstChar == 'ण') {
      return virgo;
    }
    if (firstChar == 'ર' ||
        firstChar == 'ત' ||
        firstChar == 'ત્ર' ||
        firstChar == 'र' ||
        firstChar == 'त' ||
        firstChar == 'त्र') {
      return libra;
    }
    if (firstChar == 'ન' ||
        firstChar == 'ય' ||
        firstChar == 'न' ||
        firstChar == 'य') {
      return scorpio;
    }
    if (firstChar == 'ભ' ||
        firstChar == 'ધ' ||
        firstChar == 'ફ' ||
        firstChar == 'ઢ' ||
        firstChar == 'भ' ||
        firstChar == 'ध' ||
        firstChar == 'फ' ||
        firstChar == 'ढ' ||
        firstChar == 'ढ़') {
      return sagittarius;
    }
    if (firstChar == 'ખ' ||
        firstChar == 'જ' ||
        firstChar == 'જ્ઞ' ||
        firstChar == 'ख' ||
        firstChar == 'ज' ||
        firstChar == 'ज्ञ') {
      return capricorn;
    }
    if (firstChar == 'ગ' ||
        firstChar == 'સ' ||
        firstChar == 'શ' ||
        firstChar == 'ષ' ||
        firstChar == 'ग' ||
        firstChar == 'स' ||
        firstChar == 'श' ||
        firstChar == 'ष') {
      return aquarius;
    }
    if (firstChar == 'દ' ||
        firstChar == 'ચ' ||
        firstChar == 'ઝ' ||
        firstChar == 'થ' ||
        firstChar == 'द' ||
        firstChar == 'च' ||
        firstChar == 'झ' ||
        firstChar == 'थ') {
      return pisces;
    }

    // 2. English Latin Phonetic transliteration check
    final upper = trimmed.toUpperCase();
    final firstOne = upper[0];
    final firstTwo = upper.length >= 2 ? upper.substring(0, 2) : firstOne;
    final firstThree = upper.length >= 3 ? upper.substring(0, 3) : firstTwo;

    // Check 3-letter phonetic combinations
    if (firstThree == 'CHH' || firstThree == 'GHA') {
      return gemini;
    }
    if (firstThree == 'SHR') {
      return aquarius;
    }
    if (firstThree == 'TTH') {
      return virgo;
    }

    // Check 2-letter phonetic combinations
    if (['BH', 'DH', 'PH'].contains(firstTwo)) {
      return sagittarius;
    }
    if (firstTwo == 'KH') {
      return capricorn;
    }
    if (firstTwo == 'GH') {
      return gemini;
    }
    if (firstTwo == 'GN' || firstTwo == 'GY') {
      return capricorn;
    }
    if (firstTwo == 'SH') {
      return aquarius;
    }
    if (['CH', 'JH', 'TH'].contains(firstTwo)) {
      return pisces;
    }

    // Check single-letter Vedic Swar mapping
    switch (firstOne) {
      case 'A':
      case 'L':
      case 'E':
      case 'I':
      case 'O':
        return aries;

      case 'B':
      case 'V':
      case 'U':
      case 'W':
        return taurus;

      case 'K':
      case 'C':
      case 'Q':
        return gemini;

      case 'H':
        return cancer;

      case 'M':
        return leo;

      case 'P':
        return virgo;

      case 'R':
      case 'T':
        return libra;

      case 'N':
      case 'Y':
        return scorpio;

      case 'F':
        return sagittarius;

      case 'J':
      case 'X':
        return capricorn;

      case 'G':
      case 'S':
        return aquarius;

      case 'D':
      case 'Z':
        return pisces;

      default:
        return aries;
    }
  }

  /// Lagna, Moon sign, nakshatra and planets from the birth date, time and
  /// place. The name does not affect the result.
  static AstroKundliProfile calculateAstroProfile({
    required String name,
    required String dob,
    required String birthTime,
    double latitude = 28.6139,
    double longitude = 77.2090,
    String timezone = '5.5',
  }) {
    final date = AstrologyValidator.parseDate(dob);
    final isoDate = '${date.year}-${date.month}-${date.day}';
    final chart = VedicChart.calculate(
      toUtc(isoDate, birthTime, parseTimezone(timezone)),
      latitude,
      longitude,
    );

    final rashis = [
      {'en': 'Aries', 'hi': 'मेष', 'gu': 'મેષ', 'ruler': 'Mars'},
      {'en': 'Taurus', 'hi': 'वृषभ', 'gu': 'વૃષભ', 'ruler': 'Venus'},
      {'en': 'Gemini', 'hi': 'मिथुन', 'gu': 'મિથુન', 'ruler': 'Mercury'},
      {'en': 'Cancer', 'hi': 'कर्क', 'gu': 'કર્ક', 'ruler': 'Moon'},
      {'en': 'Leo', 'hi': 'सिंह', 'gu': 'સિંહ', 'ruler': 'Sun'},
      {'en': 'Virgo', 'hi': 'कन्या', 'gu': 'કન્યા', 'ruler': 'Mercury'},
      {'en': 'Libra', 'hi': 'तुला', 'gu': 'તુલા', 'ruler': 'Venus'},
      {'en': 'Scorpio', 'hi': 'वृश्चिक', 'gu': 'વૃશ્ચિક', 'ruler': 'Mars'},
      {'en': 'Sagittarius', 'hi': 'धनु', 'gu': 'ધનુ', 'ruler': 'Jupiter'},
      {'en': 'Capricorn', 'hi': 'मकर', 'gu': 'મકર', 'ruler': 'Saturn'},
      {'en': 'Aquarius', 'hi': 'कुंभ', 'gu': 'કુંભ', 'ruler': 'Saturn'},
      {'en': 'Pisces', 'hi': 'मीन', 'gu': 'મીન', 'ruler': 'Jupiter'},
    ];

    final lagnaData = rashis[chart.ascendantSignIndex];
    final moon = chart.moon;
    final rashiData = rashis[moon.signIndex];

    return AstroKundliProfile(
      lagnaEn: lagnaData['en']!,
      lagnaHi: lagnaData['hi']!,
      lagnaGu: lagnaData['gu']!,
      lagnaDisplay: '${lagnaData['en']} (${lagnaData['hi']})',
      rashiEn: rashiData['en']!,
      rashiHi: rashiData['hi']!,
      rashiGu: rashiData['gu']!,
      rashiDisplay: '${rashiData['en']} (${rashiData['hi']})',
      nakshatra: moon.nakshatra,
      pada: moon.pada,
      rulingPlanet: rashiData['ruler']!,
      moonLongitude: moon.longitude,
      planets: [
        for (final g in chart.grahas)
          {
            'name': g.name,
            'code': g.name.substring(0, 2),
            'house': g.house,
            'rashi': g.sign,
            'sign': g.sign,
            'degree': g.degree,
            'longitude': g.longitude,
            'nakshatra': g.nakshatra,
            'pada': g.pada,
            'retrograde': g.isRetrograde,
          },
      ],
    );
  }
}

class AstroKundliProfile {
  final String lagnaEn;
  final String lagnaHi;
  final String lagnaGu;
  final String lagnaDisplay;
  final String rashiEn;
  final String rashiHi;
  final String rashiGu;
  final String rashiDisplay;
  final String nakshatra;
  final int pada;
  final String rulingPlanet;
  final double moonLongitude;
  final List<Map<String, dynamic>> planets;

  const AstroKundliProfile({
    required this.lagnaEn,
    required this.lagnaHi,
    required this.lagnaGu,
    required this.lagnaDisplay,
    required this.rashiEn,
    required this.rashiHi,
    required this.rashiGu,
    required this.rashiDisplay,
    required this.nakshatra,
    required this.pada,
    required this.rulingPlanet,
    required this.moonLongitude,
    required this.planets,
  });
}
