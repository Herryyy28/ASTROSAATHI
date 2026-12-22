/// On-device Vedic (sidereal, Lahiri) calculations. No network, backend or AI.
library;

import 'dart:math' as math;

import 'ephemeris_tables.dart';

const signNames = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];
const signLords = [
  'Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury',
  'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter',
];
const nakshatraList = [
  'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra',
  'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni',
  'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha',
  'Jyeshtha', 'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana',
  'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati',
];
const _dashaLords = [
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
];
const _dashaYears = [7, 20, 6, 10, 7, 18, 16, 19, 17];

const _rad = math.pi / 180;
double _sin(double d) => math.sin(d * _rad);
double _cos(double d) => math.cos(d * _rad);
double norm360(double d) => (d % 360 + 360) % 360;

/// Accepts "5.5", "+05:30" or "-4".
double parseTimezone(String value) {
  final text = value.trim();
  if (text.contains(':')) {
    final parts = text.replaceAll(RegExp(r'[+-]'), '').split(':');
    final hours = int.parse(parts[0]) + int.parse(parts[1]) / 60;
    return text.startsWith('-') ? -hours : hours;
  }
  return double.tryParse(text) ?? 5.5;
}

/// Converts local civil date and time ("14:30" or "02:30 PM") to UTC.
DateTime toUtc(String date, String time, double tzHours) {
  final d = date.split('-').map(int.parse).toList();
  final lower = time.toLowerCase();
  final t = lower.replaceAll(RegExp(r'[^0-9:]'), '').split(':');
  var hour = int.tryParse(t[0]) ?? 12;
  final minute = t.length > 1 ? int.tryParse(t[1]) ?? 0 : 0;
  if (lower.contains('pm') && hour < 12) hour += 12;
  if (lower.contains('am') && hour == 12) hour = 0;
  return DateTime.utc(d[0], d[1], d[2], hour, minute)
      .subtract(Duration(minutes: (tzHours * 60).round()));
}

double _julianDay(DateTime utc) =>
    utc.millisecondsSinceEpoch / 86400000 + 2440587.5;

/// TT minus UT in seconds (Espenak & Meeus polynomials).
double _deltaT(double y) {
  double poly(double t, List<double> c) =>
      c.reversed.fold(0, (sum, k) => sum * t + k);
  if (y < 1920) return poly(y - 1900, [-2.79, 1.494119, -0.0598939, 0.0061966, -0.000197]);
  if (y < 1941) return poly(y - 1920, [21.20, 0.84493, -0.076100, 0.0020936]);
  if (y < 1961) return poly(y - 1950, [29.07, 0.407, -1 / 233, 1 / 2547]);
  if (y < 1986) return poly(y - 1975, [45.45, 1.067, -1 / 260, -1 / 718]);
  if (y < 2005) return poly(y - 2000, [63.86, 0.3345, -0.060374, 0.0017275, 0.000651814, 0.00002373599]);
  if (y < 2050) return poly(y - 2000, [62.92, 0.32217, 0.005589]);
  return -20 + 32 * math.pow((y - 1820) / 100, 2) - 0.5628 * (2150 - y);
}

/// Julian centuries of Terrestrial Time since J2000.
double _centuries(DateTime utc) {
  final y = utc.year + (utc.month - 0.5) / 12;
  return (_julianDay(utc) + _deltaT(y) / 86400 - 2451545) / 36525;
}

const _ayanamsaJ2000 = 23.857092;
double _precession(double t) => (5028.796195 * t + 1.1054348 * t * t) / 3600;

/// Mean Lahiri ayanamsa in degrees.
double ayanamsa(DateTime utc) => _ayanamsaJ2000 + _precession(_centuries(utc));

List<double> _helio(List<List<List<double>>> model, double t) {
  final tau = t / 10; // millennia
  final out = <double>[];
  for (final formula in model) {
    var total = 0.0, power = 1.0;
    for (final s in formula) {
      var sum = 0.0;
      for (var i = 0; i < s.length; i += 3) {
        sum += s[i] * math.cos(s[i + 1] + tau * s[i + 2]);
      }
      total += power * sum;
      power *= tau;
    }
    out.add(total);
  }
  final lon = out[0], lat = out[1], r = out[2];
  return [
    r * math.cos(lat) * math.cos(lon),
    r * math.cos(lat) * math.sin(lon),
    r * math.sin(lat),
  ];
}

