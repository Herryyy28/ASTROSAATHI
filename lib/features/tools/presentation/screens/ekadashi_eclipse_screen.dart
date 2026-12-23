import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/services/notification_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_components.dart';

/// Displays real upcoming **Ekadashi Parana windows** & **Solar/Lunar Eclipses**
/// calculated by `astronomy-engine` on the backend, with 1-tap reminders.
class EkadashiEclipseScreen extends StatefulWidget {
  const EkadashiEclipseScreen({super.key});

  @override
  State<EkadashiEclipseScreen> createState() => _EkadashiEclipseScreenState();
}

class _EkadashiEclipseScreenState extends State<EkadashiEclipseScreen> {
  Future<Map<String, dynamic>>? _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<Map<String, dynamic>> _load() async {
    const envUrl = String.fromEnvironment('API_BASE_URL');
    final base = (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl).replaceAll(
      RegExp(r'/+$'),
      '',
    );
    final res = await http
        .get(Uri.parse('$base/ephemeris/ekadashi-eclipses'))
        .timeout(const Duration(seconds: 10));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      return jsonDecode(res.body) as Map<String, dynamic>;
    }
    throw Exception('Unable to fetch ephemeris (${res.statusCode})');
  }

  String _fmtIst(String iso) {
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return iso;
    return DateFormat('dd MMM yyyy · h:mm a').format(dt);
  }

  @override
  Widget build(BuildContext context) {
    return AstroDetailScaffold(
      title: 'Ekadashi & Eclipses',
      subtitle: 'Astronomical Parana windows & Grahan timings (local time).',
      child: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState == ConnectionState.waiting) {
            return const Padding(
              padding: EdgeInsets.all(40),
              child: Center(child: CircularProgressIndicator()),
            );
          }
          if (snap.hasError || !snap.hasData) {
            return AstroErrorState(
              message: 'Could not load live eclipse & Ekadashi timings.',
              onRetry: () => setState(() => _future = _load()),
            );
          }
          final ekadashis =
              (snap.data!['ekadashis'] as List?)
                  ?.whereType<Map<String, dynamic>>()
                  .toList() ??
              const [];
          final eclipses =
              (snap.data!['eclipses'] as List?)
                  ?.whereType<Map<String, dynamic>>()
                  .toList() ??
              const [];

          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Upcoming Ekadashi & Parana',
                style: GoogleFonts.playfairDisplay(
                  fontSize: 19,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primaryLightMode,
                ),
              ),
              const SizedBox(height: 10),
              ...ekadashis.asMap().entries.map((entry) {
                final i = entry.key;
                final e = entry.value;
                final paranaStart = DateTime.tryParse(
                  e['paranaStartUtc']?.toString() ?? '',
                )?.toLocal();
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: AstroCard(
                    padding: const EdgeInsets.all(14),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                e['paksha']?.toString() ?? 'Ekadashi',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 14,
                                ),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                'Tithi Ends: ${_fmtIst(e['ekadashiEndUtc']?.toString() ?? '')}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textSecondaryLight,
                                ),
                              ),
                              Text(
                                'Parana Window: ${_fmtIst(e['paranaStartUtc']?.toString() ?? '')}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.successLight,
                                ),
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          tooltip: 'Remind for Parana',
                          icon: const Icon(
                            Icons.notification_add_rounded,
                            color: AppColors.primaryLightMode,
                          ),
                          onPressed: paranaStart == null
                              ? null
                              : () async {
                                  await NotificationService.instance
                                      .scheduleNotification(
                                        id: 9400 + i,
                                        title:
                                            '${e['paksha'] ?? 'Ekadashi'} Parana',
                                        body:
                                            'Break fast window begins soon (${DateFormat('h:mm a').format(paranaStart)}).',
                                        scheduledDate: paranaStart.subtract(
                                          const Duration(minutes: 30),
                                        ),
                                      );
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      const SnackBar(
                                        content: Text(
                                          'Ekadashi Parana reminder scheduled!',
                                        ),
                                      ),
                                    );
                                  }
                                },
                        ),
                      ],
                    ),
                  ),
                );
              }),
              const SizedBox(height: 18),
              Text(
                'Upcoming Surya & Chandra Grahan',
                style: GoogleFonts.playfairDisplay(
                  fontSize: 19,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primaryLightMode,
                ),
              ),
              const SizedBox(height: 10),
              ...eclipses.map(
                (ec) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: AstroCard(
                    padding: const EdgeInsets.all(14),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppColors.softLavender,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Icon(
                            (ec['type']?.toString() ?? '').contains('Solar')
                                ? Icons.wb_sunny_outlined
                                : Icons.brightness_3_outlined,
                            color: AppColors.primaryLightMode,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${ec['type']} · ${ec['kind']}',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 13.5,
                                ),
                              ),
                              Text(
                                'Peak: ${_fmtIst(ec['peakUtc']?.toString() ?? '')}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textSecondaryLight,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
