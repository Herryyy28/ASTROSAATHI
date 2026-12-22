/// Traditional Vedic Choghadiya calculator (8 Day + 8 Night Muhurat slots).
/// Uses actual weekday lord sequence and sunrise/sunset boundaries to compute
/// the active slot, quality badge, next auspicious window, and live countdown.
enum ChoghadiyaQuality { best, good, neutral, avoid }

class ChoghadiyaSlot {
  const ChoghadiyaSlot({
    required this.name,
    required this.meaning,
    required this.quality,
    required this.start,
    required this.end,
    required this.isDay,
  });

  final String name;
  final String meaning;
  final ChoghadiyaQuality quality;
  final DateTime start;
  final DateTime end;
  final bool isDay;

  Duration get duration => end.difference(start);

  bool isActiveAt(DateTime now) => !now.isBefore(start) && now.isBefore(end);

  double progressAt(DateTime now) {
    final total = duration.inSeconds;
    if (total <= 0) return 0;
    final elapsed = now.difference(start).inSeconds.clamp(0, total);
    return elapsed / total;
  }

  String get qualityLabel => switch (quality) {
    ChoghadiyaQuality.best => 'Best',
    ChoghadiyaQuality.good => 'Good',
    ChoghadiyaQuality.neutral => 'Neutral',
    ChoghadiyaQuality.avoid => 'Avoid',
  };
}

class ChoghadiyaStatus {
  const ChoghadiyaStatus({
    required this.current,
    required this.next,
    required this.nextAuspicious,
    required this.remaining,
    required this.progress,
    required this.allSlots,
  });

  final ChoghadiyaSlot current;
  final ChoghadiyaSlot next;
  final ChoghadiyaSlot? nextAuspicious;
  final Duration remaining;
  final double progress;
  final List<ChoghadiyaSlot> allSlots;
}

class ChoghadiyaCalculator {
  const ChoghadiyaCalculator._();

  // Traditional 7-Choghadiya cycle
  static const _cycle = [
    ('Udveg', 'Anxiety / avoid new starts', ChoghadiyaQuality.avoid),
    ('Char', 'Movement & travel', ChoghadiyaQuality.neutral),
    ('Labh', 'Gain, business & learning', ChoghadiyaQuality.good),
    ('Amrit', 'Nectar — best for all work', ChoghadiyaQuality.best),
    ('Kaal', 'Delay major decisions', ChoghadiyaQuality.avoid),
    ('Shubh', 'Auspicious & ceremonies', ChoghadiyaQuality.good),
    ('Rog', 'Rest & routine work only', ChoghadiyaQuality.avoid),
  ];

  // Starting index in _cycle for daytime (Dart weekday: 1=Mon .. 7=Sun)
  static const _dayStartByWeekday = {
    7: 0, // Sun -> Udveg
    1: 3, // Mon -> Amrit
    2: 6, // Tue -> Rog
    3: 2, // Wed -> Labh
    4: 5, // Thu -> Shubh
    5: 1, // Fri -> Char
    6: 4, // Sat -> Kaal
  };

  // Starting index in _cycle for nighttime (Dart weekday: 1=Mon .. 7=Sun)
  static const _nightStartByWeekday = {
    7: 5, // Sun -> Shubh
    1: 1, // Mon -> Char
    2: 4, // Tue -> Kaal
    3: 0, // Wed -> Udveg
    4: 3, // Thu -> Amrit
    5: 6, // Fri -> Rog
    6: 2, // Sat -> Labh
  };

