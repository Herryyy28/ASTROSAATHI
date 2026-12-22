import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/engine/choghadiya_calculator.dart';
import '../../../../core/providers/astrology_provider.dart';
import '../../../../core/providers/locale_provider.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/services/ai_features_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/design_tokens.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../ai/presentation/widgets/ai_insights_sheets.dart';
import '../../../ai/presentation/widgets/ask_ai_sheet.dart';
import '../../../auth/data/auth_repository.dart';

/// Compact "Today's AI Reading" card placed on Home right below Choghadiya.
/// Includes: 30-second Morning Audio Brief (cached once/day + TTS),
/// 3 instant question chips, and quick launchers for 12-Month Heatmap &
/// 7-Day Remedy Coach.
class DailyAiReadingCard extends ConsumerStatefulWidget {
  const DailyAiReadingCard({super.key});

  @override
  ConsumerState<DailyAiReadingCard> createState() => _DailyAiReadingCardState();
}

class _DailyAiReadingCardState extends ConsumerState<DailyAiReadingCard> {
  final FlutterTts _tts = FlutterTts();
  bool _isSpeaking = false;
  bool _loadingBrief = false;

  @override
  void initState() {
    super.initState();
    _tts.setCompletionHandler(() {
      if (mounted) setState(() => _isSpeaking = false);
    });
  }

  @override
  void dispose() {
    _tts.stop();
    super.dispose();
  }

  Future<void> _playMorningBrief({
    required String name,
    String? rashi,
    String? lagna,
    required String choghadiya,
  }) async {
    try {
      if (_isSpeaking) {
        await _tts.stop();
        if (mounted) setState(() => _isSpeaking = false);
        return;
      }
      setState(() => _loadingBrief = true);
      final lang = ref.read(localeProvider).code;
      final token = await ref.read(authRepositoryProvider).getAuthToken();
      final brief = await AiFeaturesService.instance.getDailyBrief(
        authToken: token,
        name: name,
        rashi: rashi,
        lagna: lagna,
        choghadiya: choghadiya,
        langCode: lang,
      );
      if (!mounted) return;
      setState(() {
        _loadingBrief = false;
        _isSpeaking = true;
      });
      await _tts.setLanguage(switch (lang) {
        'hi' => 'hi-IN',
        'gu' => 'gu-IN',
        _ => 'en-IN',
      });
      await _tts.setSpeechRate(0.47);
      await _tts.speak(brief);
    } catch (e) {
      debugPrint('Morning brief TTS error: $e');
      if (mounted) {
        setState(() {
          _loadingBrief = false;
          _isSpeaking = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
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
              TextButton.icon(
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                icon: _loadingBrief
                    ? const SizedBox(
                        width: 13,
                        height: 13,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Icon(
                        _isSpeaking
                            ? Icons.stop_circle_outlined
                            : Icons.play_circle_outline_rounded,
                        size: 16,
                        color: AppColors.actionPurple,
                      ),
                label: Text(
                  _isSpeaking ? 'Stop' : '30s Brief',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.actionPurple,
                  ),
                ),
                onPressed: () => _playMorningBrief(
                  name: profile.name,
                  rashi: rashi,
                  lagna: lagna,
                  choghadiya: status.current.name,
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
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.calendar_view_month_rounded, size: 15),
                  label: const Text(
                    '12-Mo Heatmap',
                    style: TextStyle(fontSize: 11.5),
                  ),
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    foregroundColor: AppColors.primaryLightMode,
                  ),
                  onPressed: () => showYearHeatmapSheet(context),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.self_improvement_rounded, size: 15),
                  label: const Text(
                    '7-Day Remedies',
                    style: TextStyle(fontSize: 11.5),
                  ),
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    foregroundColor: AppColors.primaryLightMode,
                  ),
                  onPressed: () => showRemedyCoachSheet(context),
                ),
              ),
            ],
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
    return '$greeting$chartTag, $advice Tap any question below or listen to your 30s brief.';
  }
}
