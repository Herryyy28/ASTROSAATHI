import 'package:flutter/foundation.dart';
import 'package:in_app_review/in_app_review.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Smart Play Store rating prompt triggered only after positive moments
/// (PDF export, 108-bead Japa completion, Gun Milan check) and throttled to
/// once every 30 days. Never prompts on cold launch.
class ReviewService {
  ReviewService._();
  static final ReviewService instance = ReviewService._();

  static const _lastPromptKey = 'in_app_review_last_prompt_ms';
  static const _positiveCountKey = 'in_app_review_positive_count';
  static const _minDaysBetweenPrompts = 30;
  static const _minPositiveMoments = 2;

  Future<void> recordPositiveMoment({String? source}) async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      final count = (prefs.getInt(_positiveCountKey) ?? 0) + 1;
      await prefs.setInt(_positiveCountKey, count);

      if (count < _minPositiveMoments) return;

      final lastMs = prefs.getInt(_lastPromptKey) ?? 0;
      if (lastMs > 0) {
        final daysSince = DateTime.now()
            .difference(DateTime.fromMillisecondsSinceEpoch(lastMs))
            .inDays;
        if (daysSince < _minDaysBetweenPrompts) return;
      }

      final review = InAppReview.instance;
      if (await review.isAvailable()) {
        await prefs.setInt(
          _lastPromptKey,
          DateTime.now().millisecondsSinceEpoch,
        );
        await review.requestReview();
        debugPrint('In-app review requested after positive moment: $source');
      }
    } catch (e) {
      debugPrint('ReviewService skipped: $e');
    }
  }
}
