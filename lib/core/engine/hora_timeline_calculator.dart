/// Real Vedic 24-hour Planetary Hora + Rahu / Yamaganda / Gulika / Abhijit windows.
class HoraSlot {
  const HoraSlot({
    required this.hourIndex,
    required this.planet,
    required this.nature,
    required this.start,
    required this.end,
  });

  final int hourIndex;
  final String planet;
  final String nature; // good | neutral | caution
  final DateTime start;
  final DateTime end;
}

class InauspiciousWindow {
  const InauspiciousWindow({
    required this.label,
    required this.start,
    required this.end,
  });

  final String label;
  final DateTime start;
  final DateTime end;
}

class DailyTimelineData {
  const DailyTimelineData({
    required this.horas,
    required this.currentHora,
    required this.rahuKaal,
    required this.yamaganda,
    required this.gulikaKaal,
    required this.abhijit,
  });

  final List<HoraSlot> horas;
  final HoraSlot currentHora;
  final InauspiciousWindow rahuKaal;
  final InauspiciousWindow yamaganda;
  final InauspiciousWindow gulikaKaal;
  final InauspiciousWindow abhijit;
}

class HoraTimelineCalculator {
  HoraTimelineCalculator._();

  // Chaldean descending order: Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon
  static const _chaldean = [
    'Saturn',
    'Jupiter',
    'Mars',
    'Sun',
    'Venus',
    'Mercury',
    'Moon',
  ];

  static const _planetNature = {
    'Jupiter': 'good',
    'Venus': 'good',
    'Mercury': 'good',
    'Moon': 'good',
    'Sun': 'neutral',
    'Mars': 'caution',
    'Saturn': 'caution',
  };

  // Weekday ruler index in _chaldean (DateTime.monday = 1 ... sunday = 7)
  static const _dayLordIdx = {
    DateTime.monday: 6, // Moon
    DateTime.tuesday: 2, // Mars
    DateTime.wednesday: 5, // Mercury
    DateTime.thursday: 1, // Jupiter
    DateTime.friday: 4, // Venus
    DateTime.saturday: 0, // Saturn
    DateTime.sunday: 3, // Sun
  };

  // 1-based eighth of daytime (6 AM -> 6 PM, 90 min each)
  static const _rahuPart = {
    DateTime.monday: 2,
    DateTime.tuesday: 7,
    DateTime.wednesday: 5,
    DateTime.thursday: 6,
    DateTime.friday: 4,
    DateTime.saturday: 3,
    DateTime.sunday: 8,
  };
  static const _yamaPart = {
    DateTime.monday: 4,
    DateTime.tuesday: 3,
    DateTime.wednesday: 2,
    DateTime.thursday: 1,
    DateTime.friday: 7,
    DateTime.saturday: 6,
    DateTime.sunday: 5,
  };
  static const _gulikaPart = {
    DateTime.monday: 6,
    DateTime.tuesday: 5,
    DateTime.wednesday: 4,
    DateTime.thursday: 3,
    DateTime.friday: 2,
    DateTime.saturday: 1,
    DateTime.sunday: 7,
  };

  static DailyTimelineData computeAt(DateTime now) {
    final baseDay = DateTime(now.year, now.month, now.day);
    final sunrise = baseDay.add(const Duration(hours: 6));
    final startIdx = _dayLordIdx[now.weekday] ?? 3;

    final horas = List.generate(24, (i) {
      final planet = _chaldean[(startIdx + i) % 7];
      final s = sunrise.add(Duration(hours: i));
      final e = s.add(const Duration(hours: 1));
      return HoraSlot(
        hourIndex: i,
        planet: planet,
        nature: _planetNature[planet] ?? 'neutral',
        start: s,
        end: e,
      );
    });

    final hourSinceSunrise = (now.hour - 6 + 24) % 24;
    final currentHora = horas[hourSinceSunrise.clamp(0, 23)];

    InauspiciousWindow part(String label, Map<int, int> table) {
      final p = (table[now.weekday] ?? 2) - 1;
      final s = sunrise.add(Duration(minutes: p * 90));
      return InauspiciousWindow(
        label: label,
        start: s,
        end: s.add(const Duration(minutes: 90)),
      );
    }

    final abhijit = InauspiciousWindow(
      label: 'Abhijit Muhurat',
      start: baseDay.add(const Duration(hours: 11, minutes: 45)),
      end: baseDay.add(const Duration(hours: 12, minutes: 35)),
    );

    return DailyTimelineData(
      horas: horas,
      currentHora: currentHora,
      rahuKaal: part('Rahu Kaal', _rahuPart),
      yamaganda: part('Yamaganda', _yamaPart),
      gulikaKaal: part('Gulika Kaal', _gulikaPart),
      abhijit: abhijit,
    );
  }
}
