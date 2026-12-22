import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:intl/intl.dart';

import '../../../../core/engine/hora_timeline_calculator.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../tools/presentation/screens/namakaran_screen.dart';

/// Compact 24-hour Planetary Hora + Abhijit + Rahu / Yamaganda / Gulika bar
/// plus quick launcher for Baby Naming (Namakaran) Finder.
class DailyTimelineBar extends StatelessWidget {
  const DailyTimelineBar({super.key});

  Color _horaColor(String nature) => switch (nature) {
    'good' => AppColors.successLight,
    'caution' => AppColors.errorLight,
    _ => AppColors.primaryLightMode,
  };

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final data = HoraTimelineCalculator.computeAt(now);
    final fmt = DateFormat('h:mm a');
    final activeIdx = (now.hour - 6 + 24) % 24;

    return AstroCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.timeline_rounded,
                size: 16,
                color: AppColors.primaryLightMode,
              ),
              const SizedBox(width: 6),
              Text(
                '24H HORA & KAAL TIMELINE',
                style: GoogleFonts.inter(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.5,
                  color: AppColors.primaryLightMode,
                ),
              ),
              const Spacer(),
              Text(
                'Now: ${data.currentHora.planet} Hora',
                style: GoogleFonts.inter(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: _horaColor(data.currentHora.nature),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          // 24-hour visual bar
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: Row(
              children: List.generate(data.horas.length, (i) {
                final h = data.horas[i];
                final isNow = i == activeIdx;
                return Expanded(
                  child: Container(
                    height: isNow ? 18 : 12,
                    margin: const EdgeInsets.symmetric(horizontal: 0.5),
                    color: _horaColor(
                      h.nature,
                    ).withValues(alpha: isNow ? 1.0 : 0.45),
                  ),
                );
              }),
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              _chip(
                'Abhijit',
                '${fmt.format(data.abhijit.start)}–${fmt.format(data.abhijit.end)}',
                AppColors.successLight,
              ),
              _chip(
                'Rahu',
                '${fmt.format(data.rahuKaal.start)}–${fmt.format(data.rahuKaal.end)}',
                AppColors.errorLight,
              ),
              _chip(
                'Yamaganda',
                '${fmt.format(data.yamaganda.start)}–${fmt.format(data.yamaganda.end)}',
                AppColors.warningLight,
              ),
              _chip(
                'Gulika',
                '${fmt.format(data.gulikaKaal.start)}–${fmt.format(data.gulikaKaal.end)}',
                AppColors.secondary,
              ),
            ],
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              icon: const Icon(Icons.child_friendly_rounded, size: 16),
              label: const Text('Baby Naming (Namakaran) Syllable Finder'),
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.primaryLightMode,
              ),
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const NamakaranScreen()),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _chip(String label, String time, Color color) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
    decoration: BoxDecoration(
      color: color.withValues(alpha: 0.1),
      borderRadius: BorderRadius.circular(8),
    ),
    child: Text(
      '$label: $time',
      style: TextStyle(
        fontSize: 10.5,
        fontWeight: FontWeight.w700,
        color: color,
      ),
    ),
  );
}