/// Geocentric sidereal longitude of the Sun (model == null) or a planet.
double _sidereal(List<List<List<double>>>? model, double t) {
  var lightDays = 0.0;
  var x = 0.0, y = 0.0;
  for (var pass = 0; pass < 3; pass++) {
    final when = t - lightDays / 36525;
    final earth = _helio(earthVsop, when);
    final body = model == null ? const [0.0, 0.0, 0.0] : _helio(model, when);
    x = body[0] - earth[0];
    y = body[1] - earth[1];
    final z = body[2] - earth[2];
    lightDays = math.sqrt(x * x + y * y + z * z) * 0.0057755183;
  }
  // J2000 longitude + precession - ayanamsa: the precession terms cancel.
  return norm360(math.atan2(y, x) / _rad - _ayanamsaJ2000);
}

/// Sidereal longitudes of the nine grahas. Rahu is the mean node.
Map<String, double> grahaLongitudes(DateTime utc) {
  final t = _centuries(utc);
  final aya = _ayanamsaJ2000 + _precession(t);
  final node = 125.04452 - 1934.136261 * t + 0.0020708 * t * t + t * t * t / 450000;
  final rahu = norm360(node - aya);
  return {
    'Sun': _sidereal(null, t),
    'Moon': norm360(moonPosition(t).lon / _rad - aya),
    'Mars': _sidereal(marsVsop, t),
    'Mercury': _sidereal(mercuryVsop, t),
    'Jupiter': _sidereal(jupiterVsop, t),
    'Venus': _sidereal(venusVsop, t),
    'Saturn': _sidereal(saturnVsop, t),
    'Rahu': rahu,
    'Ketu': norm360(rahu + 180),
  };
}

double _gmst(DateTime utc) {
  final d = _julianDay(utc) - 2451545;
  final t = d / 36525;
  return norm360(280.46061837 + 360.98564736629 * d + 0.000387933 * t * t);
}

double _obliquity(double t) => 23.439291 - 0.0130042 * t;

/// Sidereal longitude of the rising point for a place.
double ascendantLongitude(DateTime utc, double latitude, double longitude) {
  final lst = _gmst(utc) + longitude;
  final eps = _obliquity(_centuries(utc));
  final asc = math.atan2(
        _cos(lst),
        -(_sin(lst) * _cos(eps) + math.tan(latitude * _rad) * _sin(eps)),
      ) /
      _rad;
  return norm360(asc - ayanamsa(utc));
}

/// Height of the Sun or Moon above its rising altitude, in degrees.
double _altitude(DateTime utc, double lat, double lon, bool moon) {
  final t = _centuries(utc);
  double ecLon, ecLat = 0, h0 = -0.833;
  if (moon) {
    final m = moonPosition(t);
    ecLon = m.lon / _rad;
    ecLat = m.lat / _rad;
    h0 = 0.7275 * m.parallax / 3600 - 0.5667;
  } else {
    ecLon = _sidereal(null, t) + _ayanamsaJ2000 + _precession(t);
  }
  final eps = _obliquity(t);
  final ra = math.atan2(
        _sin(ecLon) * _cos(eps) - math.tan(ecLat * _rad) * _sin(eps),
        _cos(ecLon),
      ) /
      _rad;
  final dec = math.asin(
        _sin(ecLat) * _cos(eps) + _cos(ecLat) * _sin(eps) * _sin(ecLon),
      ) /
      _rad;
  final hourAngle = _gmst(utc) + lon - ra;
  final alt = math.asin(
        _sin(lat) * _sin(dec) + _cos(lat) * _cos(dec) * _cos(hourAngle),
      ) /
      _rad;
  return alt - h0;
}

