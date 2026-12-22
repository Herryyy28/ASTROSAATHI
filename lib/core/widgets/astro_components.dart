import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

import '../config/app_flags.dart';
import '../theme/app_colors.dart';
import '../theme/design_tokens.dart';

/// Canonical vector-font glyphs used across astrology surfaces.
/// Noto Sans Symbols keeps every planet and zodiac mark in one visual family.
abstract final class AstroSymbols {
  static const Map<String, String> _planets = {
    'sun': '☉',
    'surya': '☉',
    'moon': '☽',
    'chandra': '☽',
    'mercury': '☿',
    'budha': '☿',
    'venus': '♀',
    'shukra': '♀',
    'mars': '♂',
    'mangal': '♂',
    'jupiter': '♃',
    'guru': '♃',
    'saturn': '♄',
    'shani': '♄',
    'uranus': '♅',
    'neptune': '♆',
    'pluto': '♇',
    'rahu': '☊',
    'north node': '☊',
    'ketu': '☋',
    'south node': '☋',
  };

  static const Map<String, String> _zodiac = {
    'aries': '♈',
    'taurus': '♉',
    'gemini': '♊',
    'cancer': '♋',
    'leo': '♌',
    'virgo': '♍',
    'libra': '♎',
    'scorpio': '♏',
    'sagittarius': '♐',
    'capricorn': '♑',
    'aquarius': '♒',
    'pisces': '♓',
  };

  static String planet(String name) {
    final normalized = name.toLowerCase();
    for (final entry in _planets.entries) {
      if (normalized.contains(entry.key)) return entry.value;
    }
    return '✦';
  }

  static String zodiac(String name) =>
      _zodiac[name.toLowerCase().trim()] ?? '✦';
}

/// A compact, consistent title treatment for the five primary destinations.
class AstroPrimaryHeader extends StatelessWidget {
  const AstroPrimaryHeader({
    super.key,
    required this.title,
    required this.subtitle,
    this.trailing,
    this.eyebrow,
    this.titleTrailing,
    this.padding = const EdgeInsets.fromLTRB(20, 16, 20, 12),
  });

  final String title;
  final String subtitle;
  final Widget? trailing;
  final Widget? titleTrailing;
  final String? eyebrow;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final langCode = Localizations.maybeLocaleOf(context)?.languageCode ?? 'en';
    final isIndic = AppTypography.isIndic(langCode);
    return Padding(
      padding: padding,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (eyebrow != null) ...[
                  Text(
                    isIndic ? eyebrow! : eyebrow!.toUpperCase(),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTypography.forLocale(
                      GoogleFonts.inter(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: isIndic ? 0 : 1.0,
                        height: 1.2,
                        color: AppColors.secondary,
                      ),
                      langCode,
                    ),
                  ),
                  const SizedBox(height: 3),
                ],
                Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Flexible(
                      child: Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTypography.forLocale(
                          GoogleFonts.playfairDisplay(
                            fontSize: 27,
                            height: 1.15,
                            fontWeight: FontWeight.w700,
                            letterSpacing: -0.3,
                            color: AppColors.primaryLightMode,
                          ),
                          langCode,
                        ),
                      ),
                    ),
                    if (titleTrailing != null) ...[
                      const SizedBox(width: 8),
                      titleTrailing!,
                    ],
                  ],
                ),
                if (subtitle.isNotEmpty) ...[
                  const SizedBox(height: 3),
                  Text(
                    subtitle,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: AppTypography.forLocale(
                      GoogleFonts.inter(
                        fontSize: 13,
                        height: 1.38,
                        color: AppColors.textSecondaryLight,
                      ),
                      langCode,
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (trailing != null) ...[const SizedBox(width: 12), trailing!],
        ],
      ),
    );
  }
}

/// A unified celestial glyph treatment that avoids mixing icon families.
class AstroGlyphIcon extends StatelessWidget {
  const AstroGlyphIcon({
    super.key,
    required this.glyph,
    this.size = 44,
    this.emphasized = false,
    this.semanticLabel,
  });

