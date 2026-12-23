import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/providers/locale_provider.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/providers/subscription_provider.dart';
import '../../../../core/services/admob_service.dart';
import '../../../../core/services/app_config_service.dart';
import '../../../../core/services/festivals_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../ai/presentation/screens/astro_baba_screen.dart';
import '../../../auth/data/auth_repository.dart';
import '../../../calendar/presentation/screens/astro_calendar_screen.dart';
import '../../../kundli/presentation/screens/kundli_screen.dart';
import '../../../notifications/providers/notifications_inbox_provider.dart';
import '../../../reports/presentation/screens/predictions_reports_screen.dart';
import 'home_screen.dart';

final mainNavIndexProvider = StateProvider<int>((ref) => 0);

class MainScreen extends ConsumerStatefulWidget {
  const MainScreen({super.key});

  @override
  ConsumerState<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends ConsumerState<MainScreen>
    with WidgetsBindingObserver {
  // Layout A (AI-first): Home · Calendar · ✨ Ask AI · Kundli · Reports
  // Profile is accessible from the top-right avatar button on Home.
  static const _screens = <Widget>[
    HomeScreen(),
    AstroCalendarScreen(),
    AstroBabaScreen(),
    KundliScreen(),
    PredictionsReportsScreen(),
  ];

  DateTime? _lastSyncAt;
  bool _syncInFlight = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    Future.microtask(() => _syncAllLive(refreshContentProviders: false));
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _syncAllLive(refreshContentProviders: true);
    }
  }

  Future<void> _syncAllLive({required bool refreshContentProviders}) async {
    if (!mounted || _syncInFlight) return;
    final now = DateTime.now();
    if (refreshContentProviders &&
        _lastSyncAt != null &&
        now.difference(_lastSyncAt!).inSeconds < 12) {
      return;
    }
    _syncInFlight = true;
    _lastSyncAt = now;
    try {
      final repo = ref.read(authRepositoryProvider);
      final token = await repo.getAuthToken();
      if (!mounted) return;

      await ref.read(subscriptionProvider.notifier).syncFromServer(token);
      if (!mounted) return;

      final full = await repo.fetchFullAccountState();
      if (full != null && mounted) {
        final rawUser = full['user'];
        if (rawUser is Map<String, dynamic>) {
          if (rawUser['status']?.toString().toUpperCase() == 'BLOCKED') {
            await ref.read(userSessionProvider.notifier).logout();
            return;
          }
          await ref.read(userSessionProvider.notifier).applyServerUser(rawUser);
        }

        final rawProfile = full['profile'];
        final rawFamily = full['birthProfiles'];
        final primaryMap = rawProfile is Map<String, dynamic>
            ? rawProfile
            : null;
        final familyList = rawFamily is List
            ? rawFamily.whereType<Map<String, dynamic>>().toList()
            : null;
        final appliedPrimary = await ref
            .read(profilesListProvider.notifier)
            .hydrateFromServer(
              primaryProfile: primaryMap,
              familyProfiles: familyList,
              fallbackName: rawUser is Map
                  ? rawUser['displayName']?.toString()
                  : null,
            );
        if (appliedPrimary && primaryMap != null && mounted) {
          final serverLang = primaryMap['language']?.toString().trim() ?? '';
          if (serverLang.isNotEmpty) {
            await ref
                .read(localeProvider.notifier)
                .setLanguage(AppLanguageExtension.fromCode(serverLang));
          }
        }
      }

      if (refreshContentProviders && mounted) {
        ref.invalidate(remoteAppConfigProvider);
        ref.invalidate(festivalsProvider);
        ref.invalidate(notificationsInboxProvider);
      }
    } catch (_) {
    } finally {
      _syncInFlight = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final rawIndex = ref.watch(mainNavIndexProvider);
    final index = rawIndex.clamp(0, _screens.length - 1);
    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      body: IndexedStack(index: index, children: _screens),
      bottomNavigationBar: AstroBottomNav(
        currentIndex: index,
        onTap: (value) {
          ref.read(mainNavIndexProvider.notifier).state = value;
          // Respectful cooldown-capped AdMob interstitial for free users only
          if (value != 0 && value != 2) {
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
