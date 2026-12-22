import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/engine/choghadiya_calculator.dart';
import '../../../../core/providers/astrology_provider.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/design_tokens.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../ai/presentation/widgets/ask_ai_sheet.dart';

/// Compact "Today's AI Reading" card placed on Home right below Choghadiya.
/// Generates a zero-cost personalized summary from local chart + Choghadiya,
/// with 3 instant prompt chips that open the live Gemini-powered Ask AI sheet.
class DailyAiReadingCard extends ConsumerWidget {
  const DailyAiReadingCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(activeProfileProvider);
    final chart = ref.watch(birthChartProvider).valueOrNull;
    final status = ChoghadiyaCalculator.computeAt(DateTime.now());
    final rashi = (chart?['rashi'] as Map?)?['name']?.toString();
    final lagna = chart?['ascendant']?.toString();

    final intro = _buildInsightText(
      name: profile.name,
      rashi: rashi,
      lagna: lagna,
      choghadiya: status.current,
    );

    final chips = <(String label, String prompt)>[
      (
        'Good day for money?',
        'Based on my chart${rashi != null ? ' ($rashi Moon)' : ''}, is today favorable for money or financial decisions?',
      ),
      (
        'Love advice',
        'What relationship or family energy should I be mindful of today according to my birth chart?',
      ),
      (
        'Best hour today',
        'Which time window today fits my chart best for starting important work? Current slot is ${status.current.name}.',
      ),
    ];

    return AstroCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                decoration: BoxDecoration(
                  color: AppColors.softLavender,
                  borderRadius: AppRadius.borderPill,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.auto_awesome_rounded,
                      size: 13.5,
                      color: AppColors.primaryLightMode,
                    ),
                    const SizedBox(width: 5),
                    Text(
                      "TODAY'S AI READING",
                      style: GoogleFonts.inter(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.5,
                        color: AppColors.primaryLightMode,
                      ),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              TextButton(
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                onPressed: () {
                  HapticFeedback.selectionClick();
                  AskAiSheet.show(context);
                },
                child: const Text(
                  'Open Chat →',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryLightMode,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            intro,
            style: GoogleFonts.inter(
              fontSize: 13.5,
              height: 1.45,
              color: AppColors.textPrimaryLight,
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: chips
                .map(
                  (c) => ActionChip(
                    avatar: const Icon(
                      Icons.chat_bubble_outline_rounded,
                      size: 14,
                      color: AppColors.primaryLightMode,
                    ),
                    backgroundColor: AppColors.highlightSurface,
                    side: BorderSide(
                      color: AppColors.primaryLightMode.withValues(alpha: 0.25),
                    ),
                    label: Text(
                      c.$1,
                      style: GoogleFonts.inter(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textPrimaryLight,
                      ),
                    ),
                    onPressed: () {
                      HapticFeedback.lightImpact();
                      AskAiSheet.show(context, initialMessage: c.$2);
                    },
                  ),
                )
                .toList(),
          ),
        ],
      ),
    );
  }

  String _buildInsightText({
    required String name,
    required String? rashi,
    required String? lagna,
    required ChoghadiyaSlot choghadiya,
  }) {
    final firstName = name.trim().isNotEmpty
        ? name.trim().split(' ').first
        : '';
    final greeting = firstName.isNotEmpty ? '$firstName, ' : '';
    final chartTag = (rashi != null && rashi.isNotEmpty)
        ? 'with your $rashi Moon'
        : (lagna != null && lagna.isNotEmpty)
        ? 'with your $lagna Lagna'
        : 'based on your chart';
    final advice = switch (choghadiya.quality) {
      ChoghadiyaQuality.best =>
        'now is an ideal ${choghadiya.name} window for important starts and meaningful conversations.',
      ChoghadiyaQuality.good =>
        '${choghadiya.name} supports steady progress, planning, and productive follow-ups.',
      ChoghadiyaQuality.neutral =>
        '${choghadiya.name} favors routine work, travel, and completing pending tasks.',
      ChoghadiyaQuality.avoid =>
        'pause major new commitments during ${choghadiya.name} and focus on review or reflection.',
    };
    return '$greeting$chartTag, $advice Tap any question below for a personalized AI reading.';
  }
}
