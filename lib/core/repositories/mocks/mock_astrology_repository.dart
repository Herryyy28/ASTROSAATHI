import '../../astro/vedic_engine.dart';
import '../../models/birth_details.dart';
import '../../models/astrology_models.dart';
import '../../network/api_result.dart';
import '../astrology_repository.dart';

class MockAstrologyRepository implements IAstrologyRepository {
  @override
  Future<ApiResult<KundliData>> generateKundli(BirthDetails details, {String chartType = 'D1'}) async {
    details.validate();

    final chart = VedicChart.calculate(
      toUtc(details.dob, details.birthTime, parseTimezone(details.timezone)),
      details.latitude,
      details.longitude,
    );
    final isNavamsa = chartType == 'D9';
    final ascIndex = isNavamsa
        ? (chart.ascendant * 108 ~/ 360) % 12
        : chart.ascendantSignIndex;

    final planets = [
      for (final g in chart.grahas)
        PlanetPosition(
          name: g.name,
          sign: signNames[isNavamsa ? g.navamsaSignIndex : g.signIndex],
          signIndex: (isNavamsa ? g.navamsaSignIndex : g.signIndex) + 1,
          degree: g.degree,
          house: isNavamsa
              ? (g.navamsaSignIndex - ascIndex + 12) % 12 + 1
              : g.house,
          isRetrograde: g.isRetrograde,
          nakshatra: g.nakshatra,
          pada: g.pada,
          dignity: g.dignity,
        ),
    ];

    final houses = List.generate(12, (i) {
      final sign = (ascIndex + i) % 12;
      return HouseData(
        houseNumber: i + 1,
        sign: signNames[sign],
        signIndex: sign + 1,
        lord: signLords[sign],
        planets: [
          for (final p in planets)
            if (p.house == i + 1) p.name,
        ],
      );
    });

    String day(DateTime d) => d.toIso8601String().substring(0, 10);
    final now = DateTime.now().toUtc();
    DashaData toData(DashaPeriod d) =>
        DashaData(planet: d.lord, startDate: day(d.start), endDate: day(d.end));
    final periods = chart.mahadashas;

    return Success(KundliData(
      birthDetails: details,
      ascendantSign: signNames[ascIndex],
      ascendantSignIndex: ascIndex + 1,
      ascendantDegree: chart.ascendant % 30,
      planets: planets,
      houses: houses,
      navamsa: [
        for (final g in chart.grahas)
          NavamsaData(
            planet: g.name,
            navamsaSign: signNames[g.navamsaSignIndex],
            navamsaSignIndex: g.navamsaSignIndex + 1,
            pada: g.pada,
          ),
      ],
      currentDasha: toData(periods.firstWhere(
        (d) => d.contains(now),
        orElse: () => periods.last,
      )),
      dashas: periods.map(toData).toList(),
      chartType: chartType,
      generatedAt: DateTime.now(),
    ));
  }

  @override
  Future<ApiResult<List<PlanetPosition>>> getPlanetaryPositions(BirthDetails details) async {
    final kundliResult = await generateKundli(details);
    return switch (kundliResult) {
      Success(data: final k) => Success(k.planets),
      Failure(exception: final e) => Failure(e),
    };
  }

  @override
  Future<ApiResult<List<DashaData>>> getDashaTimeline(BirthDetails details) async {
    final kundliResult = await generateKundli(details);
    return switch (kundliResult) {
      Success(data: final k) => Success(k.dashas),
      Failure(exception: final e) => Failure(e),
    };
  }

  @override
  Future<ApiResult<String>> getHoroscope(String sign, {String timeframe = 'daily', String languageCode = 'en'}) async {
    return Success(
      'The cosmic alignment brings immense clarity and creative vigor to $sign today. Favorable planetary aspects support professional decisions and spiritual meditation.',
    );
  }
}
