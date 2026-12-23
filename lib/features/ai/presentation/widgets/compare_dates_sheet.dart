import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/providers/astrology_provider.dart';
import '../../../../core/providers/locale_provider.dart';
import '../../../../core/theme/app_colors.dart';

/// "Compare Two Dates" AI Decision Helper powered by backend `astronomy-engine`
/// Lahiri Moon Nakshatra & weekday harmony + Gemini narrative.
Future<void> showCompareDatesSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.surfaceLight,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const _CompareDatesSheet(),
  );
}

class _CompareDatesSheet extends ConsumerStatefulWidget {
  const _CompareDatesSheet();

  @override
  ConsumerState<_CompareDatesSheet> createState() => _CompareDatesSheetState();
}

class _CompareDatesSheetState extends ConsumerState<_CompareDatesSheet> {
  final _eventCtrl = TextEditingController(text: 'Job Interview / Meeting');
  DateTime _dateA = DateTime.now().add(const Duration(days: 1));
  DateTime _dateB = DateTime.now().add(const Duration(days: 3));
  bool _loading = false;
  Map<String, dynamic>? _result;
  String? _error;

  @override
  void dispose() {
    _eventCtrl.dispose();
    super.dispose();
  }

  Future<void> _compare() async {
    setState(() {
      _loading = true;
      _error = null;
      _result = null;
    });
    try {
      const envUrl = String.fromEnvironment('API_BASE_URL');
      final base = (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl)
          .replaceAll(RegExp(r'/+$'), '');
      final chart = ref.read(birthChartProvider).valueOrNull;
      final lang = ref.read(localeProvider).code;
      final res = await http
          .post(
            Uri.parse('$base/ai/compare-dates'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({
              'dateA': DateFormat('yyyy-MM-dd').format(_dateA),
              'dateB': DateFormat('yyyy-MM-dd').format(_dateB),
              'event': _eventCtrl.text.trim(),
              'rashi': (chart?['rashi'] as Map?)?['name']?.toString(),
              'lang': lang,
            }),
          )
          .timeout(const Duration(seconds: 12));
      if (res.statusCode >= 200 && res.statusCode < 300) {
        setState(() => _result = jsonDecode(res.body) as Map<String, dynamic>);
      } else {
        setState(() => _error = 'Could not compare dates (${res.statusCode}).');
      }
    } catch (_) {
      setState(() => _error = 'Unable to reach server. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final df = DateFormat('dd MMM yyyy');
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        24 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Compare Two Dates',
            style: GoogleFonts.playfairDisplay(
              fontSize: 21,
              fontWeight: FontWeight.w700,
              color: AppColors.primaryLightMode,
            ),
          ),
          const SizedBox(height: 6),
          const Text(
            'AI compares Lahiri Moon Nakshatra & weekday harmony for your event.',
            style: TextStyle(
              fontSize: 12.5,
              color: AppColors.textSecondaryLight,
            ),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _eventCtrl,
            decoration: const InputDecoration(
              labelText: 'Event (e.g. Interview, Agreement, Travel)',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () async {
                    final p = await showDatePicker(
                      context: context,
                      initialDate: _dateA,
                      firstDate: DateTime.now(),
                      lastDate: DateTime.now().add(const Duration(days: 730)),
                    );
                    if (p != null) setState(() => _dateA = p);
                  },
                  child: Text('A: ${df.format(_dateA)}'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  onPressed: () async {
                    final p = await showDatePicker(
                      context: context,
                      initialDate: _dateB,
                      firstDate: DateTime.now(),
                      lastDate: DateTime.now().add(const Duration(days: 730)),
                    );
                    if (p != null) setState(() => _dateB = p);
                  },
                  child: Text('B: ${df.format(_dateB)}'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            icon: const Icon(Icons.auto_awesome_rounded, size: 17),
            label: Text(_loading ? 'Comparing…' : 'Compare Dates with AI'),
            onPressed: _loading ? null : _compare,
          ),
          if (_error != null) ...[
            const SizedBox(height: 10),
            Text(
              _error!,
              style: const TextStyle(color: AppColors.errorLight, fontSize: 12.5),
            ),
          ],
          if (_result != null) ...[
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.softLavender,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Recommended: ${_result!['winner']}',
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 14.5,
                      color: AppColors.primaryLightMode,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _result!['reason']?.toString() ?? '',
                    style: const TextStyle(fontSize: 13, height: 1.4),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
