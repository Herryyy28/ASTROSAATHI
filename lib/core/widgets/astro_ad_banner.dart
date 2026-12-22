import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../features/subscription/presentation/widgets/subscription_paywall_sheet.dart';
import '../providers/subscription_provider.dart';
import '../services/ad_frequency_manager.dart';
import '../theme/app_colors.dart';
import '../theme/design_tokens.dart';

/// Tasteful, rate-limited ad placement shown randomly to free users.
/// Automatically hides itself (`SizedBox.shrink()`) for active subscribers.
class AstroAdBanner extends ConsumerStatefulWidget {
  const AstroAdBanner({
    super.key,
    required this.slotId,
    this.chance = 0.75,
  });

  final String slotId;
  final double chance;

  @override
  ConsumerState<AstroAdBanner> createState() => _AstroAdBannerState();
}

class _AstroAdBannerState extends ConsumerState<AstroAdBanner> {
  late final bool _visibleForSession;
  late final ({String tag, String title, String subtitle}) _creative;

  @override
  void initState() {
    super.initState();
    final isPremium = ref.read(isPremiumProvider);
    _visibleForSession = AdFrequencyManager.instance.shouldShowAd(
      widget.slotId,
      isPremium: isPremium,
      chance: widget.chance,
    );
    _creative = AdFrequencyManager.instance.pickCreative(widget.slotId);
  }

  @override
  Widget build(BuildContext context) {
    final isPremium = ref.watch(isPremiumProvider);
    if (isPremium || !_visibleForSession) return const SizedBox.shrink();

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.secondaryBackground,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.highlightSurface),
      ),
      child: Row(
        children: [
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(
              color: AppColors.surfaceLight,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.workspace_premium_outlined,
              size: 20,
              color: AppColors.primaryLightMode,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _creative.tag,
                  style: GoogleFonts.inter(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.6,
                    color: AppColors.secondary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  _creative.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: GoogleFonts.inter(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimaryLight,
                  ),
                ),
                Text(
                  _creative.subtitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: GoogleFonts.inter(
                    fontSize: 11.5,
                    height: 1.32,
                    color: AppColors.textSecondaryLight,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          TextButton(
            onPressed: () {
              HapticFeedback.selectionClick();
              SubscriptionPaywallSheet.show(context);
            },
            style: TextButton.styleFrom(
              backgroundColor: AppColors.primaryLightMode,
              foregroundColor: Colors.white,
              minimumSize: const Size(0, 38),
              padding: const EdgeInsets.symmetric(horizontal: 12),
              shape: RoundedRectangleBorder(
                borderRadius: AppRadius.borderPill,
              ),
            ),
            child: Text(
              'Remove',
              style: GoogleFonts.inter(
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