  /// Computes today's 16 Choghadiya slots and live status at [now].
  /// Defaults to standard ~06:30 sunrise / ~18:30 sunset when exact values
  /// are unavailable, or parses strings like `"06:18 AM"` / `"06:54 PM"`.
  static ChoghadiyaStatus computeAt(
    DateTime now, {
    String? sunriseText,
    String? sunsetText,
  }) {
    final dayStart = DateTime(now.year, now.month, now.day);
    final sunriseToday =
        _parseTimeOnDay(dayStart, sunriseText) ??
        DateTime(now.year, now.month, now.day, 6, 30);
    final sunsetToday =
        _parseTimeOnDay(dayStart, sunsetText) ??
        DateTime(now.year, now.month, now.day, 18, 30);

    // If before today's sunrise, we're still inside yesterday's nighttime cycle.
    final baseDay = now.isBefore(sunriseToday)
        ? dayStart.subtract(const Duration(days: 1))
        : dayStart;
    final sunrise = DateTime(
      baseDay.year,
      baseDay.month,
      baseDay.day,
      sunriseToday.hour,
      sunriseToday.minute,
    );
    final sunset = DateTime(
      baseDay.year,
      baseDay.month,
      baseDay.day,
      sunsetToday.hour,
      sunsetToday.minute,
    );
    final nextSunrise = sunrise.add(const Duration(days: 1));

    final daySlots = _buildEightSlots(
      start: sunrise,
      end: sunset,
      startIdx: _dayStartByWeekday[baseDay.weekday] ?? 0,
      isDay: true,
    );
    final nightSlots = _buildEightSlots(
      start: sunset,
      end: nextSunrise,
      startIdx: _nightStartByWeekday[baseDay.weekday] ?? 0,
      isDay: false,
    );
    final allSlots = [...daySlots, ...nightSlots];

    var currentIdx = allSlots.indexWhere((s) => s.isActiveAt(now));
    if (currentIdx < 0) currentIdx = 0;

    final current = allSlots[currentIdx];
    final next = currentIdx + 1 < allSlots.length
        ? allSlots[currentIdx + 1]
        : _buildEightSlots(
            start: nextSunrise,
            end: nextSunrise.add(const Duration(hours: 12)),
            startIdx: _dayStartByWeekday[nextSunrise.weekday] ?? 0,
            isDay: true,
          ).first;

    ChoghadiyaSlot? nextAuspicious;
    for (var i = currentIdx + 1; i < allSlots.length; i++) {
      final q = allSlots[i].quality;
      if (q == ChoghadiyaQuality.best || q == ChoghadiyaQuality.good) {
        nextAuspicious = allSlots[i];
        break;
      }
    }

    final remaining = current.end.difference(now);
    return ChoghadiyaStatus(
      current: current,
      next: next,
      nextAuspicious: nextAuspicious,
      remaining: remaining.isNegative ? Duration.zero : remaining,
      progress: current.progressAt(now),
      allSlots: allSlots,
    );
  }

  static List<ChoghadiyaSlot> _buildEightSlots({
    required DateTime start,
    required DateTime end,
    required int startIdx,
    required bool isDay,
  }) {
    final totalMs = end.difference(start).inMilliseconds;
    final stepMs = totalMs / 8;
    return List.generate(8, (i) {
      final idx = (startIdx + i) % _cycle.length;
      final item = _cycle[idx];
      final s = start.add(Duration(milliseconds: (stepMs * i).round()));
      final e = i == 7
          ? end
          : start.add(Duration(milliseconds: (stepMs * (i + 1)).round()));
      return ChoghadiyaSlot(
        name: item.$1,
        meaning: item.$2,
        quality: item.$3,
        start: s,
        end: e,
        isDay: isDay,
      );
    });
  }

  static DateTime? _parseTimeOnDay(DateTime day, String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    final m = RegExp(
      r'(\d{1,2}):(\d{2})\s*(AM|PM)?',
      caseSensitive: false,
    ).firstMatch(raw.trim());
    if (m == null) return null;
    var h = int.tryParse(m.group(1)!) ?? 6;
    final min = int.tryParse(m.group(2)!) ?? 0;
    final mer = m.group(3)?.toUpperCase();
    if (mer == 'PM' && h < 12) h += 12;
    if (mer == 'AM' && h == 12) h = 0;
    return DateTime(day.year, day.month, day.day, h, min);
  }

  static String formatCountdown(Duration d) {
    final total = d.inSeconds < 0 ? 0 : d.inSeconds;
    final h = total ~/ 3600;
    final m = (total % 3600) ~/ 60;
    final s = total % 60;
    if (h > 0) {
      return '${h.toString().padLeft(2, '0')}:${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
    }
    return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
  }

  static String formatClock(DateTime dt) {
    final h12 = dt.hour % 12 == 0 ? 12 : dt.hour % 12;
    final mer = dt.hour >= 12 ? 'PM' : 'AM';
    return '$h12:${dt.minute.toString().padLeft(2, '0')} $mer';
  }
}
