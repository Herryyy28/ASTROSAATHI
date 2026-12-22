import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Centralized Spacing Scale for AstroSaathi (Single Source of Truth)
class AppSpacing {
  static const double xs = 4.0;
  static const double sm = 8.0;
  static const double md = 12.0;
  static const double lg = 16.0;
  static const double xl = 20.0;
  static const double xxl = 24.0;
  static const double xl2 = 28.0;
  static const double xxxl = 32.0;
  static const double xl3 = 40.0;
  static const double giant = 48.0;
  static const double xl4 = 56.0;
  static const double xl5 = 64.0;
  static const double xl6 = 80.0;

  static const EdgeInsets cardPadding = EdgeInsets.all(16.0);
  static const EdgeInsets screenPadding = EdgeInsets.symmetric(
    horizontal: 20.0,
    vertical: 16.0,
  );
  static const EdgeInsets inputPadding = EdgeInsets.symmetric(
    horizontal: 16.0,
    vertical: 14.0,
  );
  static const EdgeInsets sectionPadding = EdgeInsets.symmetric(
    horizontal: 20.0,
    vertical: 16.0,
  );
}

/// Centralized Border Radius Scale for AstroSaathi (Single Source of Truth)
class AppRadius {
  static const double xs = 8.0;
  static const double chip = 10.0;
  static const double button = 28.0;
  static const double input = 20.0;
  static const double card = 22.0;
  static const double featureCard = 26.0;
  static const double modal = 28.0;
  static const double full = 999.0;

  static const double sm = 10.0;
  static const double md = 12.0;
  static const double lg = 16.0;
  static const double xl = 16.0;
  static const double xl2 = 20.0;
  static const double xl3 = 24.0;
  static const double pill = 999.0;

  static BorderRadius get borderChip => BorderRadius.circular(chip);
  static BorderRadius get borderButton => BorderRadius.circular(button);
  static BorderRadius get borderInput => BorderRadius.circular(input);
  static BorderRadius get borderCard => BorderRadius.circular(card);
  static BorderRadius get borderFeatureCard =>
      BorderRadius.circular(featureCard);
  static BorderRadius get borderModal => BorderRadius.circular(modal);
  static BorderRadius get borderFull => BorderRadius.circular(full);
  static BorderRadius get borderXL2 => BorderRadius.circular(xl2);
  static BorderRadius get borderXL3 => BorderRadius.circular(xl3);
  static BorderRadius get borderPill => BorderRadius.circular(pill);
}

/// Typography hierarchy mirrored from the Lovable reference.
class AppTypography {
  static TextStyle display({required Color color}) =>
      GoogleFonts.playfairDisplay(
        fontSize: 32,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.5,
        height: 1.2,
        color: color,
      );

  static TextStyle headline({required Color color}) =>
      GoogleFonts.playfairDisplay(
        fontSize: 27,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.3,
        height: 1.25,
        color: color,
      );

  static TextStyle title({required Color color}) => GoogleFonts.inter(
    fontSize: 18,
    fontWeight: FontWeight.w600,
    letterSpacing: -0.2,
    height: 1.3,
    color: color,
  );

  static TextStyle body({required Color color}) => GoogleFonts.inter(
    fontSize: 15,
    fontWeight: FontWeight.w400,
    height: 1.4,
    color: color,
  );

  static TextStyle label({required Color color}) => GoogleFonts.inter(
    fontSize: 13.5,
    fontWeight: FontWeight.w600,
    letterSpacing: 0.2,
    height: 1.3,
    color: color,
  );

  static TextStyle caption({required Color color}) => GoogleFonts.inter(
    fontSize: 12,
    fontWeight: FontWeight.w400,
    height: 1.35,
    color: color,
  );

  /// Applies tabular lining figures so clocks, degrees, scores, and dates
  /// don't jitter horizontally when values update.
  static TextStyle tabular(TextStyle base) => base.copyWith(
    fontFeatures: const [FontFeature.tabularFigures()],
  );

  /// Raises line-height slightly for Indic scripts (Hindi/Gujarati) so
  /// top and bottom vowel matras never clip inside cards or headers.
  static TextStyle forLocale(TextStyle base, String languageCode) {
    if (languageCode == 'hi' || languageCode == 'gu') {
      final currentHeight = base.height ?? 1.3;
      return base.copyWith(height: currentHeight + 0.14);
    }
    return base;
  }

  /// Avoids uppercasing Indic scripts where uppercase transforms don't apply.
  static bool isIndic(String languageCode) =>
      languageCode == 'hi' || languageCode == 'gu';
}

/// Centralized Icon Sizing Scale for AstroSaathi (Single Source of Truth)
class AppIconSize {
  static const double sm = 16.0;
  static const double md = 20.0;
  static const double lg = 24.0;
  static const double xl = 28.0;
  static const double xxl = 32.0;
}

/// Centralized Control Height Standards for AstroSaathi (Single Source of Truth)
class AppControlHeight {
  static const double minTapTarget = 48.0;
  static const double button = 54.0;
  static const double compactButton = 40.0;
  static const double input = 56.0;
  static const double searchBar = 48.0;
  static const double bottomNav = 72.0;
}

class AppMotion {
  static const Duration fast = Duration(milliseconds: 150);
  static const Duration standard = Duration(milliseconds: 220);
  static const Duration slow = Duration(milliseconds: 300);
}
