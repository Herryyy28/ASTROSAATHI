import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/engine/choghadiya_calculator.dart';
import '../../../../core/services/home_widget_service.dart';
import '../../../../core/services/location_service.dart';
import '../../../../core/services/share_card_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/design_tokens.dart';
import '../../../../core/widgets/astro_components.dart';

/// Live ticking Choghadiya countdown card for the Home Screen.
/// Shows the active slot, quality badge, remaining time, next auspicious
/// window, and a one-tap WhatsApp/system share button.
class LiveChoghadiyaCard extends StatefulWidget {
  const LiveChoghadiyaCard({
    super.key,
    this.sunrise,
    this.sunset,
    this.cityName,
  });

  final String? sunrise;
  final String? sunset;
  final String? cityName;

  @override
  State<LiveChoghadiyaCard> createState() => _LiveChoghadiyaCardState();
}

class _LiveChoghadiyaCardState extends State<LiveChoghadiyaCard> {
  Timer? _timer;
  late DateTime _now;
  String? _detectedCity;
  bool _locating = false;

  @override
  void initState() {
    super.initState();
    _now = DateTime.now();
    _syncWidget();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      final next = DateTime.now();
      final minuteChanged = next.minute != _now.minute;
      setState(() => _now = next);
      if (minuteChanged) _syncWidget();
    });
  }

  void _syncWidget() {
    HomeWidgetService.instance.updateTodayWidget(
      sunrise: widget.sunrise,
      sunset: widget.sunset,
      city: _detectedCity ?? widget.cityName,
    );
  }

  Future<void> _detectGpsCity() async {
    if (_locating) return;
    setState(() => _locating = true);
    final loc = await LocationService.instance.detectCurrentLocation();
    if (!mounted) return;
    setState(() {
      _locating = false;
      if (loc != null) _detectedCity = loc.cityLabel.split(',').first.trim();
    });
    if (loc != null) {
      _syncWidget();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Live Panchang synced to ${loc.cityLabel} (UTC${loc.timeZoneOffset.startsWith('-') ? '' : '+'}${loc.timeZoneOffset})',
          ),
        ),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Enable location permission to auto-detect your city.'),
        ),
      );
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  ({Color fg, Color bg, IconData icon}) _palette(ChoghadiyaQuality q) =>
      switch (q) {
        ChoghadiyaQuality.best => (
          fg: AppColors.successLight,
          bg: AppColors.successSoft,
          icon: Icons.auto_awesome_rounded,
        ),
        ChoghadiyaQuality.good => (
          fg: AppColors.infoLight,
          bg: AppColors.infoSoft,
          icon: Icons.verified_rounded,
        ),
        ChoghadiyaQuality.neutral => (
          fg: AppColors.primaryLightMode,
          bg: AppColors.softLavender,
          icon: Icons.directions_walk_rounded,
        ),
        ChoghadiyaQuality.avoid => (
          fg: AppColors.errorLight,
          bg: AppColors.errorSoft,
          icon: Icons.pause_circle_outline_rounded,
        ),
      };

  @override
  Widget build(BuildContext context) {
    final status = ChoghadiyaCalculator.computeAt(
      _now,
      sunriseText: widget.sunrise,
      sunsetText: widget.sunset,
    );
    final slot = status.current;
    final p = _palette(slot.quality);
    final nextAus = status.nextAuspicious;

    return AstroCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                decoration: BoxDecoration(
                  color: p.bg,
                  borderRadius: AppRadius.borderPill,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(p.icon, size: 13.5, color: p.fg),
                    const SizedBox(width: 5),
                    Text(
                      '${slot.isDay ? 'DAY' : 'NIGHT'} · ${slot.qualityLabel.toUpperCase()}',
                      style: GoogleFonts.inter(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.4,
                        color: p.fg,
                      ),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              IconButton(
                tooltip: 'Detect current city via GPS',
                constraints: const BoxConstraints(minWidth: 40, minHeight: 40),
                padding: EdgeInsets.zero,
                icon: _locating
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(
                        Icons.my_location_rounded,
                        size: 18,
                        color: AppColors.primaryLightMode,
                      ),
                onPressed: _detectGpsCity,
              ),
              IconButton(
                tooltip: 'Share today’s Choghadiya',
                constraints: const BoxConstraints(minWidth: 40, minHeight: 40),
                padding: EdgeInsets.zero,
                onPressed: () {
                  HapticFeedback.selectionClick();
                  ShareCardService.shareChoghadiyaSummary(
                    status: status,
                    cityName: widget.cityName,
                  );
                },
                icon: const Icon(
                  Icons.share_outlined,
                  size: 19,
                  color: AppColors.primaryLightMode,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${slot.name} Choghadiya',
                      style: GoogleFonts.playfairDisplay(
                        fontSize: 22,
                        fontWeight: FontWeight.w700,
                        height: 1.15,
                        color: AppColors.textPrimaryLight,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      slot.meaning,
                      style: GoogleFonts.inter(
                        fontSize: 12.5,
                        color: AppColors.textSecondaryLight,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    'ENDS IN',
                    style: GoogleFonts.inter(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      letterSpacing: 0.6,
                      color: AppColors.textSecondaryLight,
                    ),
                  ),
                  Text(
                    ChoghadiyaCalculator.formatCountdown(status.remaining),
                    style: AppTypography.tabular(
                      GoogleFonts.inter(
                        fontSize: 20,
                        fontWeight: FontWeight.w700,
                        color: p.fg,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 12),
          ClipRRect(
            borderRadius: AppRadius.borderPill,
            child: LinearProgressIndicator(
              value: status.progress,
              minHeight: 6,
              color: p.fg,
              backgroundColor: AppColors.secondaryBackground,
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: Text(
                  '${ChoghadiyaCalculator.formatClock(slot.start)} – ${ChoghadiyaCalculator.formatClock(slot.end)}',
                  style: AppTypography.tabular(
                    GoogleFonts.inter(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textSecondaryOnTint,
                    ),
                  ),
                ),
              ),
              Flexible(
                child: Text(
                  nextAus != null && nextAus.start != slot.start
                      ? 'Next good: ${nextAus.name} (${ChoghadiyaCalculator.formatClock(nextAus.start)})'
                      : 'Next: ${status.next.name} (${ChoghadiyaCalculator.formatClock(status.next.start)})',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTypography.tabular(
                    GoogleFonts.inter(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                      color: AppColors.primaryLightMode,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
