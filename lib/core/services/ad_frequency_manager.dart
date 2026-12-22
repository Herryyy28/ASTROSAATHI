import 'dart:math';

/// Controls random, tasteful ad display frequency for free users.
/// Paid subscribers (`isPremium == true`) always bypass ads completely.
class AdFrequencyManager {
  AdFrequencyManager._();
  static final AdFrequencyManager instance = AdFrequencyManager._();

  final _rng = Random();
  final Map<String, DateTime> _lastShownBySlot = {};

  /// Cooldown between showing ads in the same placement slot.
  static const Duration _slotCooldown = Duration(minutes: 2);

  /// Returns whether an occasional ad should be shown for [slotId].
  /// Uses a deterministic-friendly probability (`chance`, default 0.65) and
  /// respects per-slot cooldown so ads appear naturally rather than spamming.
  bool shouldShowAd(
    String slotId, {
    required bool isPremium,
    double chance = 0.65,
  }) {
    if (isPremium) return false;
    final last = _lastShownBySlot[slotId];
    if (last != null && DateTime.now().difference(last) < _slotCooldown) {
      return true; // keep already-shown slot stable within cooldown
    }
    final show = _rng.nextDouble() <= chance;
    if (show) {
      _lastShownBySlot[slotId] = DateTime.now();
    }
    return show;
  }

  /// Placeholder sponsored messages until a live Google AdMob unit ID is connected.
  ({String tag, String title, String subtitle}) pickCreative(String slotId) {
    const creatives = [
      (
        tag: 'SPONSORED',
        title: 'Enjoy AstroSaathi completely ad-free',
        subtitle: 'Remove all ads & unlock unlimited AI chats from ₹49/month.',
      ),
      (
        tag: 'AD · UPGRADE',
        title: 'Ask AstroBaba without the 3-chat limit',
        subtitle: 'Get unlimited Vedic AI guidance & zero ads for ₹499/year.',
      ),
      (
        tag: 'SPONSORED',
        title: 'Unlock Ad-Free Panchang & Kundli',
        subtitle: 'Clean, distraction-free daily timings — plans start at ₹49.',
      ),
    ];
    final idx = (slotId.hashCode.abs() + _rng.nextInt(creatives.length)) %
        creatives.length;
    return creatives[idx];
  }
}
