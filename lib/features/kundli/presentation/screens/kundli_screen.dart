import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/glass_card.dart';
import '../../../../core/widgets/responsive_layout.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../../core/theme/utils/responsive.dart';
import '../../../../core/providers/astrology_provider.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/services/share_card_service.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../astrology/presentation/screens/chart_patterns_screen.dart';
import '../../../astrology/presentation/widgets/birth_chart_card.dart';
import '../../../profile/presentation/widgets/profile_switcher_modal.dart';
import 'new_kundli_input_screen.dart';

/// Provider for selected kundli tab index
final kundliTabProvider = StateProvider<int>((ref) => 0);

class KundliScreen extends ConsumerWidget {
  const KundliScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context, ref);
    final chartAsync = ref.watch(birthChartProvider);
    final activeProfile = ref.watch(activeProfileProvider);
    final selectedTab = ref.watch(kundliTabProvider);

    final tabs = [
      l10n.tabOverview,
      'Chart',
      l10n.tabPlanets,
      l10n.tabHouses,
      l10n.tabDasha,
      'Elements',
      l10n.tabYogas,
      l10n.tabRemedies,
    ];

    final isLight = Theme.of(context).brightness == Brightness.light;

    return Scaffold(
      backgroundColor: Colors.transparent,
      body: Container(
        decoration: BoxDecoration(
          color: isLight ? Theme.of(context).scaffoldBackgroundColor : null,
          gradient: isLight ? null : AppColors.cosmicRadialGradient,
        ),
        child: SafeArea(
          bottom: true,
          child: ResponsiveLayout(
            child: Column(
              children: [
                // ── Header ─────────────────────────────────
                _buildHeader(context, ref, activeProfile, l10n),

                // ── Tab Selector ───────────────────────────
                _buildTabSelector(context, ref, tabs, selectedTab),

                // ── Content ────────────────────────────────
                Expanded(
                  child: !ref.watch(hasBirthProfileProvider)
                      ? Center(
                          child: Padding(
                            padding: const EdgeInsets.all(24),
                            child: GlassCard(
                              padding: const EdgeInsets.all(24),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.account_circle_outlined,
                                    size: 56,
                                    color: AppColors.primary,
                                  ),
                                  const SizedBox(height: 16),
                                  Text(
                                    'Birth Details Required',
                                    style: GoogleFonts.inter(
                                      fontSize: 20,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.textPrimaryLight,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  Text(
                                    'Please set up your exact Date of Birth, Time, and Birthplace to generate your Vedic Kundli.',
                                    textAlign: TextAlign.center,
                                    style: GoogleFonts.inter(
                                      fontSize: 14,
                                      color: AppColors.getTextSecondary(
                                        context,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 20),
                                  ElevatedButton.icon(
                                    onPressed: () {
                                      Navigator.push(
                                        context,
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              const NewKundliInputScreen(),
                                        ),
                                      );
                                    },
                                    icon: const Icon(
                                      Icons.add_circle_outline_rounded,
                                      color: Colors.white,
                                    ),
                                    label: const Text(
                                      'Open Profile Setup',
                                      style: TextStyle(
                                        color: Colors.white,
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: AppColors.primary,
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 24,
                                        vertical: 12,
                                      ),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(14),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        )
                      : chartAsync.when(
                          loading: () => const Padding(
                            padding: EdgeInsets.all(20),
                            child: AstroLoadingState(
                              label: 'Calculating your birth chart…',
                            ),
                          ),
                          error: (error, stack) => AstroErrorState(
                            message:
                                'We could not calculate your chart. Please check your birth details and try again.',
                            onRetry: () => ref.invalidate(birthChartProvider),
                          ),
                          data: (chartData) => _buildTabContent(
                            context,
                            ref,
                            selectedTab,
                            chartData,
                            l10n,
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

  Widget _buildHeader(
    BuildContext context,
    WidgetRef ref,
    BirthProfileData profile,
    AppLocalizations l10n,
  ) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 8),
      child: Row(
        children: [
          if (Navigator.canPop(context)) ...[
            IconButton(
              tooltip: 'Back',
              onPressed: () => Navigator.maybePop(context),
              icon: const Icon(
                Icons.chevron_left_rounded,
                color: AppColors.primaryLightMode,
              ),
              style: IconButton.styleFrom(
                backgroundColor: AppColors.surfaceLight,
                minimumSize: const Size(48, 48),
              ),
            ),
            const SizedBox(width: 8),
          ],
          CircleAvatar(
            radius: 23,
            backgroundColor: AppColors.highlightSurface,
            child: Text(
              profile.name.isNotEmpty ? profile.name[0].toUpperCase() : '✦',
              style: GoogleFonts.playfairDisplay(
                fontSize: 20,
                fontWeight: FontWeight.w700,
                color: AppColors.primaryLightMode,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  l10n.kundliTitle,
                  style: GoogleFonts.playfairDisplay(
                    fontSize: 23,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryLightMode,
                  ),
                ),
                Text(
                  profile.name.isNotEmpty
                      ? 'Your complete Vedic birth chart · ${profile.name}'
                      : 'Your complete Vedic birth chart',
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    color: AppColors.getTextSecondary(context),
                  ),
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Share Kundli summary',
            onPressed: () {
              final chart = ref.read(birthChartProvider).valueOrNull;
              final rashi = (chart?['rashi'] as Map?)?['name']?.toString();
              final lagna = chart?['ascendant']?.toString();
              final nak = (chart?['nakshatra'] as Map?)?['name']?.toString();
              ShareCardService.shareKundliSummary(
                name: profile.name.isEmpty ? 'AstroSaathi User' : profile.name,
                dob: profile.dob,
                birthTime: profile.birthTimeUnknown
                    ? 'Time unknown'
                    : profile.birthTime,
                birthPlace: profile.birthPlace,
                moonSign: rashi,
                ascendant: lagna,
                nakshatra: nak,
              );
            },
            icon: const Icon(
              Icons.share_outlined,
              size: 20,
              color: AppColors.primaryLightMode,
            ),
            style: IconButton.styleFrom(
              minimumSize: const Size(44, 44),
            ),
          ),
          InkWell(
            onTap: () => ProfileSwitcherModal.show(context),
            borderRadius: BorderRadius.circular(16),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: AppColors.getSurfaceElevated(context),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: AppColors.getBorder(context),
                  width: 0.8,
                ),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.swap_vert_rounded,
                    size: 14,
                    color: AppColors.getPrimary(context),
                  ),
                  const SizedBox(width: 4),
                  Text(
                    'Switch',
                    style: GoogleFonts.inter(
                      fontSize: 11.5,
                      fontWeight: FontWeight.bold,
                      color: AppColors.getPrimary(context),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    ).animate().fadeIn(duration: 400.ms);
  }

  Widget _buildTabSelector(
    BuildContext context,
    WidgetRef ref,
    List<String> tabs,
    int selectedTab,
  ) {
    final isLight = Theme.of(context).brightness == Brightness.light;
    return Container(
      height: 44,
      margin: const EdgeInsets.symmetric(vertical: 8),
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 20),
        physics: const BouncingScrollPhysics(),
        itemCount: tabs.length,
        itemBuilder: (context, index) {
          final isActive = selectedTab == index;
          return GestureDetector(
            onTap: () => ref.read(kundliTabProvider.notifier).state = index,
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 250),
              curve: Curves.easeOutCubic,
              margin: const EdgeInsets.only(right: 8),
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
              decoration: BoxDecoration(
                color: isActive
                    ? AppColors.primary.withValues(alpha: 0.15)
                    : (isLight
                          ? AppColors.surfaceSecondaryLight
                          : AppColors.glassSurface),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                  color: isActive
                      ? AppColors.primary.withValues(alpha: 0.5)
                      : AppColors.getGlassBorder(context),
                  width: isActive ? 1 : 0.5,
                ),
              ),
              child: Text(
                tabs[index],
                style: GoogleFonts.inter(
                  fontSize: 13,
                  fontWeight: isActive ? FontWeight.w700 : FontWeight.w500,
                  color: isActive
                      ? AppColors.primary
                      : AppColors.getTextSecondary(context),
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _buildTabContent(
    BuildContext context,
    WidgetRef ref,
    int tab,
    Map<String, dynamic> chartData,
    AppLocalizations l10n,
  ) {
    switch (tab) {
      case 0:
        return _buildOverviewTab(context, chartData, l10n);
      case 1:
        return _buildChartTab(context);
      case 2:
        return _buildPlanetsTab(context, chartData, l10n);
      case 3:
        return _buildHousesTab(context, chartData, l10n);
      case 4:
        return _buildDashaTab(context, chartData, l10n);
      case 5:
        return _buildElementsTab(context, chartData);
      case 6:
        return _buildYogasTab(context, chartData, l10n);
      case 7:
        return _buildRemediesTab(context, chartData, l10n);
      default:
        return _buildOverviewTab(context, chartData, l10n);
    }
  }

  Widget _buildChartTab(BuildContext context) => ListView(
    physics: const BouncingScrollPhysics(),
    padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
    children: [
      const AstroPageIntro(
        tag: 'Vedic chart',
        title: 'Your birth chart',
        subtitle:
            'Select a house or planet to explore the placements already calculated for this profile.',
        icon: Icons.grid_view_rounded,
      ),
      const SizedBox(height: 16),
      const RepaintBoundary(child: BirthChartCard())
          .animate()
          .fadeIn(duration: 320.ms)
          .scale(
            begin: const Offset(.97, .97),
            end: const Offset(1, 1),
            duration: 360.ms,
            curve: Curves.easeOutCubic,
          ),
      const SizedBox(height: 14),
      AstroSecondaryButton(
        label: 'Explore current chart & patterns',
        icon: Icons.hub_outlined,
        onPressed: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => const CurrentChartScreen()),
        ),
      ),
    ],
  );

  Widget _buildElementsTab(
    BuildContext context,
    Map<String, dynamic> chartData,
  ) {
    final raw = chartData['elements'];
    if (raw is! Map || raw.isEmpty) {
      return const Padding(
        padding: EdgeInsets.all(32),
        child: AstroEmptyState(
          icon: Icons.donut_large_rounded,
          title: 'Element analytics are not available yet',
          subtitle:
              'This section will use your chart engine’s element data when it is available—no estimated values are shown.',
        ),
      );
    }

    final entries = raw.entries
        .where((entry) => entry.value is num)
        .toList(growable: false);
    final maximum = entries.fold<double>(
      0,
      (value, entry) => (entry.value as num).toDouble() > value
          ? (entry.value as num).toDouble()
          : value,
    );
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
      itemCount: entries.length,
      separatorBuilder: (_, _) => const SizedBox(height: 10),
      itemBuilder: (context, index) {
        final entry = entries[index];
        final value = (entry.value as num).toDouble();
        return AstroCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const AstroGlyphIcon(glyph: '✦', size: 38),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      entry.key.toString(),
                      style: GoogleFonts.inter(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimaryLight,
                      ),
                    ),
                  ),
                  Text(
                    value.toStringAsFixed(
                      value == value.roundToDouble() ? 0 : 1,
                    ),
                    style: GoogleFonts.inter(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primaryLightMode,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: maximum == 0 ? 0 : value / maximum),
                duration: const Duration(milliseconds: 420),
                curve: Curves.easeOutCubic,
                builder: (_, progress, _) => LinearProgressIndicator(
                  value: progress,
                  minHeight: 7,
                  borderRadius: BorderRadius.circular(8),
                  backgroundColor: AppColors.secondaryBackground,
                  color: AppColors.secondary,
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  // ── Overview Tab ──────────────────────────────────
  Widget _buildOverviewTab(
    BuildContext context,
    Map<String, dynamic> chartData,
    AppLocalizations l10n,
  ) {
    final planets = (chartData['planets'] as List<dynamic>?) ?? [];

    return CustomScrollView(
      physics: const BouncingScrollPhysics(),
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _buildKeyPlacements(context, chartData, planets),
                const SizedBox(height: 16),
                // Birth Chart Visual
                const BirthChartCard(),
                const SizedBox(height: 16),

                // Ascendant Summary Card
                _buildAscendantCard(
                  context,
                  chartData,
                ).animate().fadeIn(delay: 100.ms),
                const SizedBox(height: 16),

                // Key Planets Summary
                Text(
                  '${l10n.tabPlanets} ${l10n.tabOverview}',
                  style: GoogleFonts.inter(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: AppColors.getTextPrimary(context),
                  ),
                ),
                const SizedBox(height: 12),

                ...planets.take(5).toList().asMap().entries.map((entry) {
                  final index = entry.key;
                  final planet = entry.value as Map<String, dynamic>;
                  return _buildPlanetSummaryCard(planet, l10n, index);
                }),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildKeyPlacements(
    BuildContext context,
    Map<String, dynamic> chartData,
    List<dynamic> planets,
  ) {
    Map<String, dynamic>? planet(String name) {
      for (final item in planets) {
        if (item is Map<String, dynamic> &&
            (item['name'] as String?)?.toLowerCase() == name.toLowerCase()) {
          return item;
        }
      }
      return null;
    }

    final sun = planet('Sun');
    final moon = planet('Moon');
    final placements = <(String, String, String)>[
      ('Ascendant', 'ASC', chartData['ascendant']?.toString() ?? '—'),
      (
        'Moon sign',
        AstroSymbols.planet('Moon'),
        moon?['sign']?.toString() ?? '—',
      ),
      ('Sun sign', AstroSymbols.planet('Sun'), sun?['sign']?.toString() ?? '—'),
      ('Nakshatra', '✦', moon?['nakshatra']?.toString() ?? '—'),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final width = (constraints.maxWidth - 12) / 2;
        return Wrap(
          spacing: 12,
          runSpacing: 12,
          children: placements
              .map(
                (item) => SizedBox(
                  width: width,
                  child: AstroCard(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        AstroGlyphIcon(
                          glyph: item.$2,
                          size: 36,
                          semanticLabel: item.$1,
                        ),
                        const SizedBox(height: 10),
                        Text(
                          item.$1,
                          style: GoogleFonts.inter(
                            fontSize: 11,
                            color: AppColors.textSecondaryLight,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          item.$3,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: GoogleFonts.inter(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimaryLight,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              )
              .toList(),
        );
      },
    ).animate().fadeIn(duration: 260.ms).slideY(begin: .04, end: 0);
  }

  Widget _buildAscendantCard(
    BuildContext context,
    Map<String, dynamic> chartData,
  ) {
    final ascendant = chartData['ascendant'] as String? ?? 'Not available';
    final ascendantLord = chartData['ascendantLord'] as String? ?? '—';

    return GlassCard(
      borderRadius: 20,
      glowColor: AppColors.goldGlow,
      padding: const EdgeInsets.all(20),
      child: Row(
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: AppColors.goldSubtleGradient,
              border: Border.all(
                color: AppColors.primary.withValues(alpha: 0.4),
              ),
            ),
            child: Center(
              child: Text(
                AstroSymbols.zodiac(ascendant),
                style: GoogleFonts.notoSansSymbols2(
                  fontSize: 24,
                  color: AppColors.primaryLightMode,
                ),
              ),
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Ascendant / Lagna',
                  style: GoogleFonts.inter(
                    fontSize: 11,
                    color: AppColors.getTextMuted(context),
                    fontWeight: FontWeight.w600,
                    letterSpacing: 0.5,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '$ascendant Rising',
                  style: GoogleFonts.inter(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: AppColors.getTextPrimary(context),
                  ),
                ),
                Text(
                  'Lord: $ascendantLord',
                  style: GoogleFonts.inter(
                    fontSize: 13,
                    color: AppColors.getTextSecondary(context),
                  ),
                ),
              ],
            ),
          ),
          const Icon(Icons.auto_awesome, color: AppColors.primary, size: 20),
        ],
      ),
    );
  }

  // ── Progressive Disclosure Planet Card ─────────────
  Widget _buildPlanetSummaryCard(
    Map<String, dynamic> planet,
    AppLocalizations l10n,
    int index,
  ) {
    final name = planet['name'] as String? ?? 'Planet';
    final house = planet['house'] as int? ?? 1;
    final sign = planet['sign'] as String? ?? 'Aries';
    final degree = planet['degree'] as num? ?? 0;
    final nakshatra = planet['nakshatra'] as String? ?? '';
    final retrograde = planet['retrograde'] as bool? ?? false;
    final strength = planet['strength'] as String? ?? 'Moderate';
    final meaning =
        planet['meaning'] as String? ??
        'This planet influences your life path.';

    return _ProgressiveDisclosureCard(
      leadingGlyph: AstroSymbols.planet(name),
      title: '$name • ${house}th House',
      badge: strength,
      badgeColor: strength == 'Strong'
          ? AppColors.success
          : (strength == 'Weak' ? AppColors.warning : AppColors.tertiary),
      subtitle:
          '$sign ${retrograde ? '℞' : ''} · ${degree.toStringAsFixed(1)}°',
      meaningText: meaning,
      technicalDetails: nakshatra.isNotEmpty
          ? 'Nakshatra: $nakshatra • Degree: ${degree.toStringAsFixed(2)}° • Strength: $strength'
          : 'Degree: ${degree.toStringAsFixed(2)}° • Strength: $strength',
      whatThisMeansLabel: l10n.whatThisMeans,
      viewDetailsLabel: l10n.viewTechnicalDetails,
      index: index,
    );
  }

  // ── Planets Tab ───────────────────────────────────
  Widget _buildPlanetsTab(
    BuildContext context,
    Map<String, dynamic> chartData,
    AppLocalizations l10n,
  ) {
    final planets = (chartData['planets'] as List<dynamic>?) ?? [];
    if (planets.isEmpty) {
      return const Padding(
        padding: EdgeInsets.all(32),
        child: AstroEmptyState(
          icon: Icons.blur_circular_rounded,
          title: 'Planet placements are not available',
          subtitle:
              'Calculated planet cards will appear when the chart provider returns placement data.',
        ),
      );
    }
    final cols = context.responsive(mobile: 1, tablet: 2, desktop: 2);

    if (cols > 1) {
      return GridView.builder(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
        physics: const BouncingScrollPhysics(),
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: cols,
          crossAxisSpacing: 12,
          mainAxisSpacing: 12,
          mainAxisExtent: 190,
        ),
        itemCount: planets.length,
        itemBuilder: (context, index) {
          final planet = planets[index] as Map<String, dynamic>;
          return _buildPlanetSummaryCard(planet, l10n, index);
        },
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
      physics: const BouncingScrollPhysics(),
      itemCount: planets.length,
      itemBuilder: (context, index) {
        final planet = planets[index] as Map<String, dynamic>;
        return _buildPlanetSummaryCard(planet, l10n, index);
      },
    );
  }

  // ── Houses Tab ────────────────────────────────────
  Widget _buildHousesTab(
    BuildContext context,
    Map<String, dynamic> chartData,
    AppLocalizations l10n,
  ) {
    final houses = (chartData['houses'] as List<dynamic>?) ?? [];
    if (houses.isEmpty) {
      return const Padding(
        padding: EdgeInsets.all(32),
        child: AstroEmptyState(
          icon: Icons.home_work_outlined,
          title: 'House details are not available',
          subtitle:
              'Signs, rulers and resident planets will appear when the chart provider returns house data.',
        ),
      );
    }
    final cols = context.responsive(mobile: 1, tablet: 2, desktop: 2);

    if (cols > 1) {
      return GridView.builder(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
        physics: const BouncingScrollPhysics(),
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: cols,
          crossAxisSpacing: 12,
          mainAxisSpacing: 12,
          mainAxisExtent: 190,
        ),
        itemCount: houses.length,
        itemBuilder: (context, index) {
          final house = houses[index] as Map<String, dynamic>;
          final houseNum = house['number'] as int? ?? (index + 1);
          final sign = house['sign'] as String? ?? 'Aries';
          final lord = house['lord'] as String? ?? '';
          final planets = (house['planets'] as List<dynamic>?) ?? [];
          final meaning =
              house['meaning'] as String? ??
              'This house governs aspects of your life.';

          return _ProgressiveDisclosureCard(
            leadingGlyph: '$houseNum',
            title: 'House $houseNum • $sign',
            badge: planets.isNotEmpty
                ? '${planets.length} Planet${planets.length > 1 ? 's' : ''}'
                : 'Empty',
            badgeColor: planets.isNotEmpty
                ? AppColors.success
                : AppColors.getTextMuted(context),
            subtitle:
                'Lord: $lord${planets.isNotEmpty ? ' • ${planets.join(", ")}' : ''}',
            meaningText: meaning,
            technicalDetails:
                'Sign: $sign • Lord: $lord • Planets: ${planets.isNotEmpty ? planets.join(", ") : "None"}',
            whatThisMeansLabel: l10n.whatThisMeans,
            viewDetailsLabel: l10n.viewTechnicalDetails,
            index: index,
          );
        },
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
      physics: const BouncingScrollPhysics(),
      itemCount: houses.length,
      itemBuilder: (context, index) {
        final house = houses[index] as Map<String, dynamic>;
        final houseNum = house['number'] as int? ?? (index + 1);
        final sign = house['sign'] as String? ?? 'Aries';
        final lord = house['lord'] as String? ?? '';
        final planets = (house['planets'] as List<dynamic>?) ?? [];
        final meaning =
            house['meaning'] as String? ??
            'This house governs aspects of your life.';

        return _ProgressiveDisclosureCard(
          leadingGlyph: '$houseNum',
          title: 'House $houseNum • $sign',
          badge: planets.isNotEmpty
              ? '${planets.length} Planet${planets.length > 1 ? 's' : ''}'
              : 'Empty',
          badgeColor: planets.isNotEmpty
              ? AppColors.success
              : AppColors.getTextMuted(context),
          subtitle:
              'Lord: $lord${planets.isNotEmpty ? ' • ${planets.join(", ")}' : ''}',
          meaningText: meaning,
          technicalDetails:
              'Sign: $sign • Lord: $lord • Planets: ${planets.isNotEmpty ? planets.join(", ") : "None"}',
          whatThisMeansLabel: l10n.whatThisMeans,
          viewDetailsLabel: l10n.viewTechnicalDetails,
          index: index,
        );
      },
    );
  }

  // ── Dasha Tab ─────────────────────────────────────
  Widget _buildDashaTab(
    BuildContext context,
    Map<String, dynamic> chartData,
    AppLocalizations l10n,
  ) {
    final dasha = (chartData['dasha'] as Map<String, dynamic>?) ?? {};
    if (dasha.isEmpty) {
      return const Padding(
        padding: EdgeInsets.all(32),
        child: AstroEmptyState(
          icon: Icons.timeline_rounded,
          title: 'Dasha timeline is not available',
          subtitle:
              'Mahadasha and Antardasha periods will appear when calculated data is available for this profile.',
        ),
      );
    }
    final mahadasha = dasha['mahadasha'] as String? ?? '—';
    final antardasha = dasha['antardasha'] as String? ?? '—';
    final startDate = dasha['startDate'] as String? ?? '';
    final endDate = dasha['endDate'] as String? ?? '';
    final progress = (dasha['progress'] as num?)?.toDouble() ?? 0;
    final meaning =
        dasha['meaning'] as String? ??
        'No interpretation is available for this period.';

    return CustomScrollView(
      physics: const BouncingScrollPhysics(),
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Current Dasha Card
                GlassCard(
                  borderRadius: 20,
                  glowColor: AppColors.purpleGlow,
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 8,
                            height: 8,
                            decoration: const BoxDecoration(
                              color: AppColors.secondary,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            l10n.currentPeriod.toUpperCase(),
                            style: GoogleFonts.inter(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: AppColors.secondary,
                              letterSpacing: 1,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),
                      Text(
                        '$mahadasha Mahadasha',
                        style: GoogleFonts.inter(
                          fontSize: 22,
                          fontWeight: FontWeight.w700,
                          color: AppColors.getTextPrimary(context),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '$antardasha Antardasha',
                        style: GoogleFonts.inter(
                          fontSize: 15,
                          color: AppColors.getTextSecondary(context),
                        ),
                      ),
                      if (startDate.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          '$startDate → $endDate',
                          style: GoogleFonts.inter(
                            fontSize: 12,
                            color: AppColors.getTextMuted(context),
                          ),
                        ),
                      ],
                      const SizedBox(height: 16),

                      // Progress Bar
                      ClipRRect(
                        borderRadius: BorderRadius.circular(6),
                        child: LinearProgressIndicator(
                          value: progress,
                          backgroundColor:
                              Theme.of(context).brightness == Brightness.light
                              ? AppColors.surfaceSecondaryLight
                              : AppColors.surfaceHighlightDark,
                          color: AppColors.secondary,
                          minHeight: 8,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        '${(progress * 100).toInt()}% Complete',
                        style: GoogleFonts.inter(
                          fontSize: 12,
                          color: AppColors.getTextMuted(context),
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Meaning
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppColors.secondary.withValues(alpha: 0.08),
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: AppColors.secondary.withValues(alpha: 0.2),
                          ),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Icon(
                              Icons.auto_awesome,
                              color: AppColors.secondary,
                              size: 16,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                meaning,
                                style: GoogleFonts.inter(
                                  fontSize: 13,
                                  color: AppColors.getTextSecondary(context),
                                  height: 1.5,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ).animate().fadeIn(duration: 400.ms),
                const SizedBox(height: 16),

                // Interactive Dasha Tree
                for (final period
                    in (dasha['timeline'] as List<dynamic>? ?? []))
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    selected: period['planet'] == mahadasha,
                    title: Text('${period['planet']} Mahadasha'),
                    subtitle: Text(
                      '${period['startDate']} → ${period['endDate']}',
                    ),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  // ── Yogas Tab ─────────────────────────────────────
  Widget _buildYogasTab(
    BuildContext context,
    Map<String, dynamic> chartData,
    AppLocalizations l10n,
  ) {
    final yogas = (chartData['yogas'] as List<dynamic>?) ?? [];
    final doshas = (chartData['doshas'] as List<dynamic>?) ?? [];

    final allItems = [
      ...yogas.map((y) => {'type': 'yoga', 'data': y}),
      ...doshas.map((d) => {'type': 'dosha', 'data': d}),
    ];

    if (allItems.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(40),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(
                Icons.auto_awesome,
                color: AppColors.primary,
                size: 48,
              ),
              const SizedBox(height: 16),
              Text(
                'Yoga & Dosha analysis will appear here',
                style: GoogleFonts.inter(
                  fontSize: 16,
                  color: AppColors.getTextSecondary(context),
                ),
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
      physics: const BouncingScrollPhysics(),
      itemCount: allItems.length,
      itemBuilder: (context, index) {
        final item = allItems[index];
        final isYoga = item['type'] == 'yoga';
        final data = item['data'] as Map<String, dynamic>;
        final name = data['name'] as String? ?? (isYoga ? 'Yoga' : 'Dosha');
        final description = data['description'] as String? ?? '';
        final present = data['present'] as bool? ?? false;

        return Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: GlassCard(
            borderRadius: 18,
            padding: const EdgeInsets.all(16),
            borderColor: present
                ? (isYoga
                      ? AppColors.success.withValues(alpha: 0.4)
                      : AppColors.warning.withValues(alpha: 0.4))
                : AppColors.getGlassBorder(context),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: present
                        ? (isYoga
                              ? AppColors.success.withValues(alpha: 0.15)
                              : AppColors.warning.withValues(alpha: 0.15))
                        : AppColors.getSurfaceSecondary(context),
                  ),
                  child: Icon(
                    isYoga ? Icons.star_rounded : Icons.warning_amber_rounded,
                    color: present
                        ? (isYoga ? AppColors.success : AppColors.warning)
                        : AppColors.getTextMuted(context),
                    size: 20,
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        name,
                        style: GoogleFonts.inter(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.getTextPrimary(context),
                        ),
                      ),
                      if (description.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          description,
                          style: GoogleFonts.inter(
                            fontSize: 12,
                            color: AppColors.getTextSecondary(context),
                            height: 1.4,
                          ),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(10),
                    color: present
                        ? (isYoga
                              ? AppColors.success.withValues(alpha: 0.15)
                              : AppColors.warning.withValues(alpha: 0.15))
                        : AppColors.getSurfaceSecondary(context),
                  ),
                  child: Text(
                    present ? (isYoga ? 'Active' : 'Present') : 'Absent',
                    style: GoogleFonts.inter(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: present
                          ? (isYoga ? AppColors.success : AppColors.warning)
                          : AppColors.getTextMuted(context),
                    ),
                  ),
                ),
              ],
            ),
          ).animate().fadeIn(delay: Duration(milliseconds: 60 * index)),
        );
      },
    );
  }

  // ── Remedies Tab ──────────────────────────────────
  Widget _buildRemediesTab(
    BuildContext context,
    Map<String, dynamic> chartData,
    AppLocalizations l10n,
  ) {
    final remedies = (chartData['remedies'] as List<dynamic>?) ?? [];

    if (remedies.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(40),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(
                Icons.diamond_rounded,
                color: AppColors.primary,
                size: 48,
              ),
              const SizedBox(height: 16),
              Text(
                'Personalized remedies based on your Kundli will appear here',
                style: GoogleFonts.inter(
                  fontSize: 16,
                  color: AppColors.getTextSecondary(context),
                ),
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
      physics: const BouncingScrollPhysics(),
      itemCount: remedies.length,
      itemBuilder: (context, index) {
        final remedy = remedies[index] as Map<String, dynamic>;
        final name = remedy['name'] as String? ?? 'Remedy';
        final type = remedy['type'] as String? ?? 'Mantra';
        final description = remedy['description'] as String? ?? '';

        return Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: GlassCard(
            borderRadius: 18,
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: AppColors.goldSubtleGradient,
                  ),
                  child: const Icon(
                    Icons.auto_awesome,
                    color: AppColors.primary,
                    size: 20,
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        name,
                        style: GoogleFonts.inter(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.getTextPrimary(context),
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        type,
                        style: GoogleFonts.inter(
                          fontSize: 11,
                          color: AppColors.primary,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      if (description.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          description,
                          style: GoogleFonts.inter(
                            fontSize: 12,
                            color: AppColors.getTextSecondary(context),
                            height: 1.4,
                          ),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ).animate().fadeIn(delay: Duration(milliseconds: 60 * index)),
        );
      },
    );
  }
}

// ── Progressive Disclosure Card Widget ───────────────
class _ProgressiveDisclosureCard extends StatefulWidget {
  final String? leadingGlyph;
  final String title;
  final String badge;
  final Color badgeColor;
  final String subtitle;
  final String meaningText;
  final String technicalDetails;
  final String whatThisMeansLabel;
  final String viewDetailsLabel;
  final int index;

  const _ProgressiveDisclosureCard({
    this.leadingGlyph,
    required this.title,
    required this.badge,
    required this.badgeColor,
    required this.subtitle,
    required this.meaningText,
    required this.technicalDetails,
    required this.whatThisMeansLabel,
    required this.viewDetailsLabel,
    required this.index,
  });

  @override
  State<_ProgressiveDisclosureCard> createState() =>
      _ProgressiveDisclosureCardState();
}

class _ProgressiveDisclosureCardState
    extends State<_ProgressiveDisclosureCard> {
  bool _showDetails = false;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: GlassCard(
        borderRadius: 18,
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // ── Primary View ────────────────────────────
            Row(
              children: [
                if (widget.leadingGlyph != null) ...[
                  AstroGlyphIcon(
                    glyph: widget.leadingGlyph!,
                    size: 42,
                    semanticLabel: widget.title,
                  ),
                  const SizedBox(width: 12),
                ],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              widget.title,
                              style: GoogleFonts.inter(
                                fontSize: 15,
                                fontWeight: FontWeight.w700,
                                color: AppColors.getTextPrimary(context),
                              ),
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(10),
                              color: widget.badgeColor.withValues(alpha: 0.15),
                            ),
                            child: Text(
                              widget.badge,
                              style: GoogleFonts.inter(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: widget.badgeColor,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        widget.subtitle,
                        style: GoogleFonts.inter(
                          fontSize: 13,
                          color: AppColors.getTextSecondary(context),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),

            // ── "What this means" summary ───────────────
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.primary.withValues(alpha: 0.06),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppColors.primary.withValues(alpha: 0.15),
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    Icons.lightbulb_outline_rounded,
                    color: AppColors.primary,
                    size: 16,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.whatThisMeansLabel,
                          style: GoogleFonts.inter(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          widget.meaningText,
                          style: GoogleFonts.inter(
                            fontSize: 12,
                            color: AppColors.getTextSecondary(context),
                            height: 1.4,
                          ),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            // ── Expandable Technical Details ────────────
            const SizedBox(height: 8),
            GestureDetector(
              onTap: () => setState(() => _showDetails = !_showDetails),
              child: Row(
                children: [
                  Icon(
                    _showDetails
                        ? Icons.expand_less_rounded
                        : Icons.expand_more_rounded,
                    color: AppColors.getTextMuted(context),
                    size: 18,
                  ),
                  const SizedBox(width: 4),
                  Text(
                    widget.viewDetailsLabel,
                    style: GoogleFonts.inter(
                      fontSize: 11,
                      color: AppColors.getTextMuted(context),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
            AnimatedCrossFade(
              firstChild: const SizedBox.shrink(),
              secondChild: Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.getSurfaceSecondary(context),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    widget.technicalDetails,
                    style: GoogleFonts.inter(
                      fontSize: 11,
                      color: AppColors.getTextMuted(context),
                      height: 1.5,
                    ),
                  ),
                ),
              ),
              crossFadeState: _showDetails
                  ? CrossFadeState.showSecond
                  : CrossFadeState.showFirst,
              duration: const Duration(milliseconds: 250),
            ),
          ],
        ),
      ),
    ).animate().fadeIn(
      duration: 350.ms,
      delay: Duration(milliseconds: 60 * widget.index),
    );
  }
}