/// First rise (or set) within 24 hours of [from]; null in polar day or night.
DateTime? riseSet(DateTime from, double lat, double lon,
    {bool moon = false, bool rise = true}) {
  var a = from;
  var va = _altitude(a, lat, lon, moon);
  for (var i = 0; i < 144; i++) {
    var b = a.add(const Duration(minutes: 10));
    final vb = _altitude(b, lat, lon, moon);
    if (rise ? (va < 0 && vb >= 0) : (va >= 0 && vb < 0)) {
      while (b.difference(a).inSeconds > 20) {
        final mid = a.add(Duration(seconds: b.difference(a).inSeconds ~/ 2));
        if ((_altitude(mid, lat, lon, moon) < 0) == rise) {
          a = mid;
        } else {
          b = mid;
        }
      }
      return b;
    }
    a = b;
    va = vb;
  }
  return null;
}

class Graha {
  Graha(this.name, this.longitude, this.ascendant, this.isRetrograde);
  final String name;
  final double longitude;
  final double ascendant;
  final bool isRetrograde;

  int get signIndex => (longitude ~/ 30) % 12; // 0 = Aries
  String get sign => signNames[signIndex];
  double get degree => longitude % 30;
  /// Whole-sign house counted from the ascendant sign.
  int get house => (signIndex - (ascendant ~/ 30) + 12) % 12 + 1;
  int get nakshatraIndex => (longitude * 27 ~/ 360) % 27;
  String get nakshatra => nakshatraList[nakshatraIndex];
  int get pada => (longitude * 108 ~/ 360) % 4 + 1;
  int get navamsaSignIndex => (longitude * 108 ~/ 360) % 12;
  String get dignity {
    const exalted = {'Sun': 0, 'Moon': 1, 'Mars': 9, 'Mercury': 5, 'Jupiter': 3, 'Venus': 11, 'Saturn': 6};
    final e = exalted[name];
    if (e != null && signIndex == e) return 'Exalted';
    if (e != null && signIndex == (e + 6) % 12) return 'Debilitated';
    return signLords[signIndex] == name ? 'Own Sign' : 'Neutral';
  }
}

class VedicChart {
  VedicChart(this.birthUtc, this.ascendant, this.grahas);

  factory VedicChart.calculate(DateTime utc, double latitude, double longitude) {
    final asc = ascendantLongitude(utc, latitude, longitude);
    final now = grahaLongitudes(utc);
    final before = grahaLongitudes(utc.subtract(const Duration(hours: 12)));
    final after = grahaLongitudes(utc.add(const Duration(hours: 12)));
    return VedicChart(utc, asc, [
      for (final e in now.entries)
        Graha(e.key, e.value, asc,
            norm360(after[e.key]! - before[e.key]! + 180) < 180),
    ]);
  }

  final DateTime birthUtc;
  final double ascendant;
  final List<Graha> grahas;

  int get ascendantSignIndex => (ascendant ~/ 30) % 12;
  Graha graha(String name) => grahas.firstWhere((g) => g.name == name);
  Graha get moon => graha('Moon');
  List<DashaPeriod> get mahadashas => vimshottari(moon.longitude, birthUtc);
}

class DashaPeriod {
  const DashaPeriod(this.lord, this.start, this.end);
  final String lord;
  final DateTime start, end;

  bool contains(DateTime when) => !when.isBefore(start) && when.isBefore(end);

  /// The nine sub-periods, starting with this period's own lord.
  List<DashaPeriod> get antardashas {
    final first = _dashaLords.indexOf(lord);
    var from = start;
    return List.generate(9, (i) {
      final k = (first + i) % 9;
      final to = from.add(end.difference(start) * (_dashaYears[k] / 120));
      final period = DashaPeriod(_dashaLords[k], from, to);
      from = to;
      return period;
    });
  }
}

/// Vimshottari mahadashas for one 120-year cycle. The first one starts before
/// birth because part of it has already passed.
List<DashaPeriod> vimshottari(double moonLongitude, DateTime birthUtc) {
  final position = moonLongitude * 27 / 360;
  final first = position.floor() % 9;
  Duration years(double y) => Duration(minutes: (y * 365.25 * 1440).round());
  var from = birthUtc.subtract(
      years((position - position.floor()) * _dashaYears[first]));
  return List.generate(9, (i) {
    final k = (first + i) % 9;
    final to = from.add(years(_dashaYears[k].toDouble()));
    final period = DashaPeriod(_dashaLords[k], from, to);
    from = to;
    return period;
  });
}
