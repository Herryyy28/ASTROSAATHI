import 'package:astrosaathi/core/services/location_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('LocationService.nearestCity', () {
    test('matches Ahmedabad coordinates to Ahmedabad', () {
      expect(
        LocationService.nearestCity(23.03, 72.58),
        'Ahmedabad, Gujarat, India',
      );
    });

    test('matches London coordinates to London', () {
      expect(
        LocationService.nearestCity(51.51, -0.13),
        'London, United Kingdom',
      );
    });

    test('matches New York coordinates to New York', () {
      expect(
        LocationService.nearestCity(40.71, -74.01),
        'New York, USA',
      );
    });
  });
}
