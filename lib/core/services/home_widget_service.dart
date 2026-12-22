import 'package:flutter/foundation.dart';
import 'package:home_widget/home_widget.dart';
import 'package:intl/intl.dart';

import '../engine/choghadiya_calculator.dart';

/// Updates the Android Home Screen Widget (`AstroSaathiWidgetProvider`) with
/// today's live Choghadiya, Tithi, Nakshatra, and Rahu Kaal.
class HomeWidgetService {
  HomeWidgetService._();
  static final HomeWidgetService instance = HomeWidgetService._();

  static const String _androidProvider = 'AstroSaathiWidgetProvider';

  bool get isSupported =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  Future<void> updateTodayWidget({
    String? tithi,
    String? nakshatra,
    String? rahuKaal,
    String? sunrise,
    String? sunset,
    String? city,
  }) async {
    if (!isSupported) return;
    try {
      final status = ChoghadiyaCalculator.computeAt(
        DateTime.now(),
        sunriseText: sunrise,
        sunsetText: sunset,
      );
      final fmt = DateFormat('h:mm a');
      final slotLabel =
          '${status.current.name} (${status.current.qualityLabel})';
      final slotTime =
          '${fmt.format(status.current.start)} – ${fmt.format(status.current.end)}';

      await Future.wait([
        HomeWidget.saveWidgetData<String>(
          'widget_title',
          city != null && city.isNotEmpty
              ? 'AstroSaathi · $city'
              : 'AstroSaathi Today',
        ),
        HomeWidget.saveWidgetData<String>('widget_choghadiya', slotLabel),
        HomeWidget.saveWidgetData<String>('widget_choghadiya_time', slotTime),
        HomeWidget.saveWidgetData<String>(
          'widget_tithi',
          (tithi != null && tithi.isNotEmpty) ? tithi : 'Open app for Tithi',
        ),
        HomeWidget.saveWidgetData<String>(
          'widget_nakshatra',
          (nakshatra != null && nakshatra.isNotEmpty) ? nakshatra : '—',
        ),
        HomeWidget.saveWidgetData<String>(
          'widget_rahu',
          (rahuKaal != null && rahuKaal.isNotEmpty) ? rahuKaal : '—',
        ),
      ]);
      await HomeWidget.updateWidget(androidName: _androidProvider);
    } catch (e) {
      debugPrint('HomeWidget update skipped: $e');
    }
  }
}
