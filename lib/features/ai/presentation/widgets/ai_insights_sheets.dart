import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/providers/astrology_provider.dart';
import '../../../../core/providers/locale_provider.dart';
import '../../../../core/services/ai_features_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../auth/data/auth_repository.dart';

/// Shows the 12-Month AI Life Heatmap (Career, Money, Love, Wellbeing).
Future<void> showYearHeatmapSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.surfaceLight,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const _YearHeatmapSheet(),
  );
}

class _YearHeatmapSheet extends ConsumerStatefulWidget {
  const _YearHeatmapSheet();

  @override
  ConsumerState<_YearHeatmapSheet> createState() => _YearHeatmapSheetState();
}

class _YearHeatmapSheetState extends ConsumerState<_YearHeatmapSheet> {
  Future<List<HeatmapMonth>>? _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<List<HeatmapMonth>> _load() async {
    final token = await ref.read(authRepositoryProvider).getAuthToken();
    final chart = ref.read(birthChartProvider).valueOrNull;
    return AiFeaturesService.instance.getYearHeatmap(
      authToken: token,
      rashi: (chart?['rashi'] as Map?)?['name']?.toString(),
      lagna: chart?['ascendant']?.toString(),
    );
  }

  Color _scoreColor(int v) {
    if (v >= 82) return AppColors.successLight;
    if (v >= 70) return AppColors.primaryLightMode;
    return AppColors.warningLight;
  }

  @override
  Widget build(BuildContext context) {
    final year = DateTime.now().year + 1;
    return SafeArea(
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.78,
        maxChildSize: 0.92,
        builder: (_, ctrl) => FutureBuilder<List<HeatmapMonth>>(
          future: _future,
          builder: (context, snap) {
            final rows = snap.data ?? const [];
            return ListView(
              controller: ctrl,
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 28),
              children: [
                Text(
                  '$year Life Heatmap',
                  style: GoogleFonts.playfairDisplay(
                    fontSize: 22,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryLightMode,
                  ),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Month-by-month energy overview across Career, Money, Love & Wellbeing.',
                  style: TextStyle(
                    fontSize: 12.5,
                    color: AppColors.textSecondaryLight,
                  ),
                ),
                const SizedBox(height: 16),
                if (snap.connectionState == ConnectionState.waiting)
                  const Padding(
                    padding: EdgeInsets.all(32),
                    child: Center(child: CircularProgressIndicator()),
                  )
                else
                  ...rows.map(
                    (r) => Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.highlightSurface,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.borderLight),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Text(
                                r.month,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 14,
                                ),
                              ),
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                  vertical: 2,
                                ),
                                decoration: BoxDecoration(
                                  color: _scoreColor(
                                    r.avg,
                                  ).withValues(alpha: 0.14),
                                  borderRadius: BorderRadius.circular(99),
                                ),
                                child: Text(
                                  '${r.avg}% Avg',
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: _scoreColor(r.avg),
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 10,
                            runSpacing: 4,
                            children: [
                              _pill('Career', r.career),
                              _pill('Money', r.money),
                              _pill('Love', r.love),
                              _pill('Health', r.wellbeing),
                            ],
                          ),
                          const SizedBox(height: 5),
                          Text(
                            r.focus,
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: AppColors.textSecondaryLight,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _pill(String label, int val) => Text(
    '$label $val%',
    style: TextStyle(
      fontSize: 11.5,
      fontWeight: FontWeight.w600,
      color: _scoreColor(val),
    ),
  );
}

/// Shows the practical 7-Day AI Remedy Coach checklist.
Future<void> showRemedyCoachSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.surfaceLight,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const _RemedyCoachSheet(),
  );
}

class _RemedyCoachSheet extends ConsumerStatefulWidget {
  const _RemedyCoachSheet();

  @override
  ConsumerState<_RemedyCoachSheet> createState() => _RemedyCoachSheetState();
}

class _RemedyCoachSheetState extends ConsumerState<_RemedyCoachSheet> {
  String _focus = 'Peace & Clarity';
  Future<String>? _planFuture;
  final _focusOptions = const [
    'Peace & Clarity',
    'Career Growth',
    'Family Harmony',
    'Financial Discipline',
  ];

  @override
  void initState() {
    super.initState();
    _planFuture = _load();
  }

  Future<String> _load() async {
    final token = await ref.read(authRepositoryProvider).getAuthToken();
    final chart = ref.read(birthChartProvider).valueOrNull;
    final lang = ref.read(localeProvider).code;
    return AiFeaturesService.instance.getRemedyPlan(
      authToken: token,
      focus: _focus,
      rashi: (chart?['rashi'] as Map?)?['name']?.toString(),
      langCode: lang,
    );
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'AI 7-Day Remedy Coach',
              style: GoogleFonts.playfairDisplay(
                fontSize: 21,
                fontWeight: FontWeight.w700,
                color: AppColors.primaryLightMode,
              ),
            ),
            const SizedBox(height: 6),
            const Text(
              'Simple daily habits — no expensive gemstones or fear remedies.',
              style: TextStyle(
                fontSize: 12.5,
                color: AppColors.textSecondaryLight,
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: _focusOptions
                  .map(
                    (f) => ChoiceChip(
                      label: Text(f, style: const TextStyle(fontSize: 11.5)),
                      selected: _focus == f,
                      onSelected: (_) => setState(() {
                        _focus = f;
                        _planFuture = _load();
                      }),
                    ),
                  )
                  .toList(),
            ),
            const SizedBox(height: 14),
            FutureBuilder<String>(
              future: _planFuture,
              builder: (_, snap) {
                if (snap.connectionState == ConnectionState.waiting) {
                  return const Padding(
                    padding: EdgeInsets.all(24),
                    child: Center(child: CircularProgressIndicator()),
                  );
                }
                final lines = (snap.data ?? '')
                    .split('\n')
                    .map((l) => l.trim())
                    .where((l) => l.isNotEmpty)
                    .toList();
                return Flexible(
                  child: ListView(
                    shrinkWrap: true,
                    children: lines
                        .map(
                          (l) => Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Icon(
                                  Icons.check_circle_outline_rounded,
                                  size: 16,
                                  color: AppColors.successLight,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    l,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      height: 1.4,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        )
                        .toList(),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

/// Shows the server-cached AI Festival & Vrat Puja Guide in en/hi/gu.
Future<void> showFestivalGuideSheet(
  BuildContext context, {
  required String festivalId,
  required String title,
  required String langCode,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.surfaceLight,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 28),
        child: FutureBuilder<String>(
          future: AiFeaturesService.instance.getFestivalGuide(
            festivalId: festivalId,
            title: title,
            langCode: langCode,
          ),
          builder: (_, snap) => Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(
                    Icons.auto_awesome_rounded,
                    color: AppColors.actionPurple,
                    size: 18,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      '$title · Puja & Vrat Guide',
                      style: GoogleFonts.playfairDisplay(
                        fontSize: 19,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryLightMode,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              if (snap.connectionState == ConnectionState.waiting)
                const Padding(
                  padding: EdgeInsets.all(24),
                  child: Center(child: CircularProgressIndicator()),
                )
              else
                ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 380),
                  child: SingleChildScrollView(
                    child: Text(
                      snap.data ?? '',
                      style: const TextStyle(fontSize: 13.5, height: 1.5),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    ),
  );
}
