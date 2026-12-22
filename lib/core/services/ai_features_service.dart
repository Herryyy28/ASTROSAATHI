import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config/app_config.dart';

class HeatmapMonth {
  const HeatmapMonth({
    required this.month,
    required this.career,
    required this.money,
    required this.love,
    required this.wellbeing,
    required this.avg,
    required this.focus,
  });

  final String month;
  final int career;
  final int money;
  final int love;
  final int wellbeing;
  final int avg;
  final String focus;

  factory HeatmapMonth.fromJson(Map<String, dynamic> j) => HeatmapMonth(
    month: (j['month'] ?? '').toString(),
    career: (j['career'] as num?)?.toInt() ?? 70,
    money: (j['money'] as num?)?.toInt() ?? 70,
    love: (j['love'] as num?)?.toInt() ?? 70,
    wellbeing: (j['wellbeing'] as num?)?.toInt() ?? 70,
    avg: (j['avg'] as num?)?.toInt() ?? 70,
    focus: (j['focus'] ?? '').toString(),
  );
}

/// Calls AstroSaathi AI Ops endpoints with instant offline caching / fallback.
class AiFeaturesService {
  AiFeaturesService._();
  static final AiFeaturesService instance = AiFeaturesService._();

  String get _base {
    const envUrl = String.fromEnvironment('API_BASE_URL');
    return (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl).replaceAll(
      RegExp(r'/+$'),
      '',
    );
  }

  /// Cached once per calendar day per language so users get instant Morning Audio Brief.
  Future<String> getDailyBrief({
    required String? authToken,
    required String name,
    String? rashi,
    String? lagna,
    required String choghadiya,
    required String langCode,
  }) async {
    final now = DateTime.now();
    final key =
        'ai_daily_brief_${now.year}_${now.month}_${now.day}_$langCode';
    try {
      final prefs = await SharedPreferences.getInstance();
      final cached = prefs.getString(key);
      if (cached != null && cached.isNotEmpty) return cached;

      if (authToken != null && authToken.isNotEmpty) {
        final res = await http
            .post(
              Uri.parse('$_base/ai/daily-brief'),
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer $authToken',
              },
              body: jsonEncode({
                'name': name,
                'rashi': rashi,
                'lagna': lagna,
                'choghadiya': choghadiya,
                'lang': langCode,
              }),
            )
            .timeout(const Duration(seconds: 10));
        if (res.statusCode >= 200 && res.statusCode < 300) {
          final json = jsonDecode(res.body) as Map<String, dynamic>;
          final brief = (json['brief'] ?? '').toString().trim();
          if (brief.isNotEmpty) {
            await prefs.setString(key, brief);
            return brief;
          }
        }
      }
    } catch (e) {
      debugPrint('Daily brief fallback: $e');
    }

