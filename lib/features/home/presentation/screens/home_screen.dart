import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/config/app_flags.dart';
import '../../../../core/engine/models/game_plan_data.dart';
import '../../../../core/providers/astrology_provider.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/services/app_config_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_ad_banner.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../astrology/presentation/screens/numerology_screen.dart';
import '../../../astrology/presentation/screens/transit_center_screen.dart';
import '../../../kundli/presentation/screens/kundli_screen.dart';
import '../../../matching/presentation/screens/chart_comparison_screen.dart';
import '../../../profile/presentation/widgets/profile_switcher_modal.dart';
import '../widgets/daily_guidance_hero.dart';
import '../../../ai/presentation/widgets/ask_ai_sheet.dart';
import '../../../notifications/presentation/screens/notifications_inbox_screen.dart';
import '../../../notifications/providers/notifications_inbox_provider.dart';
import '../../../profile/presentation/screens/profile_screen.dart';
import '../widgets/daily_ai_reading_card.dart';
import '../widgets/live_choghadiya_card.dart';
import 'main_screen.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});
  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  final _askController = TextEditingController();
  @override
  void dispose() {
    _askController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final profile = ref.watch(activeProfileProvider);
    final plan = ref.watch(dailyGamePlanProvider);
    final remoteConfig = ref.watch(remoteAppConfigProvider).valueOrNull;
    final trimmedName = profile.name.trim();
    final hour = DateTime.now().hour;
    final greeting = hour < 12
        ? 'Good Morning'
        : hour < 17
        ? 'Good Afternoon'
        : 'Good Evening';
    return Material(
      color: AppColors.backgroundLight,
      child: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          color: AppColors.secondary,
          onRefresh: () async {
            HapticFeedback.lightImpact();
            return ref.refresh(dailyGamePlanProvider.future);
          },
          child: CustomScrollView(
            slivers: [
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
                sliver: SliverList(
                  delegate: SliverChildListDelegate([
                    AstroPrimaryHeader(
                      padding: EdgeInsets.zero,
                      eyebrow:
                          '$greeting · ${trimmedName.isEmpty ? 'AstroSaathi' : trimmedName}',
                      title: 'Today',
                      subtitle: '',
                      titleTrailing: AstroProfileSwitcher(
                        name: profile.relationship,
                        onTap: () => ProfileSwitcherModal.show(context),
                      ),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Consumer(
                            builder: (_, ref, _) {
                              final unread = ref
                                  .watch(notificationsInboxProvider)
                                  .unreadCount;
                              return Stack(
                                clipBehavior: Clip.none,
                                children: [
                                  IconButton(
                                    tooltip: 'Notifications',
                                    onPressed: () {
                                      HapticFeedback.selectionClick();
                                      Navigator.push(
                                        context,
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              const NotificationsInboxScreen(),
                                        ),
                                      );
                                    },
                                    icon: const Icon(
                                      Icons.notifications_none_rounded,
                                      color: AppColors.primaryLightMode,
                                    ),
                                    style: IconButton.styleFrom(
                                      backgroundColor: AppColors.surfaceLight,
                                      side: const BorderSide(
                                        color: AppColors.borderLight,
                                      ),
                                      minimumSize: const Size(44, 44),
                                    ),
                                  ),
                                  if (unread > 0)
                                    Positioned(
                                      right: -1,
                                      top: -1,
                                      child: IgnorePointer(
                                        child: Container(
                                          constraints: const BoxConstraints(
                                            minWidth: 18,
                                            minHeight: 18,
                                          ),
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 4,
                                          ),
                                          decoration: BoxDecoration(
                                            color: const Color(0xFFE53935),
                                            borderRadius: BorderRadius.circular(
                                              99,
                                            ),
                                            border: Border.all(
                                              color: Colors.white,
                                              width: 1.5,
                                            ),
                                          ),
                                          alignment: Alignment.center,
                                          child: Text(
                                            unread > 9 ? '9+' : '$unread',
                                            style: const TextStyle(
                                              color: Colors.white,
                                              fontSize: 10,
                                              fontWeight: FontWeight.w800,
                                              height: 1,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                ],
                              );
                            },
                          ),
                          const SizedBox(width: 8),
                          IconButton(
                            tooltip: 'Profile & Settings',
                            onPressed: () {
                              HapticFeedback.selectionClick();
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => const ProfileScreen(),
                                ),
                              );
                            },
                            icon: const Icon(
                              Icons.person_outline_rounded,
                              color: AppColors.primaryLightMode,
                            ),
                            style: IconButton.styleFrom(
                              backgroundColor: AppColors.softLavender,
                              side: const BorderSide(
                                color: AppColors.borderLight,
                              ),
                              minimumSize: const Size(44, 44),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    // Top-of-Home Inline AI Prompt Bar (1-second AI visibility)
                    InkWell(
                      borderRadius: BorderRadius.circular(28),
                      onTap: () {
                        HapticFeedback.lightImpact();
                        AskAiSheet.show(context);
                      },
                      child: Container(
                        padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
                        decoration: BoxDecoration(
                          color: AppColors.surfaceLight,
                          borderRadius: BorderRadius.circular(28),
                          border: Border.all(
                            color: AppColors.actionPurple.withValues(
                              alpha: 0.35,
                            ),
                            width: 1.2,
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: AppColors.actionPurple.withValues(
                                alpha: 0.08,
                              ),
                              blurRadius: 14,
                              offset: const Offset(0, 4),
                            ),
                          ],
                        ),
                        child: Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(7),
                              decoration: const BoxDecoration(
                                gradient: AppColors.purpleGradient,
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(
                                Icons.auto_awesome_rounded,
                                size: 16,
                                color: Colors.white,
                              ),
                            ),
                            const SizedBox(width: 10),
                            const Expanded(
                              child: Text(
                                'Ask AstroSaathi AI about today, career, love…',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 13,
                                  color: AppColors.textSecondaryLight,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.all(6),
                              decoration: const BoxDecoration(
                                color: AppColors.softLavender,
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(
                                Icons.mic_none_rounded,
                                size: 18,
                                color: AppColors.actionPurple,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    if (remoteConfig != null &&
                        _isVersionLower(
                          '1.0.0',
                          remoteConfig.minAppVersion,
                        )) ...[
                      _remoteBanner(
                        title:
                            'Update Available (${remoteConfig.minAppVersion})',
                        body:
                            'Please update AstroSaathi from Google Play Store to get the latest Vedic accuracy and fixes.',
                        bg: AppColors.errorSoft,
                        fg: AppColors.errorLight,
                        icon: Icons.system_update_rounded,
                      ),
                      const SizedBox(height: 12),
                    ],
                    if (remoteConfig != null &&
                        remoteConfig.maintenanceEnabled) ...[
                      _remoteBanner(
                        title: 'Scheduled Maintenance',
                        body: remoteConfig.maintenanceMessage.isNotEmpty
                            ? remoteConfig.maintenanceMessage
                            : 'Some online features may be briefly unavailable.',
                        bg: AppColors.warningSoft,
                        fg: AppColors.warningLight,
                        icon: Icons.construction_rounded,
                      ),
                      const SizedBox(height: 12),
                    ] else if (remoteConfig != null &&
                        remoteConfig.bannerEnabled &&
                        remoteConfig.bannerTitle.isNotEmpty) ...[
                      _remoteBanner(
                        title: remoteConfig.bannerTitle,
                        body: remoteConfig.bannerBody,
                        bg: AppColors.highlightSurface,
                        fg: AppColors.primaryLightMode,
                        icon: Icons.celebration_outlined,
                      ),
                      const SizedBox(height: 12),
                    ],
                    plan.when(
                      loading: () => const DailyGuidanceHeroSkeleton(),
                      error: (e, _) => SizedBox(
                        height: 180,
                        child: AstroErrorState(
                          message: 'Your daily insight could not be loaded.',
                          onRetry: () => ref.invalidate(dailyGamePlanProvider),
                        ),
                      ),
                      data: _dailyHero,
                    ),
                    const SizedBox(height: 16),
                    LiveChoghadiyaCard(cityName: profile.birthPlace),
                    const SizedBox(height: 12),
                    const DailyAiReadingCard(),
                    const SizedBox(height: 12),
                    const AstroAdBanner(slotId: 'home_mid'),
                    const SizedBox(height: 16),
                    plan.when(
                      loading: () => const SizedBox.shrink(),
                      error: (_, _) => const SizedBox.shrink(),
                      data: _focusAvoid,
                    ),
                    const SizedBox(height: 24),
                    AstroSectionHeader(
                      title: 'Daily recommendation',
                      action: 'Details',
                      onAction: () =>
                          ref.read(mainNavIndexProvider.notifier).state = 1,
                    ),
                    const SizedBox(height: 10),
                    ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 84),
                      child: plan.when(
                        loading: () => Row(
                          children: List.generate(
                            2,
                            (index) => Expanded(
                              child: Container(
                                height: 84,
                                margin: EdgeInsets.only(
                                  right: index == 0 ? 9 : 0,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.secondaryBackground,
                                  borderRadius: BorderRadius.circular(18),
                                ),
                              ),
                            ),
                          ),
                        ),
                        error: (_, _) => const SizedBox.shrink(),
                        data: (p) => SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: IntrinsicHeight(
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                _recommendation(
                                  'Clarity',
                                  '${p.dayScore.round()}%',
                                ),
                                _recommendation(
                                  'Best Time',
                                  '${p.bestWindow.start}–${p.bestWindow.end}',
                                ),
                                if (p.doList.isNotEmpty)
                                  _recommendation('Focus', p.doList.first),
                                if (p.practicalAction?.trim().isNotEmpty ??
                                    false)
                                  _recommendation(
                                    'Action',
                                    p.practicalAction!.trim(),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                    if (!kV1FreeLaunch) ...[
                      const SizedBox(height: 26),
                      const AstroSectionHeader(title: 'Ask AstroSaathi'),
                      const SizedBox(height: 10),
                      AstroInput(
                        controller: _askController,
                        hintText: 'Ask AstroSaathi anything…',
                        suffixIcon: Padding(
                          padding: const EdgeInsets.all(5),
                          child: IconButton(
                            onPressed: _openAsk,
                            icon: const Icon(
                              Icons.arrow_upward_rounded,
                              color: Colors.white,
                            ),
                            style: IconButton.styleFrom(
                              backgroundColor: AppColors.actionPurple,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: _homePrompts(profile.focusAreas)
                            .map(
                              (q) => ActionChip(
                                label: Text(q),
                                onPressed: () {
                                  _askController.text = q;
                                  _openAsk();
                                },
                                backgroundColor: AppColors.surfaceLight,
                                side: const BorderSide(
                                  color: AppColors.borderLight,
                                ),
                                labelStyle: const TextStyle(
                                  fontSize: 11.5,
                                  color: AppColors.textSecondaryLight,
                                ),
                              ),
                            )
                            .toList(),
                      ),
                    ],
                    const SizedBox(height: 26),
                    const AstroSectionHeader(title: 'Planetary detail'),
                    const SizedBox(height: 10),
                    plan.when(
                      loading: () => const SizedBox(
                        height: 120,
                        child: AstroLoadingState(
                          label: 'Reading today’s transits…',
                        ),
                      ),
                      error: (_, _) => const AstroEmptyState(
                        title: 'Planetary detail unavailable',
                        subtitle:
                            'Your daily guidance remains available above.',
                      ),
                      data: _planetaryDetail,
                    ),
                    const SizedBox(height: 26),
                    const AstroSectionHeader(title: 'Quick tools'),
                    const SizedBox(height: 10),
                    _quickTools(),
                    const SizedBox(height: 26),
                    AstroSectionHeader(
                      title: 'Reports for you',
                      action: 'See all',
                      onAction: () =>
                          ref.read(mainNavIndexProvider.notifier).state = 3,
                    ),
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 118,
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        children:
                            [
                                  'Love & Marriage',
                                  'Career',
                                  'Money',
                                  'Health & Self',
                                  'Yearly Forecast',
                                ]
                                .map(
                                  (title) => Container(
                                    width: 145,
                                    margin: const EdgeInsets.only(right: 10),
                                    child: AstroReportCard(
                                      title: title,
                                      onTap: () =>
                                          ref
                                                  .read(
                                                    mainNavIndexProvider
                                                        .notifier,
                                                  )
                                                  .state =
                                              3,
                                    ),
                                  ),
                                )
                                .toList(),
                      ),
                    ),
                  ]),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _openAsk() => ref.read(mainNavIndexProvider.notifier).state = 2;

  bool _isVersionLower(String current, String minimum) {
    List<int> parse(String v) => v
        .split('.')
        .map((p) => int.tryParse(p.replaceAll(RegExp(r'[^\d]'), '')) ?? 0)
        .toList();
    final c = parse(current);
    final m = parse(minimum);
    for (var i = 0; i < 3; i++) {
      final cv = i < c.length ? c[i] : 0;
      final mv = i < m.length ? m[i] : 0;
      if (cv < mv) return true;
      if (cv > mv) return false;
    }
    return false;
  }

  Widget _remoteBanner({
    required String title,
    required String body,
    required Color bg,
    required Color fg,
    required IconData icon,
  }) => Container(
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: bg,
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: fg.withValues(alpha: 0.25)),
    ),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 20, color: fg),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: GoogleFonts.inter(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimaryLight,
                ),
              ),
              if (body.trim().isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(
                  body.trim(),
                  style: GoogleFonts.inter(
                    fontSize: 12.5,
                    height: 1.38,
                    color: AppColors.textSecondaryOnTint,
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    ),
  );

  List<String> _homePrompts(List<String> focusAreas) {
    const prompts = <String, String>{
      'Love & Relationships': 'How can I strengthen relationships?',
      'Marriage': 'What should I know about marriage?',
      'Career': 'How is my career period?',
      'Money & Wealth': 'What is my money focus?',
      'Health & Wellness': 'What supports my wellbeing?',
      'Family': 'What is the family theme today?',
      'Education': 'What supports learning today?',
      'Business': 'What should I prioritize in business?',
      'Spiritual Growth': 'What supports spiritual growth?',
      'Life Purpose': 'What guides my life purpose?',
      'Personal Growth': 'Where can I grow today?',
      'Timing & Decisions': 'What timing supports decisions?',
    };
    final values =
        focusAreas.map((area) => prompts[area]).whereType<String>().toList()
          ..addAll(const [
            'What should I focus on today?',
            'How is the current transit affecting me?',
          ]);
    return values.toSet().take(3).toList();
  }

  Widget _dailyHero(GamePlanData plan) {
    final score = (plan.dayScore <= 1 ? plan.dayScore * 100 : plan.dayScore)
        .round()
        .clamp(0, 100);
    final practicalAction = plan.practicalAction?.trim();
    final interpretation = plan.vedicInterpretation?.trim();
    final insight = practicalAction?.isNotEmpty == true
        ? practicalAction
        : interpretation?.isNotEmpty == true
        ? interpretation
        : null;
    final windowStart = plan.bestWindow.start.trim();
    final windowEnd = plan.bestWindow.end.trim();

    return DailyGuidanceHero(
      date: DateTime.now(),
      insight: insight,
      clarityPercent: plan.dayScore.isFinite ? score : null,
      bestWindowStart: windowStart.isEmpty ? null : windowStart,
      bestWindowEnd: windowEnd.isEmpty ? null : windowEnd,
      focus: plan.doList.isEmpty ? null : plan.doList.first,
      onGuidanceTap: () => ref.read(mainNavIndexProvider.notifier).state = 1,
    );
  }

  Widget _focusAvoid(GamePlanData plan) {
    final focus = plan.doList.isEmpty
        ? ['Creativity', 'Important conversations', 'Planning']
        : plan.doList.take(3).toList();
    final avoid = plan.avoidList.isEmpty
        ? ['Impulsive decisions', 'Overthinking', 'Arguments']
        : plan.avoidList.take(3).toList();
    return AstroCard(
      padding: EdgeInsets.zero,
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(child: _miniList('FOCUS', focus, AppColors.successLight)),
            Container(width: 1, color: AppColors.softLavender),
            Expanded(child: _miniList('AVOID', avoid, AppColors.warningLight)),
          ],
        ),
      ),
    );
  }

  Widget _planetaryDetail(GamePlanData plan) => AstroInsightCard(
    padding: const EdgeInsets.all(18),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const AstroGlyphIcon(
              glyph: '☉',
              size: 50,
              emphasized: true,
              semanticLabel: 'Planetary influence',
            ),
            const SizedBox(width: 13),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    plan.planetFactor ?? 'Current planetary influence',
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w600,
                      color: AppColors.primaryLightMode,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    plan.transitFactor ??
                        plan.vedicInterpretation ??
                        'Open Calendar to explore today’s active transit pattern.',
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12.5,
                      height: 1.45,
                      color: AppColors.textSecondaryLight,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Align(
          alignment: Alignment.centerRight,
          child: TextButton.icon(
            onPressed: () => ref.read(mainNavIndexProvider.notifier).state = 1,
            icon: const Icon(Icons.arrow_forward_rounded, size: 16),
            label: const Text('Explore in Calendar'),
          ),
        ),
      ],
    ),
  );

  Widget _miniList(String title, List<String> items, Color color) => Padding(
    padding: const EdgeInsets.all(16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w600,
            letterSpacing: .6,
            color: color,
          ),
        ),
        const SizedBox(height: 8),
        ...items.map(
          (e) => Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('• ', style: TextStyle(color: color)),
                Expanded(
                  child: Text(
                    e,
                    style: const TextStyle(
                      fontSize: 12.5,
                      color: AppColors.textPrimaryLight,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
  Widget _recommendation(String label, String value) => Container(
    constraints: const BoxConstraints(minWidth: 124, maxWidth: 176),
    margin: const EdgeInsets.only(right: 10),
    child: AstroCard(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            label.toUpperCase(),
            maxLines: 1,
            style: GoogleFonts.inter(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              letterSpacing: 0.4,
              color: AppColors.textSecondaryLight,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            value,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: GoogleFonts.inter(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.primaryLightMode,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    ),
  );

  Widget _quickTools() {
    final tools = <(IconData, String, VoidCallback)>[
      (
        Icons.wb_sunny_outlined,
        'Kundli',
        () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => const KundliScreen()),
        ),
      ),
      (
        Icons.favorite_border_rounded,
        'Compatibility',
        () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => const ChartComparisonScreen()),
        ),
      ),
      (
        Icons.filter_7_rounded,
        'Numerology',
        () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => const NumerologyScreen()),
        ),
      ),
      (
        Icons.calendar_month_outlined,
        'Calendar',
        () => ref.read(mainNavIndexProvider.notifier).state = 1,
      ),
      (
        Icons.public_rounded,
        'Transits',
        () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => const TransitCenterScreen()),
        ),
      ),
      (
        Icons.description_outlined,
        'Reports',
        () => ref.read(mainNavIndexProvider.notifier).state = 3,
      ),
    ];
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: tools.length,
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 3,
        mainAxisSpacing: 10,
        crossAxisSpacing: 10,
        mainAxisExtent: 92,
      ),
      itemBuilder: (_, i) {
        final item = tools[i];
        return AstroCard(
          onTap: item.$3,
          padding: const EdgeInsets.all(10),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(item.$1, color: AppColors.secondary, size: 24),
              const SizedBox(height: 7),
              Text(
                item.$2,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
