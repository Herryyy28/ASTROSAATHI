import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';

/// Centralized Google AdMob manager (Banner + cooldown-capped Interstitial).
///
/// Uses Google's OFFICIAL **test** Ad Unit IDs out of the box so development
/// builds never violate AdMob policy. Before Play Store launch, replace with
/// your real unit IDs (via `--dart-define` or directly below).
class AdMobService {
  AdMobService._();
  static final AdMobService instance = AdMobService._();

  static const String androidBannerUnitId = String.fromEnvironment(
    'ADMOB_BANNER_ID',
    defaultValue: 'ca-app-pub-3940256099942544/6300978111', // Google Test Banner
  );

  static const String androidInterstitialUnitId = String.fromEnvironment(
    'ADMOB_INTERSTITIAL_ID',
    defaultValue: 'ca-app-pub-3940256099942544/1033173712', // Google Test Interstitial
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
}
