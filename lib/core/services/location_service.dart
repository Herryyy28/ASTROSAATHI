import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

import '../../demo/demo_locations.dart';

class DetectedLocation {
  const DetectedLocation({
    required this.cityLabel,
    required this.latitude,
    required this.longitude,
    required this.timeZoneOffset,
    required this.isExactGps,
  });

  final String cityLabel;
  final double latitude;
  final double longitude;
  final String timeZoneOffset;
  final bool isExactGps;
}

/// Offline-safe GPS auto-location helper using `geolocator`.
/// Matches the user's current coordinates to the nearest city in our
/// 67-city Indian + NRI database so Panchang & Choghadiya stay accurate
/// while traveling with zero external geocoding API costs.
class LocationService {
  LocationService._();
  static final LocationService instance = LocationService._();

  Future<DetectedLocation?> detectCurrentLocation() async {
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) return null;

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return null;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.low,
          timeLimit: Duration(seconds: 8),
        ),
      );

      final nearest = nearestCity(pos.latitude, pos.longitude);
      final tzOffset = timeZoneForCity(nearest);
      return DetectedLocation(
        cityLabel: nearest,
        latitude: pos.latitude,
        longitude: pos.longitude,
        timeZoneOffset: tzOffset,
        isExactGps: true,
      );
    } catch (e) {
      debugPrint('LocationService detect skipped: $e');
      return null;
    }
  }

  /// Finds the nearest offline city using the Haversine formula.
  static String nearestCity(double lat, double lon) {
    String bestCity = demoBirthLocations.keys.first;
    double bestDist = double.infinity;
    for (final entry in demoBirthLocations.entries) {
      final d = _haversineKm(
        lat,
        lon,
        entry.value.latitude,
        entry.value.longitude,
      );
      if (d < bestDist) {
        bestDist = d;
        bestCity = entry.key;
      }
    }
    return bestCity;
  }

  static double _haversineKm(
    double lat1,
    double lon1,
    double lat2,
    double lon2,
  ) {
    const r = 6371.0;
    final dLat = _toRad(lat2 - lat1);
    final dLon = _toRad(lon2 - lon1);
    final a =
        sin(dLat / 2) * sin(dLat / 2) +
        cos(_toRad(lat1)) * cos(_toRad(lat2)) * sin(dLon / 2) * sin(dLon / 2);
    return r * 2 * atan2(sqrt(a), sqrt(1 - a));
  }

  static double _toRad(double deg) => deg * pi / 180.0;
}
