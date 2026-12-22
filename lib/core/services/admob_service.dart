import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';

/// Centralized Google AdMob manager: Banner, cooldown-capped Interstitial,
/// and Rewarded video ads (+1 free AI AstroBaba chat).
///
/// Uses Google's OFFICIAL **test** Ad Unit IDs out of the box so development
/// builds never violate AdMob policy. Override via `--dart-define` or replace
/// directly before Play Store release.
class AdMobService {
  AdMobService._();
  static final AdMobService instance = AdMobService._();

  static const String androidBannerUnitId = String.fromEnvironment(
    'ADMOB_BANNER_ID',
    defaultValue: 'ca-app-pub-3940256099942544/6300978111', // Google Test Banner
  );

  static const String androidInterstitialUnitId = String.fromEnvironment(
    'ADMOB_INTERSTITIAL_ID',
    defaultValue:
        'ca-app-pub-3940256099942544/1033173712', // Google Test Interstitial
  );

  static const String androidRewardedUnitId = String.fromEnvironment(
    'ADMOB_REWARDED_ID',
    defaultValue:
        'ca-app-pub-3940256099942544/5224354917', // Google Test Rewarded
  );

  bool _initialized = false;
  DateTime? _lastInterstitialShown;
  final _rng = Random();

  bool get isSupported =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  Future<void> initialize() async {
    if (_initialized || !isSupported) return;
    try {
      await MobileAds.instance.initialize();
      _initialized = true;
      debugPrint('AdMobService initialized (Android).');
    } catch (e) {
      debugPrint('AdMobService init skipped: $e');
    }
  }

  /// Shows an interstitial ad occasionally for free users (never for Pro users).
  /// Respects a strict 4-minute cooldown so UX stays respectful.
  Future<void> maybeShowInterstitial({
    required bool isPremium,
    double chance = 0.35,
  }) async {
    if (isPremium || !isSupported || !_initialized) return;
    final last = _lastInterstitialShown;
    if (last != null && DateTime.now().difference(last).inMinutes < 4) return;
    if (_rng.nextDouble() > chance) return;

    await InterstitialAd.load(
      adUnitId: androidInterstitialUnitId,
      request: const AdRequest(),
      adLoadCallback: InterstitialAdLoadCallback(
        onAdLoaded: (ad) {
          _lastInterstitialShown = DateTime.now();
          ad.fullScreenContentCallback = FullScreenContentCallback(
            onAdDismissedFullScreenContent: (a) => a.dispose(),
            onAdFailedToShowFullScreenContent: (a, _) => a.dispose(),
          );
          ad.show();
        },
        onAdFailedToLoad: (error) {
          debugPrint('Interstitial failed to load: ${error.message}');
        },
      ),
    );
  }

  /// Loads and plays a Rewarded Video Ad. Returns `true` only when the user
  /// finishes watching and earns the reward (+1 free AI chat).
  Future<bool> showRewardedForAiChat() async {
    if (!isSupported || !_initialized) return false;
    final completer = Completer<bool>();
    bool earned = false;

    try {
      await RewardedAd.load(
        adUnitId: androidRewardedUnitId,
        request: const AdRequest(),
        rewardedAdLoadCallback: RewardedAdLoadCallback(
          onAdLoaded: (ad) {
            ad.fullScreenContentCallback = FullScreenContentCallback(
              onAdDismissedFullScreenContent: (a) {
                a.dispose();
                if (!completer.isCompleted) completer.complete(earned);
              },
              onAdFailedToShowFullScreenContent: (a, error) {
                debugPrint('Rewarded show failed: ${error.message}');
                a.dispose();
                if (!completer.isCompleted) completer.complete(false);
              },
            );
            ad.show(
              onUserEarnedReward: (_, _) {
                earned = true;
              },
            );
          },
          onAdFailedToLoad: (error) {
            debugPrint('Rewarded failed to load: ${error.message}');
            if (!completer.isCompleted) completer.complete(false);
          },
        ),
      );
      return await completer.future.timeout(
        const Duration(seconds: 90),
        onTimeout: () => earned,
      );
    } catch (e) {
      debugPrint('Rewarded ad error: $e');
      return false;
    }
  }
}
