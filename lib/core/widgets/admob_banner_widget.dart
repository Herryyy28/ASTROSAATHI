import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';

import '../providers/subscription_provider.dart';
import '../services/admob_service.dart';
import 'astro_ad_banner.dart';

/// Live Google AdMob banner slot for free users (automatically hidden for Pro
/// subscribers). Falls back cleanly to `AstroAdBanner` on Web/tests/load failure.
class AdMobBannerWidget extends ConsumerStatefulWidget {
  const AdMobBannerWidget({super.key});

  @override
  ConsumerState<AdMobBannerWidget> createState() => _AdMobBannerWidgetState();
}

class _AdMobBannerWidgetState extends ConsumerState<AdMobBannerWidget> {
  BannerAd? _bannerAd;
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    if (AdMobService.instance.isSupported && !ref.read(isPremiumProvider)) {
      _loadBanner();
    }
  }

  void _loadBanner() {
    final ad = BannerAd(
      adUnitId: AdMobService.androidBannerUnitId,
      size: AdSize.banner,
      request: const AdRequest(),
      listener: BannerAdListener(
        onAdLoaded: (loaded) {
          if (!mounted) {
            loaded.dispose();
            return;
          }
          setState(() {
            _bannerAd = loaded as BannerAd;
            _loaded = true;
          });
        },
        onAdFailedToLoad: (failed, _) {
          failed.dispose();
        },
      ),
    );
    ad.load();
  }

  @override
  void dispose() {
    _bannerAd?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (ref.watch(isPremiumProvider)) return const SizedBox.shrink();
    if (_loaded && _bannerAd != null) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Center(
          child: SizedBox(
            width: _bannerAd!.size.width.toDouble(),
            height: _bannerAd!.size.height.toDouble(),
            child: AdWidget(ad: _bannerAd!),
          ),
        ),
      );
    }
    return const Padding(
      padding: EdgeInsets.symmetric(vertical: 10),
      child: AstroAdBanner(slotId: 'admob_fallback', chance: 1.0),
    );
  }
}