  final String glyph;
  final double size;
  final bool emphasized;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) => Semantics(
    label: semanticLabel,
    image: true,
    child: Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: emphasized ? AppColors.highlightSurface : AppColors.softLavender,
        shape: BoxShape.circle,
        border: Border.all(color: AppColors.surfaceLight, width: 2),
      ),
      child: Text(
        glyph,
        style: GoogleFonts.notoSansSymbols2(
          fontSize: size * .46,
          height: 1,
          color: AppColors.primaryLightMode,
        ),
      ),
    ),
  );
}

/// Responsive shell for secondary routes. Keeps app-bar, scroll hairline,
/// safe-area bottom inset, and 680dp tablet reading column uniform everywhere.
class AstroDetailScaffold extends StatefulWidget {
  const AstroDetailScaffold({
    super.key,
    required this.title,
    required this.child,
    this.subtitle,
    this.actions = const [],
    this.bottomBar,
    this.scrollable = true,
    this.padding = const EdgeInsets.fromLTRB(20, 12, 20, 28),
  });

  final String title;
  final String? subtitle;
  final Widget child;
  final List<Widget> actions;
  final Widget? bottomBar;
  final bool scrollable;
  final EdgeInsetsGeometry padding;

  @override
  State<AstroDetailScaffold> createState() => _AstroDetailScaffoldState();
}

class _AstroDetailScaffoldState extends State<AstroDetailScaffold> {
  bool _isScrolled = false;

  bool _onScroll(ScrollNotification notification) {
    if (notification.depth == 0) {
      final scrolled = notification.metrics.pixels > 4;
      if (scrolled != _isScrolled) {
        setState(() => _isScrolled = scrolled);
      }
    }
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = widget.bottomBar == null
        ? MediaQuery.paddingOf(context).bottom
        : 0.0;
    final resolvedPadding = widget.padding
        .resolve(Directionality.of(context))
        .copyWith(
          bottom:
              widget.padding.resolve(Directionality.of(context)).bottom +
              bottomInset,
        );

    final content = ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 680),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (widget.subtitle != null) ...[
            Text(
              widget.subtitle!,
              style: GoogleFonts.inter(
                fontSize: 13,
                height: 1.45,
                color: AppColors.textSecondaryLight,
              ),
            ),
            const SizedBox(height: 16),
          ],
          widget.child,
        ],
      ),
    );

    return AstroScaffold(
      appBar: AstroAppBar(
        title: widget.title,
        onBack: () => Navigator.maybePop(context),
        actions: widget.actions,
        isScrolled: _isScrolled,
      ),
      bottomNavigationBar: widget.bottomBar,
      child: NotificationListener<ScrollNotification>(
        onNotification: _onScroll,
        child: Align(
          alignment: Alignment.topCenter,
          child: widget.scrollable
              ? SingleChildScrollView(
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: resolvedPadding,
                  child: content,
                )
              : Padding(padding: resolvedPadding, child: content),
        ),
      ),
    );
  }
}

