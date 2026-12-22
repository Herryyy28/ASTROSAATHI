import 'package:astrosaathi/core/engine/choghadiya_calculator.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('ChoghadiyaCalculator', () {
    test('generates 16 slots (8 day + 8 night) covering 24 hours', () {
      final status = ChoghadiyaCalculator.computeAt(
        DateTime(2026, 12, 22, 10, 0),
        sunriseText: '06:30 AM',
        sunsetText: '06:30 PM',
      );
      expect(status.allSlots.length, 16);
      expect(status.allSlots.where((s) => s.isDay).length, 8);
      expect(status.allSlots.where((s) => !s.isDay).length, 8);
      expect(status.current.isActiveAt(DateTime(2026, 12, 22, 10, 0)), isTrue);
      expect(status.progress, inInclusiveRange(0.0, 1.0));
      expect(status.remaining.inSeconds, greaterThan(0));
    });

    test('Monday daytime starts with Amrit Choghadiya', () {
      // 2026-12-21 is a Monday
      final status = ChoghadiyaCalculator.computeAt(
        DateTime(2026, 12, 21, 7, 0),
        sunriseText: '06:30 AM',
        sunsetText: '06:30 PM',
      );
      expect(status.current.name, 'Amrit');
      expect(status.current.quality, ChoghadiyaQuality.best);
    });

    test('formats countdowns cleanly with and without hours', () {
      expect(
        ChoghadiyaCalculator.formatCountdown(const Duration(minutes: 42, seconds: 5)),
        '42:05',
      );
      expect(
        ChoghadiyaCalculator.formatCountdown(
          const Duration(hours: 1, minutes: 3, seconds: 9),
        ),
        '01:03:09',
      );
    });
  });
}
