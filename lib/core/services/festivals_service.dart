import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config/app_config.dart';

class FestivalEntry {
  const FestivalEntry({
    required this.id,
    required this.date,
    required this.titleEn,
    required this.titleHi,
    required this.titleGu,
    required this.description,
    required this.kind,
  });

  final String id;
  final String date;
  final String titleEn;
  final String titleHi;
  final String titleGu;
  final String description;
  final String kind;

  String titleForLocale(String langCode) {
    if (langCode == 'hi' && titleHi.trim().isNotEmpty) return titleHi;
    if (langCode == 'gu' && titleGu.trim().isNotEmpty) return titleGu;
    return titleEn;
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'date': date,
    'titleEn': titleEn,
    'titleHi': titleHi,
    'titleGu': titleGu,
    'description': description,
    'kind': kind,
  };

  factory FestivalEntry.fromJson(Map<String, dynamic> json) => FestivalEntry(
    id: (json['id'] ?? '').toString(),
    date: (json['date'] ?? '').toString(),
    titleEn: (json['titleEn'] ?? '').toString(),
    titleHi: (json['titleHi'] ?? '').toString(),
    titleGu: (json['titleGu'] ?? '').toString(),
    description: (json['description'] ?? '').toString(),
    kind: (json['kind'] ?? 'FESTIVAL').toString(),
  );
}

const _festivalsCacheKey = 'cached_festivals_json_v1';

/// Fetches upcoming Hindu festivals from Render API with instant
/// SharedPreferences offline fallback (so cold starts feel snappy).
final festivalsProvider = FutureProvider<List<FestivalEntry>>((ref) async {
  SharedPreferences? prefs;
  List<FestivalEntry> cached = const [];
  try {
    prefs = await SharedPreferences.getInstance();
    final rawCache = prefs.getString(_festivalsCacheKey);
    if (rawCache != null && rawCache.isNotEmpty) {
      final list = jsonDecode(rawCache);
      if (list is List) {
        cached = list
            .whereType<Map<String, dynamic>>()
            .map(FestivalEntry.fromJson)
            .toList();
      }
    }
  } catch (e) {
    debugPrint('Festivals cache read skipped: $e');
  }

  try {
    const envUrl = String.fromEnvironment('API_BASE_URL');
    final base = (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl).replaceAll(
      RegExp(r'/+$'),
      '',
    );
    final res = await http
        .get(Uri.parse('$base/festivals'))
        .timeout(const Duration(seconds: 8));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      final decoded = jsonDecode(res.body);
      final items = (decoded is Map ? decoded['items'] : null) as List?;
      if (items != null) {
        final parsed = items
            .whereType<Map<String, dynamic>>()
            .map(FestivalEntry.fromJson)
            .toList();
        await prefs?.setString(
          _festivalsCacheKey,
          jsonEncode(parsed.map((e) => e.toJson()).toList()),
        );
        return parsed;
      }
    }
  } catch (e) {
    debugPrint('Festivals fetch skipped (using cache=${cached.length}): $e');
  }
  return cached;
});
