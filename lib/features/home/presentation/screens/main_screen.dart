import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/config/app_flags.dart';
import '../../../../core/providers/subscription_provider.dart';
import '../../../../core/services/admob_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../ai/presentation/screens/astro_baba_screen.dart';
import '../../../ai/presentation/widgets/ask_ai_sheet.dart';
import '../../../auth/data/auth_repository.dart';
import '../../../calendar/presentation/screens/astro_calendar_screen.dart';
import '../../../kundli/presentation/screens/kundli_screen.dart';
import '../../../profile/presentation/screens/profile_screen.dart';
import '../../../reports/presentation/screens/predictions_reports_screen.dart';
import 'home_screen.dart';

final mainNavIndexProvider = StateProvider<int>((ref) => 0);

class MainScreen extends ConsumerStatefulWidget {
  const MainScreen({super.key});

  @override
  ConsumerState<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends ConsumerState<MainScreen> {
  static const _screens = <Widget>[
    HomeScreen(),
    AstroCalendarScreen(),
    kV1FreeLaunch ? KundliScreen() : AstroBabaScreen(),
    PredictionsReportsScreen(),
    ProfileScreen(),
  ];

  @override
  void initState() {
    super.initState();
    // Auto-restore active Razorpay / Admin-granted Pro plan on launch
    Future.microtask(() async {
      final token = await ref.read(authRepositoryProvider).getAuthToken();
      if (!mounted) return;
      await ref.read(subscriptionProvider.notifier).syncFromServer(token);
    });
  }

  @override
  Widget build(BuildContext context) {
    final rawIndex = ref.watch(mainNavIndexProvider);
    final index = rawIndex.clamp(0, _screens.length - 1);
    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      body: IndexedStack(index: index, children: _screens),
      floatingActionButton: kV1FreeLaunch && index != 4
          ? FloatingActionButton.extended(
              heroTag: 'global_ask_ai_fab',
              backgroundColor: AppColors.actionPurple,
              foregroundColor: Colors.white,
              elevation: 4,
              icon: const Icon(Icons.auto_awesome_rounded, size: 18),
              label: const Text(
                'Ask AI',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
              onPressed: () => AskAiSheet.show(context),
            )
          : null,
      bottomNavigationBar: AstroBottomNav(
        currentIndex: index,
        onTap: (value) {
          ref.read(mainNavIndexProvider.notifier).state = value;
          // Respectful cooldown-capped AdMob interstitial for free users only
          if (value != 0) {
            AdMobService.instance.maybeShowInterstitial(
              isPremium: ref.read(isPremiumProvider),
              chance: 0.25,
            );
          }
        },
      ),
    );
  }
}
