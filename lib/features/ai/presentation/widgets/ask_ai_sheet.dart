import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../screens/astro_baba_screen.dart';

/// Opens AstroSaathi AI (`AstroBabaScreen`) as a smooth modal sheet from any
/// screen — optionally pre-filled with a chart-aware question.
class AskAiSheet {
  AskAiSheet._();

  static Future<void> show(BuildContext context, {String? initialMessage}) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: AppColors.backgroundLight,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (_) => FractionallySizedBox(
        heightFactor: 0.92,
        child: ClipRRect(
          borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
          child: AstroBabaScreen(initialMessage: initialMessage),
        ),
      ),
    );
  }
}
