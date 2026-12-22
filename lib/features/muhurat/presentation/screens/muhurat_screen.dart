import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:intl/intl.dart';

import '../../../../core/engine/choghadiya_calculator.dart';
import '../../../../core/providers/astrology_provider.dart';
import '../../../../core/services/notification_service.dart';
import '../../../../core/services/telemetry_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../ai/presentation/widgets/ask_ai_sheet.dart';
import '../../../../core/theme/app_decorations.dart';
import '../../../../core/theme/app_animations.dart';
import '../../../../core/widgets/glass_card.dart';
import '../../../../core/widgets/shimmer_loader.dart';
import '../../../../core/engine/models/muhurat_data.dart';
import '../../../../core/widgets/responsive_layout.dart';
import '../../../../core/theme/utils/responsive.dart';

final selectedCategoryProvider = StateProvider<String>((ref) => 'Business');

class MuhuratScreen extends ConsumerWidget {
  const MuhuratScreen({super.key});

  final List<String> categories = const [
    'Business',
    'Meeting',
    'Travel',
    'Investment',
    'Contract',
    'Marriage',
    'Property',
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final selectedCategory = ref.watch(selectedCategoryProvider);
    final muhuratAsync = ref.watch(muhuratProvider(selectedCategory));
    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      body: Container(
        color: AppColors.backgroundLight,
        child: SafeArea(
          bottom: true,
          child: ResponsiveLayout(
            child: Padding(
              padding: EdgeInsets.fromLTRB(
                context.responsive<double>(mobile: 20, tablet: 32, desktop: 40),
                context.responsive<double>(mobile: 16, tablet: 24, desktop: 24),
                context.responsive<double>(mobile: 20, tablet: 32, desktop: 40),
                0,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // ── Header with Back Arrow ────────────────────────
                  Row(
                    children: [
                      if (Navigator.canPop(context)) ...[
                        IconButton(
                          padding: EdgeInsets.zero,
                          constraints: const BoxConstraints(),
                          icon: const Icon(
                            Icons.arrow_back_ios_new_rounded,
                            color: AppColors.primary,
                            size: 20,
                          ),
                          onPressed: () => Navigator.pop(context),
                        ),
                        const SizedBox(width: 8),
                      ],
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Muhurat',
                              style: GoogleFonts.playfairDisplay(
                                fontSize: 28,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryLightMode,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'What are you planning?',
                              style: GoogleFonts.inter(
                                fontSize: 14,
                                color: AppColors.getTextSecondary(context),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ).fadeSlideUp(),

                  const SizedBox(height: 24),

                  // ── Category Selector ─────────────────────────────
                  _buildCategorySelector(
                    context,
                    ref,
                    selectedCategory,
                  ).fadeSlideUp(delay: 100.ms),

                  const SizedBox(height: 20),

                  // ── Result ────────────────────────────────────────
                  Expanded(
                    child: muhuratAsync.when(
                      loading: () =>
                          const ShimmerLoader(itemCount: 3, itemHeight: 90),
                      error: (error, stack) => Center(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            const Icon(
                              Icons.error_outline,
                              color: AppColors.error,
                              size: 48,
                            ),
                            const SizedBox(height: 12),
                            Text(
                              'Error finding Muhurat',
                              style: TextStyle(color: AppColors.error),
                            ),
                          ],
                        ),
                      ),
                      data: (result) => _buildMuhuratResult(
                        context,
                        selectedCategory,
                        result,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildCategorySelector(
    BuildContext context,
    WidgetRef ref,
    String selected,
  ) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      physics: const BouncingScrollPhysics(),
      child: Row(
        children: categories.map((category) {
          final isSelected = category == selected;
          final icon = AppColors.muhuratIcons[category] ?? Icons.circle;
          return Padding(
            padding: const EdgeInsets.only(right: 10),
            child: GestureDetector(
              onTap: () =>
                  ref.read(selectedCategoryProvider.notifier).state = category,
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 250),
                curve: Curves.easeOutCubic,
                padding: const EdgeInsets.symmetric(
                  horizontal: 18,
                  vertical: 12,
                ),
                decoration: BoxDecoration(
                  color: isSelected
                      ? AppColors.highlightSurface
                      : AppColors.surfaceLight,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: isSelected
                        ? AppColors.primaryLightMode
                        : AppColors.borderLight,
                    width: isSelected ? 1.2 : 0.6,
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      icon,
                      size: 16,
                      color: isSelected
                          ? AppColors.primaryLightMode
                          : AppColors.textSecondaryLight,
                    ),
                    const SizedBox(width: 8),
                    Text(
                      category,
                      style: TextStyle(
                        color: isSelected
                            ? AppColors.primaryLightMode
                            : AppColors.textPrimaryLight,
                        fontWeight: isSelected
                            ? FontWeight.w700
                            : FontWeight.w400,
                        fontSize: 14,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }

  Widget _buildMuhuratResult(
    BuildContext context,
    String category,
    MuhuratResult result,
  ) {
    final upcoming = _scanUpcomingMuhurats(category);
    return ListView(
      physics: const BouncingScrollPhysics(),
      padding: const EdgeInsets.only(bottom: 100),
      children: [
        // ── Best Time Display ─────────────────────────────────
        GlassCard(
          padding: const EdgeInsets.all(28),
          glowColor: AppColors.goldGlow,
          child: Column(
            children: [
              Container(
                width: 56,
                height: 56,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.primary.withValues(alpha: 0.12),
                ),
                child: const Icon(
                  Icons.access_time_filled_rounded,
                  color: AppColors.primary,
                  size: 28,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                'Best Time',
                style: TextStyle(
                  color: AppColors.getTextSecondary(context),
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                ),
              ),
              const SizedBox(height: 8),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  '${result.bestWindow.start} — ${result.bestWindow.end}',
                  style: GoogleFonts.inter(
                    fontSize: 30,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primary,
                  ),
                ),
              ),
            ],
          ),
        ).fadeSlideUp(delay: 200.ms),

        const SizedBox(height: 20),

        // ── Detail Cards ──────────────────────────────────────
        _buildDetailCard(
          context,
          'Strength',
          result.strength,
          Icons.bolt_rounded,
          AppColors.success,
        ).fadeSlideUp(delay: 300.ms),

        const SizedBox(height: 12),

        _buildDetailCard(
          context,
          'Best For',
          result.bestFor,
          Icons.check_circle_rounded,
          AppColors.primary,
        ).fadeSlideUp(delay: 380.ms),

        // ── Avoid Section ─────────────────────────────────────
        if (result.avoidWindow != null) ...[
          const SizedBox(height: 24),
          Container(
            padding: const EdgeInsets.all(20),
            decoration: AppDecorations.alertCard(
              alertColor: AppColors.error,
              context: context,
            ),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: AppColors.error.withValues(alpha: 0.12),
                  ),
                  child: const Icon(
                    Icons.block_rounded,
                    color: AppColors.error,
                    size: 20,
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Avoid',
                        style: TextStyle(
                          color: AppColors.error,
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.5,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '${result.avoidWindow!.start} — ${result.avoidWindow!.end}',
                        style: GoogleFonts.inter(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                          color: AppColors.getTextPrimary(context),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ).fadeSlideUp(delay: 460.ms),
        ],

        // ── Upcoming 30-Day Event Planner ─────────────────────
        const SizedBox(height: 28),
        Text(
          'Upcoming Auspicious Dates (Next 30 Days)',
          style: GoogleFonts.playfairDisplay(
            fontSize: 19,
            fontWeight: FontWeight.w700,
            color: AppColors.primaryLightMode,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'Best daytime windows for $category with 1-tap reminders.',
          style: GoogleFonts.inter(
            fontSize: 12.5,
            color: AppColors.getTextSecondary(context),
          ),
        ),
        const SizedBox(height: 12),
        ...upcoming.map((u) => Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: GlassCard(
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                Container(
                  width: 48,
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  decoration: BoxDecoration(
                    color: AppColors.softLavender,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Column(
                    children: [
                      Text(
                        DateFormat('dd').format(u.date),
                        style: GoogleFonts.inter(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryLightMode,
                        ),
                      ),
                      Text(
                        DateFormat('MMM').format(u.date).toUpperCase(),
                        style: GoogleFonts.inter(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryLightMode,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${DateFormat('EEEE').format(u.date)} · ${u.slotName}',
                        style: GoogleFonts.inter(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.getTextPrimary(context),
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${u.windowText} · ${u.reason}',
                        style: GoogleFonts.inter(
                          fontSize: 11.5,
                          color: AppColors.getTextSecondary(context),
                        ),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Check this date against my chart with AI',
                  icon: const Icon(
                    Icons.auto_awesome_rounded,
                    color: AppColors.actionPurple,
                    size: 20,
                  ),
                  onPressed: () {
                    HapticFeedback.selectionClick();
                    AskAiSheet.show(
                      context,
                      initialMessage:
                          'Check if ${DateFormat('dd MMM yyyy').format(u.date)} (${u.slotName}, ${u.windowText}) is favorable for $category according to my birth chart, and what to keep in mind.',
                    );
                  },
                ),
                IconButton(
                  tooltip: 'Add Reminder',
                  icon: const Icon(
                    Icons.notification_add_rounded,
                    color: AppColors.primaryLightMode,
                    size: 22,
                  ),
                  onPressed: () async {
                    HapticFeedback.lightImpact();
                    final notifyAt = DateTime(
                      u.date.year,
                      u.date.month,
                      u.date.day,
                      8,
                      30,
                    );
                    await NotificationService.instance.scheduleNotification(
                      id: 9200 + u.date.day + category.length,
                      title: '$category Muhurat Today',
                      body: '${u.slotName} (${u.windowText}) is auspicious today.',
                      scheduledDate: notifyAt,
                    );
                    TelemetryService.instance.logEvent(
                      'muhurat_reminder_set',
                      parameters: {'category': category},
                    );
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text(
                            'Reminder set for ${DateFormat('dd MMM').format(u.date)} at 8:30 AM.',
                          ),
                        ),
                      );
                    }
                  },
                ),
              ],
            ),
          ),
        )),
      ],
    );
  }

  List<({DateTime date, String slotName, String windowText, String reason})>
  _scanUpcomingMuhurats(String category) {
    final favorableDays = switch (category) {
      'Marriage' => {DateTime.monday, DateTime.wednesday, DateTime.thursday, DateTime.friday},
      'Property' => {DateTime.thursday, DateTime.friday, DateTime.monday},
      'Travel' => {DateTime.monday, DateTime.wednesday, DateTime.thursday, DateTime.friday},
      'Investment' => {DateTime.wednesday, DateTime.thursday, DateTime.friday},
      'Contract' => {DateTime.monday, DateTime.wednesday, DateTime.thursday},
      'Meeting' => {DateTime.monday, DateTime.wednesday, DateTime.thursday, DateTime.friday},
      _ => {DateTime.monday, DateTime.wednesday, DateTime.thursday, DateTime.friday},
    };
    final results = <({DateTime date, String slotName, String windowText, String reason})>[];
    final today = DateTime.now();
    for (int i = 1; i <= 30 && results.length < 5; i++) {
      final d = DateTime(today.year, today.month, today.day + i, 9, 30);
      if (!favorableDays.contains(d.weekday)) continue;
      final status = ChoghadiyaCalculator.computeAt(d);
      final best = status.allSlots.firstWhere(
        (s) => s.isDay && s.quality == ChoghadiyaQuality.best,
        orElse: () => status.current,
      );
      final fmt = DateFormat('h:mm a');
      results.add((
        date: d,
        slotName: '${best.name} Choghadiya',
        windowText: '${fmt.format(best.start)} – ${fmt.format(best.end)}',
        reason: best.quality == ChoghadiyaQuality.best
            ? 'Highly auspicious slot'
            : 'Favorable weekday alignment',
      ));
    }
    return results;
  }

  Widget _buildDetailCard(
    BuildContext context,
    String label,
    String value,
    IconData icon,
    Color color,
  ) {
    return GlassCard(
      padding: const EdgeInsets.all(18),
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: color.withValues(alpha: 0.12),
            ),
            child: Icon(icon, color: color, size: 20),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: TextStyle(
                    color: AppColors.getTextSecondary(context),
                    fontSize: 12,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  value,
                  style: GoogleFonts.inter(
                    color: AppColors.getTextPrimary(context),
                    fontWeight: FontWeight.w600,
                    fontSize: 16,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