class AstroPageIntro extends StatelessWidget {
  const AstroPageIntro({
    super.key,
    required this.title,
    required this.subtitle,
    this.icon = Icons.auto_awesome_rounded,
    this.tag,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final String? tag;

  @override
  Widget build(BuildContext context) => AstroCard(
    color: AppColors.highlightSurface,
    radius: AppRadius.featureCard,
    padding: const EdgeInsets.all(20),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 46,
          height: 46,
          decoration: const BoxDecoration(
            color: AppColors.surfaceLight,
            shape: BoxShape.circle,
          ),
          child: Icon(icon, color: AppColors.primaryLightMode, size: 23),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (tag != null) ...[
                Text(
                  tag!.toUpperCase(),
                  style: GoogleFonts.inter(
                    fontSize: 10,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 1,
                    color: AppColors.primaryLightMode,
                  ),
                ),
                const SizedBox(height: 5),
              ],
              Text(
                title,
                style: GoogleFonts.inter(
                  fontSize: 19,
                  height: 1.2,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimaryLight,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                subtitle,
                style: GoogleFonts.inter(
                  fontSize: 13,
                  height: 1.45,
                  color: AppColors.textSecondaryLight,
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class AstroScaffold extends StatelessWidget {
  const AstroScaffold({
    super.key,
    required this.child,
    this.appBar,
    this.bottomNavigationBar,
  });
  final Widget child;
  final PreferredSizeWidget? appBar;
  final Widget? bottomNavigationBar;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.backgroundLight,
    appBar: appBar,
    bottomNavigationBar: bottomNavigationBar,
    body: SafeArea(bottom: false, child: child),
  );
}

class AstroAppBar extends StatelessWidget implements PreferredSizeWidget {
  const AstroAppBar({
    super.key,
    required this.title,
    this.onBack,
    this.actions = const [],
    this.isScrolled = false,
  });
  final String title;
  final VoidCallback? onBack;
  final List<Widget> actions;
  final bool isScrolled;

  @override
  Size get preferredSize => const Size.fromHeight(56);

  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: AppMotion.fast,
    decoration: BoxDecoration(
      color: isScrolled
          ? AppColors.surfaceLight.withValues(alpha: 0.96)
          : AppColors.backgroundLight,
      border: Border(
        bottom: BorderSide(
          color: isScrolled ? AppColors.borderLight : Colors.transparent,
          width: 1,
        ),
      ),
    ),
    child: AppBar(
      backgroundColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      leadingWidth: onBack == null ? null : 64,
      titleSpacing: onBack == null ? 20 : 4,
      leading: onBack == null
          ? null
          : Center(
              child: SizedBox(
                width: AppControlHeight.minTapTarget,
                height: AppControlHeight.minTapTarget,
                child: IconButton(
                  tooltip: 'Back',
                  onPressed: () {
                    HapticFeedback.selectionClick();
                    onBack?.call();
                  },
                  padding: EdgeInsets.zero,
                  icon: Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: AppColors.surfaceLight,
                      shape: BoxShape.circle,
                      border: Border.all(color: AppColors.borderLight),
                    ),
                    child: const Icon(
                      Icons.chevron_left_rounded,
                      color: AppColors.primaryLightMode,
                      size: 24,
                    ),
                  ),
                ),
              ),
            ),
      title: Text(
        title,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: GoogleFonts.inter(
          fontSize: 17.5,
          fontWeight: FontWeight.w600,
          letterSpacing: -0.15,
          color: AppColors.textPrimaryLight,
        ),
      ),
      actions: actions,
    ),
  );
}

/// Standard modal bottom sheet header matching the Template C blueprint.
class AstroSheetHeader extends StatelessWidget {
  const AstroSheetHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.onClose,
  });
  final String title;
  final String? subtitle;
  final VoidCallback? onClose;

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      const SizedBox(height: 10),
      Container(
        width: 36,
        height: 4,
        decoration: BoxDecoration(
          color: AppColors.borderLight,
          borderRadius: AppRadius.borderPill,
        ),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 12, 12),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: GoogleFonts.inter(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimaryLight,
                    ),
                  ),
                  if (subtitle != null) ...[
                    const SizedBox(height: 2),
                    Text(
                      subtitle!,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.inter(
                        fontSize: 12.5,
                        color: AppColors.textSecondaryLight,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            IconButton(
              tooltip: 'Close',
              onPressed: onClose ?? () => Navigator.maybePop(context),
              icon: const Icon(Icons.close_rounded, size: 20),
              style: IconButton.styleFrom(
                minimumSize: const Size(
                  AppControlHeight.minTapTarget,
                  AppControlHeight.minTapTarget,
                ),
                foregroundColor: AppColors.textSecondaryLight,
              ),
            ),
          ],
        ),
      ),
      const Divider(height: 1, color: AppColors.dividerLight),
    ],
  );
}

