import 'package:astrosaathi/core/engine/hora_timeline_calculator.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('HoraTimelineCalculator generates 24 hourly slots and kaal windows', () {
    final data = HoraTimelineCalculator.computeAt(DateTime(2026, 12, 22, 10, 0));
    expect(data.horas.length, 24);
    expect(data.rahuKaal.label, 'Rahu Kaal');
    expect(data.yamaganda.label, 'Yamaganda');
    expect(data.gulikaKaal.label, 'Gulika Kaal');
    expect(data.abhijit.start.hour, 11);
    expect(data.abhijit.start.minute, 45);
  });

  test('HoraTimelineCalculator starts Monday sunrise with Moon Hora', () {
    final monday = DateTime(2026, 12, 21, 6, 15);
    final data = HoraTimelineCalculator.computeAt(monday);
    expect(data.horas.first.planet, 'Moon');
    expect(data.currentHora.planet, 'Moon');
  });
}
