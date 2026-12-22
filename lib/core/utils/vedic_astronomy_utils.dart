import '../astro/vedic_engine.dart';
import '../models/birth_details.dart';
import '../models/matchmaking_models.dart';

/// Authentic mathematical Vedic astronomical calculations for Panchang and Muhurat
class VedicAstronomyUtils {
  static const List<String> varasEnglish = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];

  static const List<String> varasVedic = [
    'Ravivara (Sun)',
    'Somavara (Moon)',
    'Mangalavara (Mars)',
    'Budhavara (Mercury)',
    'Guruvara (Jupiter)',
    'Shukravara (Venus)',
    'Shanivara (Saturn)',
  ];

  static const List<String> tithiNames = [
    'Pratipada',
    'Dwitiya',
    'Tritiya',
    'Chaturthi',
    'Panchami',
    'Shashthi',
    'Saptami',
    'Ashtami',
    'Navami',
    'Dashami',
    'Ekadashi',
    'Dwadashi',
    'Trayodashi',
    'Chaturdashi',
    'Purnima / Amavasya',
  ];

  static const List<String> nakshatraNames = [
    'Ashwini',
    'Bharani',
    'Krittika',
    'Rohini',
    'Mrigashira',
    'Ardra',
    'Punarvasu',
    'Pushya',
    'Ashlesha',
    'Magha',
    'Purva Phalguni',
    'Uttara Phalguni',
    'Hasta',
    'Chitra',
    'Swati',
    'Vishakha',
    'Anuradha',
    'Jyeshtha',
    'Mula',
    'Purva Ashadha',
    'Uttara Ashadha',
    'Shravana',
    'Dhanishta',
    'Shatabhisha',
    'Purva Bhadrapada',
    'Uttara Bhadrapada',
    'Revati',
  ];

  static const List<String> nakshatraLords = [
    'Ketu',
    'Venus',
    'Sun',
    'Moon',
    'Mars',
    'Rahu',
    'Jupiter',
    'Saturn',
    'Mercury',
    'Ketu',
    'Venus',
    'Sun',
    'Moon',
    'Mars',
    'Rahu',
    'Jupiter',
    'Saturn',
    'Mercury',
    'Ketu',
    'Venus',
    'Sun',
    'Moon',
    'Mars',
    'Rahu',
    'Jupiter',
    'Saturn',
    'Mercury',
  ];

  static const List<String> yogaNames = [
    'Vishkambha',
    'Priti',
    'Ayushman',
    'Saubhagya',
    'Shobhana',
    'Atiganda',
    'Sukarma',
    'Dhriti',
    'Shoola',
    'Ganda',
    'Vriddhi',
    'Dhruva',
    'Vyaghata',
    'Harshana',
    'Vajra',
    'Siddhi',
    'Vyatipata',
    'Variyan',
    'Parigha',
    'Shiva',
    'Siddha',
    'Sadhya',
    'Shubha',
    'Shukla',
    'Brahma',
    'Indra',
    'Vaidhriti',
  ];

  static const List<String> karanaNames = [
    'Bava',
    'Balava',
    'Kaulava',
    'Taitila',
    'Gara',
    'Vanija',
    'Vishti (Bhadra)',
    'Shakuni',
    'Chatushpada',
    'Naga',
    'Kintughna',
  ];

  /// Panchang for a local calendar date, taken at local sunrise.
  static Map<String, dynamic> calculatePanchang({
    required DateTime date,
    double latitude = 28.6139,
    double longitude = 77.2090,
    double timezoneHours = 5.5,
  }) {
    final offset = Duration(minutes: (timezoneHours * 60).round());
    final midnight =
        DateTime.utc(date.year, date.month, date.day).subtract(offset);
    // Polar day or night has no sunrise; fall back to 06:00 and 18:00.
    final sunrise = riseSet(midnight, latitude, longitude) ??
        midnight.add(const Duration(hours: 6));
    final sunset = riseSet(sunrise, latitude, longitude, rise: false) ??
        sunrise.add(const Duration(hours: 12));
    final moonrise = riseSet(midnight, latitude, longitude, moon: true);
    final moonset =
        riseSet(midnight, latitude, longitude, moon: true, rise: false);

    final grahas = grahaLongitudes(sunrise);
    final sun = grahas['Sun']!;
    final moon = grahas['Moon']!;

    String clock(DateTime? utc) {
      if (utc == null) return '—';
      final t = utc.add(offset).add(const Duration(seconds: 30));
      final hour = t.hour % 12 == 0 ? 12 : t.hour % 12;
      return '${hour.toString().padLeft(2, '0')}:'
          '${t.minute.toString().padLeft(2, '0')} ${t.hour < 12 ? 'AM' : 'PM'}';
    }

    final weekdayIndex = date.weekday % 7; // Sunday = 0
    final dayLength = sunset.difference(sunrise);
    // The day is split into eight parts; each weekday has its own part.
    Map<String, String> part(List<int> byWeekday) {
      final start = sunrise.add(dayLength * (byWeekday[weekdayIndex] / 8));
      return {'start': clock(start), 'end': clock(start.add(dayLength * 0.125))};
    }

    final diff = norm360(moon - sun);
    final tithiNumber = diff ~/ 12 + 1;
    final isShukla = tithiNumber <= 15;
    final tithiBase = tithiNames[(tithiNumber - 1) % 15];
    final tithiName = isShukla
        ? 'Shukla ${tithiNumber == 15 ? 'Purnima' : tithiBase}'
        : 'Krishna ${tithiNumber == 30 ? 'Amavasya' : tithiBase}';

    final nakshatraIndex = (moon * 27 ~/ 360) % 27;
    final yogaIndex = (norm360(sun + moon) * 27 ~/ 360) % 27;

    final karana = diff ~/ 6;
    const movable = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Gara', 'Vanija', 'Vishti'];
    const fixed = ['Shakuni', 'Chatushpada', 'Naga'];
    final karanaName = karana == 0
        ? 'Kintughna'
        : karana >= 57
            ? fixed[karana - 57]
            : movable[(karana - 1) % 7];

    final noon = sunrise.add(dayLength * 0.5);
    final halfMuhurta = dayLength * (1 / 30);

    return {
      'tithi': tithiName,
      'tithiNumber': tithiNumber,
      'paksha': isShukla ? 'Shukla Paksha' : 'Krishna Paksha',
      'vara': varasVedic[weekdayIndex],
      'weekday': varasEnglish[weekdayIndex],
      'nakshatra':
          '${nakshatraNames[nakshatraIndex]} (${nakshatraLords[nakshatraIndex]} Ruled)',
      'nakshatraName': nakshatraNames[nakshatraIndex],
      'nakshatraNumber': nakshatraIndex + 1,
      'nakshatraLord': nakshatraLords[nakshatraIndex],
      'yoga': '${yogaNames[yogaIndex]} Yoga',
      'karana': karanaName,
      'sunrise': clock(sunrise),
      'sunset': clock(sunset),
      'moonrise': clock(moonrise),
      'moonset': clock(moonset),
      'rahuKaal': part(const [7, 1, 6, 4, 5, 3, 2]),
      'yamaganda': part(const [4, 3, 2, 1, 0, 6, 5]),
      'gulika': part(const [6, 5, 4, 3, 2, 1, 0]),
      'abhijit': {
        'start': clock(noon.subtract(halfMuhurta)),
        'end': clock(noon.add(halfMuhurta)),
      },
    };
  }

  static VedicChart _chartFor(BirthDetails d) => VedicChart.calculate(
        toUtc(d.dob, d.birthTime, parseTimezone(d.timezone)),
        d.latitude,
        d.longitude,
      );

  /// Calculate authentic Ashtakoota Milan compatibility and Manglik status between two profiles
  static CompatibilityResult calculateCompatibility({
    required MatchProfile first,
    required MatchProfile second,
  }) {
    final chart1 = _chartFor(first.birthDetails);
    final chart2 = _chartFor(second.birthDetails);
    final nakshatra1 = chart1.moon.nakshatraIndex;
    final rashi1 = chart1.moon.signIndex;
    final nakshatra2 = chart2.moon.nakshatraIndex;
    final rashi2 = chart2.moon.signIndex;

    // 1. Varna (Max 1)
    int getVarnaRank(int r) {
      if (r == 3 || r == 7 || r == 11) return 4;
      if (r == 0 || r == 4 || r == 8) return 3;
      if (r == 1 || r == 5 || r == 9) return 2;
      return 1;
    }
    final varna1 = getVarnaRank(rashi1);
    final varna2 = getVarnaRank(rashi2);
    final double varnaScore = (varna1 >= varna2) ? 1.0 : 0.0;

    // 2. Vashya (Max 2)
    int getVashyaGroup(int r) {
      if (r == 0 || r == 1) return 0;
      if (r == 2 || r == 5 || r == 6 || r == 10) return 1;
      if (r == 3 || r == 11) return 2;
      if (r == 4) return 3;
      if (r == 7) return 4;
      if (r == 8) return 1;
      return 0;
    }
    final vg1 = getVashyaGroup(rashi1);
    final vg2 = getVashyaGroup(rashi2);
    double vasyaScore;
    if (vg1 == vg2) {
      vasyaScore = 2.0;
    } else if ((vg1 == 1 && vg2 == 0) || (vg1 == 0 && vg2 == 1) || (vg1 == 1 && vg2 == 2) || (vg1 == 2 && vg2 == 1)) {
      vasyaScore = 1.0;
    } else {
      vasyaScore = 0.5;
    }

    // 3. Tara (Max 3)
    final diff1 = ((nakshatra2 - nakshatra1 + 27) % 27) + 1;
    final diff2 = ((nakshatra1 - nakshatra2 + 27) % 27) + 1;
    final t1 = diff1 % 9 == 0 ? 9 : diff1 % 9;
    final t2 = diff2 % 9 == 0 ? 9 : diff2 % 9;
    final isAuspicious1 = (t1 == 2 || t1 == 4 || t1 == 6 || t1 == 8 || t1 == 9);
    final isAuspicious2 = (t2 == 2 || t2 == 4 || t2 == 6 || t2 == 8 || t2 == 9);
    double taraScore = 0.0;
    if (isAuspicious1 && isAuspicious2) {
      taraScore = 3.0;
    } else if (isAuspicious1 || isAuspicious2) {
      taraScore = 1.5;
    } else {
      taraScore = 0.0;
    }

    // 4. Yoni (Max 4)
    const yoniAnimals = [
      0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1
    ];
    final y1 = yoniAnimals[nakshatra1];
    final y2 = yoniAnimals[nakshatra2];
    bool isEnemyYoni(int a, int b) {
      return (a == 0 && b == 8) || (a == 8 && b == 0) ||
             (a == 1 && b == 13) || (a == 13 && b == 1) ||
             (a == 2 && b == 11) || (a == 11 && b == 2) ||
             (a == 3 && b == 12) || (a == 12 && b == 3) ||
             (a == 4 && b == 10) || (a == 10 && b == 4) ||
             (a == 5 && b == 6) || (a == 6 && b == 5) ||
             (a == 7 && b == 9) || (a == 9 && b == 7);
    }
    double yoniScore;
    if (y1 == y2) {
      yoniScore = 4.0;
    } else if (isEnemyYoni(y1, y2)) {
      yoniScore = 0.0;
    } else {
      yoniScore = 2.0;
    }

    // 5. Graha Maitri (Max 5)
    const rashiLords = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4];
    final l1 = rashiLords[rashi1];
    final l2 = rashiLords[rashi2];
    double maitriScore;
    if (l1 == l2) {
      maitriScore = 5.0;
    } else {
      final isGroupA1 = (l1 == 0 || l1 == 1 || l1 == 2 || l1 == 4);
      final isGroupA2 = (l2 == 0 || l2 == 1 || l2 == 2 || l2 == 4);
      if (isGroupA1 == isGroupA2) {
        maitriScore = 4.0;
      } else {
        maitriScore = 1.0;
      }
    }

    // 6. Gana (Max 6)
    int getGana(int nak) {
      const devaList = [0, 4, 6, 7, 12, 14, 16, 21, 26];
      const rakshasaList = [2, 8, 9, 13, 15, 17, 18, 22, 23];
      if (devaList.contains(nak)) return 0;
      if (rakshasaList.contains(nak)) return 2;
      return 1;
    }
    final g1 = getGana(nakshatra1);
    final g2 = getGana(nakshatra2);
    double ganaScore;
    if (g1 == g2) {
      ganaScore = 6.0;
    } else if ((g1 == 0 && g2 == 1) || (g1 == 1 && g2 == 0)) {
      ganaScore = 5.0;
    } else if ((g1 == 0 && g2 == 2) || (g1 == 2 && g2 == 0)) {
      ganaScore = 1.0;
    } else {
      ganaScore = 0.0;
    }

    // 7. Bhakoot (Max 7)
    final houseDiff = ((rashi2 - rashi1 + 12) % 12) + 1;
    double bhakootScore;
    if (houseDiff == 2 || houseDiff == 12 || houseDiff == 6 || houseDiff == 8 || houseDiff == 9 || houseDiff == 5) {
      bhakootScore = 0.0;
    } else {
      bhakootScore = 7.0;
    }

    // 8. Nadi (Max 8)
    int getNadi(int nak) {
      const adiList = [0, 5, 6, 11, 12, 17, 18, 23, 24];
      const madhyaList = [1, 4, 7, 10, 13, 16, 19, 22, 25];
      if (adiList.contains(nak)) return 0;
      if (madhyaList.contains(nak)) return 1;
      return 2;
    }
    final n1 = getNadi(nakshatra1);
    final n2 = getNadi(nakshatra2);
    final double nadiScore = (n1 != n2) ? 8.0 : 0.0;

    final gunas = [
      GunaScore(
        kootaName: 'Varna',
        maxScore: 1.0,
        obtainedScore: varnaScore,
        description: 'Spiritual alignment & ego compatibility',
        status: varnaScore == 1.0 ? 'Excellent' : 'Average',
      ),
      GunaScore(
        kootaName: 'Vasya',
        maxScore: 2.0,
        obtainedScore: vasyaScore,
        description: 'Mutual magnetic attraction and dominance balance',
        status: vasyaScore >= 1.5 ? 'Excellent' : 'Good',
      ),
      GunaScore(
        kootaName: 'Tara',
        maxScore: 3.0,
        obtainedScore: taraScore,
        description: 'Destiny, health, and mutual longevity',
        status: taraScore == 3.0 ? 'Excellent' : (taraScore > 0 ? 'Good' : 'Inauspicious'),
      ),
      GunaScore(
        kootaName: 'Yoni',
        maxScore: 4.0,
        obtainedScore: yoniScore,
        description: 'Biological, sexual, and temperamental harmony',
        status: yoniScore >= 3.0 ? 'Excellent' : (yoniScore > 0 ? 'Good' : 'Dosha'),
      ),
      GunaScore(
        kootaName: 'Graha Maitri',
        maxScore: 5.0,
        obtainedScore: maitriScore,
        description: 'Psychological friendship between Moon sign lords',
        status: maitriScore >= 4.0 ? 'Excellent' : 'Challenging',
      ),
      GunaScore(
        kootaName: 'Gana',
        maxScore: 6.0,
        obtainedScore: ganaScore,
        description: 'Temperament and behavioral compatibility',
        status: ganaScore >= 5.0 ? 'Excellent' : (ganaScore > 0 ? 'Challenging' : 'Gana Dosha'),
      ),
      GunaScore(
        kootaName: 'Bhakoot',
        maxScore: 7.0,
        obtainedScore: bhakootScore,
        description: 'Emotional bonding, welfare of family, and prosperity',
        status: bhakootScore == 7.0 ? 'Excellent' : 'Bhakoot Dosha',
      ),
      GunaScore(
        kootaName: 'Nadi',
        maxScore: 8.0,
        obtainedScore: nadiScore,
        description: 'Genetic compatibility, progeny, and physiological health',
        status: nadiScore == 8.0 ? 'Excellent' : 'Nadi Dosha',
      ),
    ];

    double total = 0;
    for (final g in gunas) {
      total += g.obtainedScore;
    }

    const manglikHouses = [1, 2, 4, 7, 8, 12];
    final isManglik1 = manglikHouses.contains(chart1.graha('Mars').house);
    final isManglik2 = manglikHouses.contains(chart2.graha('Mars').house);

    String manglikStatus;
    if (isManglik1 && isManglik2) {
      manglikStatus = 'Both Manglik (Dosha Neutralized)';
    } else if (!isManglik1 && !isManglik2) {
      manglikStatus = 'Both Non-Manglik (Anukool)';
    } else {
      manglikStatus = 'One Partner Manglik (Remedies Advised)';
    }

    String recommendation;
    if (total >= 28.0) {
      recommendation = 'Highly Auspicious Match';
    } else if (total >= 21.0) {
      recommendation = 'Favorable & Harmonious Alliance';
    } else if (total >= 18.0) {
      recommendation = 'Average Match (Astrological Remedies Advised)';
    } else {
      recommendation = 'Inauspicious Alliance (Not Recommended)';
    }

    final p1Nak = nakshatraNames[nakshatra1];
    final p2Nak = nakshatraNames[nakshatra2];
    final summary = '${first.name} ($p1Nak) & ${second.name} ($p2Nak) achieve an authentic Ashtakoota Milan score of ${total.toStringAsFixed(1)} / 36.0 Gunas (${(total / 36.0 * 100).toStringAsFixed(0)}%). $manglikStatus.';

    return CompatibilityResult(
      firstProfile: first,
      secondProfile: second,
      totalScore: total,
      maxScore: 36.0,
      percentage: (total / 36.0) * 100,
      gunas: gunas,
      manglikStatus: manglikStatus,
      summary: summary,
      recommendation: recommendation,
    );
  }
}