/// Sticky footer CTA bar for pushed forms and detail screens.
/// Automatically clears the keyboard and system gesture/3-button nav bar.
class AstroBottomCtaBar extends StatelessWidget {
  const AstroBottomCtaBar({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    return AnimatedPadding(
      duration: AppMotion.fast,
      padding: EdgeInsets.only(bottom: bottomInset),
      child: DecoratedBox(
        decoration: const BoxDecoration(
          color: AppColors.surfaceLight,
          border: Border(top: BorderSide(color: AppColors.borderLight)),
        ),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
            child: child,
          ),
        ),
      ),
    );
  }
}

class AstroCard extends StatelessWidget {
  const AstroCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.onTap,
    this.color,
    this.radius = AppRadius.card,
  });
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final Color? color;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final borderRadius = BorderRadius.circular(radius);
    final decoration = BoxDecoration(
      borderRadius: borderRadius,
      border: Border.all(color: AppColors.borderLight),
      boxShadow: const [
        BoxShadow(
          color: AppColors.shadowSoft,
          blurRadius: 16,
          offset: Offset(0, 6),
        ),
      ],
    );
    return Semantics(
      button: onTap != null,
      child: Container(
        decoration: decoration,
        child: Material(
          color: color ?? AppColors.surfaceLight,
          borderRadius: borderRadius,
          clipBehavior: Clip.antiAlias,
          child: onTap == null
              ? Padding(padding: padding, child: child)
              : InkWell(
                  borderRadius: borderRadius,
                  onTap: onTap,
                  child: Padding(padding: padding, child: child),
                ),
        ),
      ),
    );
  }
}

class AstroSectionHeader extends StatelessWidget {
  const AstroSectionHeader({
    super.key,
    required this.title,
    this.action,
    this.onAction,
  });
  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.baseline,
    textBaseline: TextBaseline.alphabetic,
    children: [
      Expanded(
        child: Text(
          title,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: GoogleFonts.inter(
            fontSize: 17,
            fontWeight: FontWeight.w600,
            letterSpacing: -0.15,
            color: AppColors.textPrimaryLight,
          ),
        ),
      ),
      if (action != null)
        TextButton(
          onPressed: onAction,
          style: TextButton.styleFrom(
            minimumSize: const Size(0, 36),
            padding: const EdgeInsets.symmetric(horizontal: 8),
            tapTargetSize: MaterialTapTargetSize.padded,
          ),
          child: Text(
            action!,
            style: GoogleFonts.inter(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: AppColors.secondary,
            ),
          ),
        ),
    ],
  );
}

class AstroPrimaryButton extends StatelessWidget {
  const AstroPrimaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.loading = false,
  });
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final isEnabled = !loading && onPressed != null;
    final labelWidget = Text(
      label,
      style: GoogleFonts.inter(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        color: Colors.white,
      ),
    );
    final buttonStyle = ElevatedButton.styleFrom(
      backgroundColor: Colors.transparent,
      shadowColor: Colors.transparent,
      disabledBackgroundColor: Colors.transparent,
      foregroundColor: Colors.white,
      disabledForegroundColor: Colors.white70,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.button),
      ),
    );
    VoidCallback? handleTap = isEnabled
        ? () {
            HapticFeedback.lightImpact();
            onPressed?.call();
          }
        : null;

    return SizedBox(
      width: double.infinity,
      height: AppControlHeight.button,
      child: AnimatedOpacity(
        duration: AppMotion.fast,
        opacity: isEnabled || loading ? 1.0 : 0.48,
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: AppColors.purpleGradient,
            borderRadius: BorderRadius.circular(AppRadius.button),
          ),
          child: loading
              ? ElevatedButton(
                  onPressed: null,
                  style: buttonStyle,
                  child: const SizedBox.square(
                    dimension: 20,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.2,
                      color: Colors.white,
                    ),
                  ),
                )
              : icon != null
              ? ElevatedButton.icon(
                  onPressed: handleTap,
                  style: buttonStyle,
                  icon: Icon(icon, size: 19),
                  label: labelWidget,
                )
              : ElevatedButton(
                  onPressed: handleTap,
                  style: buttonStyle,
                  child: labelWidget,
                ),
        ),
      ),
    );
  }
}

