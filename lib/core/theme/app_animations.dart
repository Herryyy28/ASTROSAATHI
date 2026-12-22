import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'design_tokens.dart';

/// Standard animation constants and helper extensions for AstroSaathi.
/// Delegates durations to [AppMotion] so there is one source of truth.
class AppAnimations {
  // ── Durations ─────────────────────────────────────────────────────
  static const Duration fast = AppMotion.fast;
  static const Duration normal = AppMotion.standard;
  static const Duration slow = AppMotion.slow;
  static const Duration entrance = Duration(milliseconds: 520);
  static const Duration staggerDelay = Duration(milliseconds: 60);

  // ── Curves ────────────────────────────────────────────────────────
  static const Curve defaultCurve = Curves.easeOutCubic;
  static const Curve bounceCurve = Curves.easeOutCubic;
  static const Curve entranceCurve = Curves.easeOutQuart;
}

/// Extension on Widget for common AstroSaathi animations.
/// Respects system Reduce Motion via [MediaQuery.disableAnimationsOf].
extension AstroAnimations on Widget {
  /// Fade + slide up entrance animation.
  Widget fadeSlideUp({
    Duration? delay,
    Duration? duration,
  }) {
    return Builder(
      builder: (context) {
        if (MediaQuery.disableAnimationsOf(context)) return this;
        return animate(
          delay: delay ?? Duration.zero,
        )
            .fadeIn(
              duration: duration ?? AppAnimations.entrance,
              curve: AppAnimations.defaultCurve,
            )
            .slideY(
              begin: 0.06,
              end: 0,
              duration: duration ?? AppAnimations.entrance,
              curve: AppAnimations.entranceCurve,
            );
      },
    );
  }

  /// Scale-in entrance animation.
  Widget scaleIn({
    Duration? delay,
    Duration? duration,
  }) {
    return Builder(
      builder: (context) {
        if (MediaQuery.disableAnimationsOf(context)) return this;
        return animate(
          delay: delay ?? Duration.zero,
        )
            .fadeIn(
              duration: duration ?? AppAnimations.normal,
              curve: AppAnimations.defaultCurve,
            )
            .scale(
              begin: const Offset(0.96, 0.96),
              end: const Offset(1, 1),
              duration: duration ?? AppAnimations.normal,
              curve: AppAnimations.bounceCurve,
            );
      },
    );
  }

  /// Fade-in only entrance.
  Widget fadeInOnly({
    Duration? delay,
    Duration? duration,
  }) {
    return Builder(
      builder: (context) {
        if (MediaQuery.disableAnimationsOf(context)) return this;
        return animate(
          delay: delay ?? Duration.zero,
        ).fadeIn(
          duration: duration ?? AppAnimations.entrance,
          curve: AppAnimations.defaultCurve,
        );
      },
    );
  }
}