    final first = name.trim().isNotEmpty ? name.trim().split(' ').first : '';
    return switch (langCode) {
      'hi' =>
        'सुप्रभात $first। आज $choghadiya चौघड़िया के साथ ${rashi ?? 'आपकी राशि'} के लिए शांत मन से मुख्य कार्य प्रारंभ करना शुभ है। जल्दबाज़ी से बचें और 5 मिनट ध्यान करें।',
      'gu' =>
        'સુપ્રભાત $first. આજે $choghadiya ચોઘડિયા સાથે ${rashi ?? 'આપની રાશિ'} માટે શાંત મને મહત્વનું કામ શરૂ કરવું શુભ છે. ઉતાવળ ટાળો અને 5 મિનિટ ધ્યાન કરો.',
      _ =>
        'Good morning $first. With $choghadiya Choghadiya active${rashi != null ? ' for your $rashi Moon' : ''}, focus on key work and calm conversations today. Avoid rushed commitments.',
    };
  }

  Future<List<HeatmapMonth>> getYearHeatmap({
    required String? authToken,
    String? rashi,
    String? lagna,
    int? year,
  }) async {
    try {
      if (authToken != null && authToken.isNotEmpty) {
        final res = await http
            .post(
              Uri.parse('$_base/ai/year-heatmap'),
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer $authToken',
              },
              body: jsonEncode({
                'rashi': rashi,
                'lagna': lagna,
                'year': year ?? DateTime.now().year + 1,
              }),
            )
            .timeout(const Duration(seconds: 10));
        if (res.statusCode >= 200 && res.statusCode < 300) {
          final json = jsonDecode(res.body) as Map<String, dynamic>;
          final rows = json['rows'];
          if (rows is List) {
            return rows
                .whereType<Map<String, dynamic>>()
                .map(HeatmapMonth.fromJson)
                .toList();
          }
        }
      }
    } catch (e) {
      debugPrint('Year heatmap fallback: $e');
    }

    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    final seed =
        (rashi ?? 'aries').toLowerCase().codeUnits.first +
        (lagna ?? 'a').toLowerCase().codeUnits.first;
    int s(int m, int o) => 58 + ((seed * 7 + m * 13 + o * 17) % 38);
    return List.generate(12, (i) {
      final c = s(i, 1);
      final mo = s(i, 2);
      final l = s(i, 3);
      final w = s(i, 4);
      final avg = ((c + mo + l + w) / 4).round();
      return HeatmapMonth(
        month: months[i],
        career: c,
        money: mo,
        love: l,
        wellbeing: w,
        avg: avg,
        focus: avg >= 82
            ? 'Strong window for growth & launches'
            : avg >= 72
            ? 'Steady progress & collaboration'
            : 'Focus on discipline & balance',
      );
    });
  }

  Future<String> getRemedyPlan({
    required String? authToken,
    required String focus,
    String? rashi,
    required String langCode,
  }) async {
    try {
      if (authToken != null && authToken.isNotEmpty) {
        final res = await http
            .post(
              Uri.parse('$_base/ai/remedy-plan'),
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer $authToken',
              },
              body: jsonEncode({
                'focus': focus,
                'rashi': rashi,
                'lang': langCode,
              }),
            )
            .timeout(const Duration(seconds: 10));
        if (res.statusCode >= 200 && res.statusCode < 300) {
          final json = jsonDecode(res.body) as Map<String, dynamic>;
          final text = (json['planText'] ?? '').toString().trim();
          if (text.isNotEmpty) return text;
        }
      }
    } catch (e) {
      debugPrint('Remedy plan fallback: $e');
    }
    return [
      'Day 1: Light a morning diya and chant 27 beads calmly.',
      'Day 2: Write 3 gratitudes before checking your phone.',
      'Day 3: Offer water to the rising sun and tidy your workspace.',
      'Day 4: Complete one 108-bead Japa mala with slow breathing.',
      'Day 5: Share kindness, food, or a call with family/elders.',
      'Day 6: Walk outdoors for 15 minutes near sunset.',
      'Day 7: Reflect on your week and set one clear sankalp.',
    ].join('\n');
  }

  Future<String> getFestivalGuide({
    required String festivalId,
    required String title,
    required String langCode,
  }) async {
    try {
      final res = await http
          .get(Uri.parse('$_base/festivals/$festivalId/guide?lang=$langCode'))
          .timeout(const Duration(seconds: 10));
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final json = jsonDecode(res.body) as Map<String, dynamic>;
        final guide = (json['guide'] ?? '').toString().trim();
        if (guide.isNotEmpty) return guide;
      }
    } catch (e) {
      debugPrint('Festival guide fallback: $e');
    }
    return '$title\n\nSimple Puja Steps:\n• Bathe in the morning, light a diya, and offer fresh flowers or water.\n• Spend 5 peaceful minutes in prayer or mantra chanting.\n\nReflection Mantra: "Om Sarve Bhavantu Sukhinah"';
  }
}