class AstroSecondaryButton extends StatelessWidget {
  const AstroSecondaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
  });
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final style = OutlinedButton.styleFrom(
      foregroundColor: AppColors.primaryLightMode,
      side: const BorderSide(color: AppColors.borderLight, width: 1.2),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.button),
      ),
      textStyle: GoogleFonts.inter(fontSize: 14.5, fontWeight: FontWeight.w600),
    );
    VoidCallback? handleTap = onPressed == null
        ? null
        : () {
            HapticFeedback.lightImpact();
            onPressed?.call();
          };
    return SizedBox(
      height: AppControlHeight.button,
      child: icon != null
          ? OutlinedButton.icon(
              onPressed: handleTap,
              icon: Icon(icon, size: 18),
              label: Text(label),
              style: style,
            )
          : OutlinedButton(
              onPressed: handleTap,
              style: style,
              child: Text(label),
            ),
    );
  }
}

class AstroInput extends StatelessWidget {
  const AstroInput({
    super.key,
    this.controller,
    this.hintText,
    this.label,
    this.helperText,
    this.errorText,
    this.prefixIcon,
    this.suffixIcon,
    this.onSubmitted,
    this.onChanged,
    this.keyboardType,
    this.textInputAction,
    this.autofillHints,
    this.inputFormatters,
    this.textCapitalization = TextCapitalization.none,
    this.maxLength,
    this.enabled = true,
  });
  final TextEditingController? controller;
  final String? hintText;
  final String? label;
  final String? helperText;
  final String? errorText;
  final IconData? prefixIcon;
  final Widget? suffixIcon;
  final ValueChanged<String>? onSubmitted;
  final ValueChanged<String>? onChanged;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final Iterable<String>? autofillHints;
  final List<TextInputFormatter>? inputFormatters;
  final TextCapitalization textCapitalization;
  final int? maxLength;
  final bool enabled;

  @override
  Widget build(BuildContext context) => TextField(
    controller: controller,
    enabled: enabled,
    onChanged: onChanged,
    onSubmitted: onSubmitted,
    keyboardType: keyboardType,
    textInputAction: textInputAction,
    autofillHints: autofillHints,
    inputFormatters: inputFormatters,
    textCapitalization: textCapitalization,
    maxLength: maxLength,
    style: GoogleFonts.inter(
      color: AppColors.textPrimaryLight,
      fontSize: 15,
      fontWeight: FontWeight.w500,
    ),
    decoration: InputDecoration(
      labelText: label,
      hintText: hintText,
      helperText: helperText,
      errorText: errorText,
      counterText: '',
      prefixIcon: prefixIcon == null
          ? null
          : Icon(prefixIcon, color: AppColors.textSecondaryLight),
      suffixIcon: suffixIcon,
      fillColor: AppColors.surfaceLight,
      filled: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppRadius.input),
        borderSide: const BorderSide(color: AppColors.borderLight),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppRadius.input),
        borderSide: const BorderSide(color: AppColors.borderLight),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppRadius.input),
        borderSide: const BorderSide(
          color: AppColors.primaryLightMode,
          width: 1.8,
        ),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppRadius.input),
        borderSide: const BorderSide(color: AppColors.errorLight, width: 1.2),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(AppRadius.input),
        borderSide: const BorderSide(color: AppColors.errorLight, width: 1.8),
      ),
    ),
  );
}

class AstroSelectCard extends StatelessWidget {
  const AstroSelectCard({
    super.key,
    required this.title,
    required this.selected,
    required this.onTap,
    this.subtitle,
    this.icon,
    this.titleStyle,
    this.padding,
  });
  final String title;
  final String? subtitle;
  final bool selected;
  final VoidCallback onTap;
  final IconData? icon;
  final TextStyle? titleStyle;
  final EdgeInsetsGeometry? padding;

