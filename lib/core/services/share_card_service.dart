import 'package:share_plus/share_plus.dart';

import '../engine/choghadiya_calculator.dart';
import '../engine/models/panchang_data.dart';

/// Branded one-tap sharing helper (WhatsApp / Telegram / System Share) for
/// Choghadiya, Panchang, Kundli summary, and Gun Milan match cards.
class ShareCardService {
  const ShareCardService._();

  static const _footer =
      '\n\n— Shared via AstroSaathi (Your Daily Vedic Companion)';

  static Future<void> shareChoghadiyaSummary({
    required ChoghadiyaStatus status,
    String? cityName,
  }) async {
    final slot = status.current;
    final place = (cityName != null && cityName.trim().isNotEmpty)
        ? ' (${cityName.split(',').first.trim()})'
        : '';
    final nextAus = status.nextAuspicious;
    final lines = <String>[
      '✨ Today’s Choghadiya$place',
      '',
      '• Now: ${slot.name} (${slot.qualityLabel})',
      '• Guidance: ${slot.meaning}',
      '• Window: ${ChoghadiyaCalculator.formatClock(slot.start)} – ${ChoghadiyaCalculator.formatClock(slot.end)}',
      '• Ends in: ${ChoghadiyaCalculator.formatCountdown(status.remaining)}',
      if (nextAus != null && nextAus.start != slot.start)
        '• Next Auspicious: ${nextAus.name} at ${ChoghadiyaCalculator.formatClock(nextAus.start)}',
    ];
    await Share.share('${lines.join('\n')}$_footer');
  }

  static Future<void> sharePanchangSummary({
    required PanchangData panchang,
    String? cityName,
  }) async {
    final place = (cityName != null && cityName.trim().isNotEmpty)
        ? ' · ${cityName.split(',').first.trim()}'
        : '';
    final rahu = panchang.rahuKaal != null
        ? '${panchang.rahuKaal!.start} – ${panchang.rahuKaal!.end}'
        : '—';
    final text = [
      '🙏 Today’s Vedic Panchang$place',
      '',
      '• Vara: ${panchang.vara}',
      '• Tithi: ${panchang.tithi}',
      '• Nakshatra: ${panchang.nakshatra}',
      '• Yoga: ${panchang.yoga}',
      '• Karana: ${panchang.karana}',
      '• Sunrise / Sunset: ${panchang.sunrise} / ${panchang.sunset}',
      '• Rahu Kaal: $rahu',
    ].join('\n');
    await Share.share('$text$_footer');
  }

  static Future<void> shareKundliSummary({
    required String name,
    required String dob,
    required String birthTime,
    required String birthPlace,
    String? moonSign,
    String? ascendant,
    String? nakshatra,
  }) async {
    final lines = <String>[
      '🕉️ Vedic Kundli Summary — $name',
      '',
      '• Date: $dob',
      '• Time: $birthTime',
      '• Place: $birthPlace',
      if (moonSign != null && moonSign.isNotEmpty) '• Moon Sign (Rashi): $moonSign',
      if (ascendant != null && ascendant.isNotEmpty) '• Lagna (Ascendant): $ascendant',
      if (nakshatra != null && nakshatra.isNotEmpty) '• Birth Nakshatra: $nakshatra',
    ];
    await Share.share('${lines.join('\n')}$_footer');
  }

  static Future<void> shareMatchSummary({
    required String nameA,
    required String nameB,
    required double scoreOutOf36,
    required String verdict,
  }) async {
    final text = [
      '💞 Ashtakoota Gun Milan',
      '',
      '• Pair: $nameA & $nameB',
      '• Score: ${scoreOutOf36.toStringAsFixed(1)} / 36 Gunas',
      '• Compatibility: $verdict',
    ].join('\n');
    await Share.share('$text$_footer');
  }
}
