import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/theme/app_colors.dart';

class ShortlistMatch {
  const ShortlistMatch({
    required this.nameA,
    required this.nameB,
    required this.score,
    required this.manglik,
    required this.nadi,
    required this.bhakoot,
    required this.verdict,
  });

  final String nameA;
  final String nameB;
  final double score;
  final String manglik;
  final String nadi;
  final String bhakoot;
  final String verdict;

  Map<String, dynamic> toJson() => {
    'nameA': nameA,
    'nameB': nameB,
    'score': score,
    'manglik': manglik,
    'nadi': nadi,
    'bhakoot': bhakoot,
    'verdict': verdict,
  };

  factory ShortlistMatch.fromJson(Map<String, dynamic> j) => ShortlistMatch(
    nameA: (j['nameA'] ?? '').toString(),
    nameB: (j['nameB'] ?? '').toString(),
    score: (j['score'] as num?)?.toDouble() ?? 0,
    manglik: (j['manglik'] ?? 'Low').toString(),
    nadi: (j['nadi'] ?? 'No Dosha').toString(),
    bhakoot: (j['bhakoot'] ?? 'Favorable').toString(),
    verdict: (j['verdict'] ?? '').toString(),
  );
}

class MarriageShortlistStore {
  static const _key = 'marriage_shortlist_matches_v1';

  static Future<List<ShortlistMatch>> loadAll() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_key);
    if (raw == null || raw.isEmpty) return [];
    final list = jsonDecode(raw);
    if (list is! List) return [];
    return list
        .whereType<Map<String, dynamic>>()
        .map(ShortlistMatch.fromJson)
        .toList();
  }

  static Future<void> saveMatch(ShortlistMatch match) async {
    final list = await loadAll();
    list.removeWhere(
      (m) => m.nameA == match.nameA && m.nameB == match.nameB,
    );
    list.insert(0, match);
    final trimmed = list.take(6).toList();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _key,
      jsonEncode(trimmed.map((e) => e.toJson()).toList()),
    );
  }

  static Future<void> removeAt(int idx) async {
    final list = await loadAll();
    if (idx < 0 || idx >= list.length) return;
    list.removeAt(idx);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _key,
      jsonEncode(list.map((e) => e.toJson()).toList()),
    );
  }
}

/// Side-by-side comparison table for families reviewing 2–6 marriage prospects.
Future<void> showMarriageShortlistSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.surfaceLight,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const _MarriageShortlistSheet(),
  );
}

class _MarriageShortlistSheet extends StatefulWidget {
  const _MarriageShortlistSheet();

  @override
  State<_MarriageShortlistSheet> createState() =>
      _MarriageShortlistSheetState();
}

class _MarriageShortlistSheetState extends State<_MarriageShortlistSheet> {
  List<ShortlistMatch> _items = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    final data = await MarriageShortlistStore.loadAll();
    if (mounted) {
      setState(() {
        _items = data;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Marriage Shortlist Comparison',
              style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 4),
            const Text(
              'Compare saved Gun Milan scores, Manglik, Nadi & Bhakoot side by side.',
              style: TextStyle(
                fontSize: 12.5,
                color: AppColors.textSecondaryLight,
              ),
            ),
            const SizedBox(height: 14),
            if (_loading)
              const Center(child: CircularProgressIndicator())
            else if (_items.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 20),
                child: Text(
                  'No matches saved yet. Tap "Save to Shortlist" on any comparison to compare prospects side by side.',
                  style: TextStyle(color: AppColors.textSecondaryLight),
                ),
              )
            else
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: DataTable(
                  columns: const [
                    DataColumn(label: Text('Match')),
                    DataColumn(label: Text('Score')),
                    DataColumn(label: Text('Manglik')),
                    DataColumn(label: Text('Nadi')),
                    DataColumn(label: Text('Bhakoot')),
                    DataColumn(label: Text('')),
                  ],
                  rows: _items.asMap().entries.map((entry) {
                    final idx = entry.key;
                    final m = entry.value;
                    return DataRow(
                      cells: [
                        DataCell(Text('${m.nameA} & ${m.nameB}')),
                        DataCell(
                          Text(
                            '${m.score.toStringAsFixed(0)}/36',
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                        ),
                        DataCell(Text(m.manglik)),
                        DataCell(Text(m.nadi)),
                        DataCell(Text(m.bhakoot)),
                        DataCell(
                          IconButton(
                            icon: const Icon(Icons.delete_outline, size: 18),
                            onPressed: () async {
                              await MarriageShortlistStore.removeAt(idx);
                              _reload();
                            },
                          ),
                        ),
                      ],
                    );
                  }).toList(),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