  @override
  Widget build(BuildContext context) => InkWell(
    borderRadius: BorderRadius.circular(20),
    onTap: () {
      HapticFeedback.selectionClick();
      onTap();
    },
    child: AnimatedContainer(
      duration: AppMotion.standard,
      padding:
          padding ?? const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: selected ? AppColors.highlightSurface : AppColors.surfaceLight,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: selected ? AppColors.primaryLightMode : AppColors.borderLight,
          width: selected ? 1.5 : 1.0,
        ),
      ),
      child: Row(
        children: [
          if (icon != null) ...[
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: selected
                    ? AppColors.surfaceLight
                    : AppColors.secondaryBackground,
                shape: BoxShape.circle,
              ),
              child: Icon(
                icon,
                size: 18,
                color: selected
                    ? AppColors.primaryLightMode
                    : AppColors.textSecondaryLight,
              ),
            ),
            const SizedBox(width: 10),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.center,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style:
                      titleStyle ??
                      GoogleFonts.inter(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textPrimaryLight,
                      ),
                ),
                if (subtitle != null) ...[
                  const SizedBox(height: 3),
                  Text(
                    subtitle!,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: GoogleFonts.inter(
                      fontSize: 12,
                      color: AppColors.textSecondaryLight,
                    ),
                  ),
                ],
              ],
            ),
          ),
          AnimatedSwitcher(
            duration: AppMotion.fast,
            transitionBuilder: (child, anim) =>
                ScaleTransition(scale: anim, child: child),
            child: selected
                ? const Padding(
                    key: ValueKey('selected'),
                    padding: EdgeInsets.only(left: 8),
                    child: CircleAvatar(
                      radius: 11,
                      backgroundColor: AppColors.primaryLightMode,
                      child: Icon(Icons.check, color: Colors.white, size: 14),
                    ),
                  )
                : const SizedBox.shrink(key: ValueKey('unselected')),
          ),
        ],
      ),
    ),
  );
}

class AstroChip extends StatelessWidget {
  const AstroChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => ChoiceChip(
    label: Text(label),
    selected: selected,
    onSelected: (_) {
      HapticFeedback.selectionClick();
      onTap();
    },
    selectedColor: AppColors.highlightSurface,
    backgroundColor: AppColors.surfaceLight,
    side: BorderSide(
      color: selected ? AppColors.primaryLightMode : AppColors.borderLight,
      width: selected ? 1.2 : 1.0,
    ),
    labelStyle: GoogleFonts.inter(
      fontSize: 12.5,
      color: selected
          ? AppColors.primaryLightMode
          : AppColors.textSecondaryLight,
      fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
    ),
    shape: RoundedRectangleBorder(borderRadius: AppRadius.borderPill),
  );
}

class AstroProfileSwitcher extends StatelessWidget {
  const AstroProfileSwitcher({super.key, required this.name, this.onTap});
  final String name;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: onTap != null,
    label: 'Switch profile, current: $name',
    child: InkWell(
      onTap: onTap == null
          ? null
          : () {
              HapticFeedback.selectionClick();
              onTap?.call();
            },
      borderRadius: AppRadius.borderPill,
      child: ConstrainedBox(
        constraints: const BoxConstraints(
          minHeight: AppControlHeight.compactButton,
        ),
        child: Center(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: AppColors.softLavender,
              borderRadius: AppRadius.borderPill,
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  name,
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    color: AppColors.primaryLightMode,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(width: 2),
                const Icon(
                  Icons.keyboard_arrow_down_rounded,
                  size: 16,
                  color: AppColors.primaryLightMode,
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class AstroInsightCard extends AstroCard {
  const AstroInsightCard({
    super.key,
    required super.child,
    super.onTap,
    super.padding,
  }) : super(color: AppColors.highlightSurface, radius: AppRadius.featureCard);
}

class AstroCalendarCard extends AstroCard {
  const AstroCalendarCard({super.key, required super.child, super.onTap})
    : super(radius: AppRadius.featureCard);
}

class AstroReportCard extends StatelessWidget {
  const AstroReportCard({
    super.key,
    required this.title,
    required this.onTap,
    this.locked = false,
    this.subtitle,
    this.icon = Icons.auto_awesome_outlined,
  });
  final String title;
  final VoidCallback onTap;
  final bool locked;
  final String? subtitle;
  final IconData icon;

  @override
  Widget build(BuildContext context) => AstroCard(
    onTap: onTap,
    padding: const EdgeInsets.all(14),
    child: ConstrainedBox(
      constraints: BoxConstraints(minHeight: subtitle == null ? 62 : 78),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Icon(icon, size: 18, color: AppColors.secondary),
              Icon(
                locked
                    ? Icons.lock_outline_rounded
                    : Icons.chevron_right_rounded,
                size: 18,
                color: locked
                    ? AppColors.secondary
                    : AppColors.textSecondaryLight,
              ),
            ],
          ),
          const SizedBox(height: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: GoogleFonts.inter(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimaryLight,
                ),
              ),
              if (subtitle != null) ...[
                const SizedBox(height: 3),
                Text(
                  subtitle!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: GoogleFonts.inter(
                    fontSize: 11.5,
                    height: 1.25,
                    color: AppColors.textSecondaryLight,
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    ),
  );
}

class AstroBottomNav extends StatelessWidget {
  const AstroBottomNav({
    super.key,
    required this.currentIndex,
    required this.onTap,
  });
  final int currentIndex;
  final ValueChanged<int> onTap;
  static const _items = [
    (Icons.home_outlined, Icons.home_rounded, 'Home'),
    (Icons.calendar_month_outlined, Icons.calendar_month_rounded, 'Calendar'),
    kV1FreeLaunch
        ? (Icons.wb_sunny_outlined, Icons.wb_sunny_rounded, 'Kundli')
        : (Icons.auto_awesome_outlined, Icons.auto_awesome, 'Ask'),
    (Icons.description_outlined, Icons.description_rounded, 'Reports'),
    (Icons.person_outline_rounded, Icons.person_rounded, 'Profile'),
  ];

  @override
  Widget build(BuildContext context) => Material(
    color: AppColors.surfaceLight,
    elevation: 0,
    child: SafeArea(
      top: false,
      child: Container(
        height: AppControlHeight.bottomNav,
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: AppColors.softLavender)),
          boxShadow: [
            BoxShadow(
              color: Color(0x0D25283A),
              blurRadius: 20,
              offset: Offset(0, -5),
            ),
          ],
        ),
        child: Row(
          children: List.generate(_items.length, (index) {
            final active = currentIndex == index;
            final item = _items[index];
            final ask = index == 2;
            return Expanded(
              child: Semantics(
                button: true,
                selected: active,
                label: '${item.$3} tab',
                child: InkWell(
                  onTap: () {
                    if (!active) HapticFeedback.selectionClick();
                    onTap(index);
                  },
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      AnimatedContainer(
                        duration: AppMotion.standard,
                        width: ask ? 44 : 40,
                        height: ask ? 44 : 30,
                        transform: ask
                            ? Matrix4.translationValues(0, -2, 0)
                            : Matrix4.identity(),
                        decoration: BoxDecoration(
                          gradient: ask ? AppColors.purpleGradient : null,
                          color: ask
                              ? null
                              : active
                              ? AppColors.softLavender
                              : Colors.transparent,
                          shape: ask ? BoxShape.circle : BoxShape.rectangle,
                          borderRadius: ask ? null : BorderRadius.circular(16),
                        ),
                        child: Icon(
                          active ? item.$2 : item.$1,
                          size: 21,
                          color: ask
                              ? Colors.white
                              : active
                              ? AppColors.primaryLightMode
                              : AppColors.textSecondaryLight,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        item.$3,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: GoogleFonts.inter(
                          fontSize: 11.2,
                          height: 1.1,
                          color: active
                              ? AppColors.primaryLightMode
                              : AppColors.textSecondaryLight,
                          fontWeight: active
                              ? FontWeight.w600
                              : FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
        ),
      ),
    ),
  );
}

class AstroLoadingState extends StatefulWidget {
  const AstroLoadingState({super.key, this.label = 'Reading the stars…'});
  final String label;

  @override
  State<AstroLoadingState> createState() => _AstroLoadingStateState();
}

class _AstroLoadingStateState extends State<AstroLoadingState>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pulse;

  @override
  void initState() {
    super.initState();
    _pulse = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 950),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _pulse.stop();
      _pulse.value = 0.7;
    } else if (!_pulse.isAnimating) {
      _pulse.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: widget.label,
    liveRegion: true,
    child: AnimatedBuilder(
      animation: _pulse,
      builder: (context, _) {
        final baseColor = Color.lerp(
          AppColors.secondaryBackground,
          AppColors.softLavender,
          _pulse.value,
        )!;
        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                height: 108,
                decoration: BoxDecoration(
                  color: baseColor,
                  borderRadius: AppRadius.borderFeatureCard,
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(child: _skeletonBlock(62, baseColor)),
                  const SizedBox(width: 12),
                  Expanded(child: _skeletonBlock(62, baseColor)),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                widget.label,
                style: GoogleFonts.inter(
                  fontSize: 13,
                  color: AppColors.textSecondaryLight,
                ),
              ),
            ],
          ),
        );
      },
    ),
  );

  Widget _skeletonBlock(double height, Color color) => Container(
    height: height,
    decoration: BoxDecoration(color: color, borderRadius: AppRadius.borderCard),
  );
}

class AstroEmptyState extends StatelessWidget {
  const AstroEmptyState({
    super.key,
    required this.title,
    this.subtitle,
    this.actionLabel,
    this.onAction,
    this.icon = Icons.auto_awesome_outlined,
  });
  final String title;
  final String? subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;
  final IconData icon;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 58,
            height: 58,
            decoration: const BoxDecoration(
              color: AppColors.softLavender,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, color: AppColors.primaryLightMode, size: 27),
          ),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: GoogleFonts.inter(
              fontSize: 15.5,
              fontWeight: FontWeight.w600,
              color: AppColors.textPrimaryLight,
            ),
          ),
          if (subtitle != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                subtitle!,
                textAlign: TextAlign.center,
                style: GoogleFonts.inter(
                  fontSize: 13,
                  height: 1.4,
                  color: AppColors.textSecondaryLight,
                ),
              ),
            ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 16),
            AstroSecondaryButton(label: actionLabel!, onPressed: onAction),
          ],
        ],
      ),
    ),
  );
}

class AstroErrorState extends StatelessWidget {
  const AstroErrorState({super.key, required this.message, this.onRetry});
  final String message;
  final VoidCallback? onRetry;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: const BoxDecoration(
              color: AppColors.errorSoft,
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.error_outline_rounded,
              color: AppColors.errorLight,
              size: 27,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            'Unable to load right now',
            textAlign: TextAlign.center,
            style: GoogleFonts.inter(
              fontSize: 15.5,
              fontWeight: FontWeight.w600,
              color: AppColors.textPrimaryLight,
            ),
          ),
          const SizedBox(height: 5),
          Text(
            message,
            textAlign: TextAlign.center,
            style: GoogleFonts.inter(
              fontSize: 13,
              height: 1.4,
              color: AppColors.textSecondaryLight,
            ),
          ),
          if (onRetry != null) ...[
            const SizedBox(height: 12),
            TextButton.icon(
              onPressed: () {
                HapticFeedback.lightImpact();
                onRetry?.call();
              },
              icon: const Icon(Icons.refresh_rounded, size: 18),
              label: const Text('Try again'),
            ),
          ],
        ],
      ),
    ),
  );
}
