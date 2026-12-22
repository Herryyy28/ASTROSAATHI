import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest_all.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

/// Real on-device notification service powered by `flutter_local_notifications`.
/// Schedules daily Vedic alerts (Morning Panchang, Rahu Kaal, Abhijit Muhurat,
/// Evening Check-In) with zero server cost. Safe no-op on Web/desktop tests.
class NotificationService {
  NotificationService._internal();
  static final NotificationService instance = NotificationService._internal();

  static const int morningPanchangId = 9001;
  static const int rahuKaalId = 9002;
  static const int abhijitMuhuratId = 9003;
  static const int eveningCheckInId = 9004;

  static const _channelId = 'astrosaathi_daily_vedic';
  static const _channelName = 'Daily Vedic Alerts';
  static const _channelDesc =
      'Morning Panchang, Rahu Kaal warnings, and Abhijit Muhurat alerts.';

  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  bool _isInitialized = false;
  final Map<int, DateTime> _scheduledTimers = {};

  bool get _supportedPlatform =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  NotificationDetails get _defaultDetails => const NotificationDetails(
    android: AndroidNotificationDetails(
      _channelId,
      _channelName,
      channelDescription: _channelDesc,
      importance: Importance.high,
      priority: Priority.high,
      icon: '@mipmap/ic_launcher',
    ),
  );

  Future<void> initialize() async {
    if (_isInitialized) return;
    _isInitialized = true;
    if (!_supportedPlatform) return;

    try {
      tz_data.initializeTimeZones();
      const androidSettings = AndroidInitializationSettings(
        '@mipmap/ic_launcher',
      );
      await _plugin.initialize(
        settings: const InitializationSettings(android: androidSettings),
      );
      await _plugin
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >()
          ?.requestNotificationsPermission();
      debugPrint('NotificationService initialized (Android local alerts).');
    } catch (e) {
      debugPrint('NotificationService init skipped: $e');
    }
  }

  Future<void> showImmediateNotification({
    required int id,
    required String title,
    required String body,
    String? payload,
  }) async {
    if (!_supportedPlatform || !_isInitialized) {
      debugPrint('[Notification #$id] $title — $body');
      return;
    }
    try {
      await _plugin.show(
        id: id,
        title: title,
        body: body,
        notificationDetails: _defaultDetails,
        payload: payload,
      );
    } catch (e) {
      debugPrint('Notification show failed: $e');
    }
  }

  Future<void> scheduleNotification({
    required int id,
    required String title,
    required String body,
    required DateTime scheduledDate,
    String? payload,
  }) async {
    if (scheduledDate.isBefore(DateTime.now())) return;
    _scheduledTimers[id] = scheduledDate;
    if (!_supportedPlatform || !_isInitialized) return;

    try {
      await _plugin.zonedSchedule(
        id: id,
        title: title,
        body: body,
        scheduledDate: tz.TZDateTime.from(scheduledDate, tz.local),
        notificationDetails: _defaultDetails,
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
        payload: payload,
      );
    } catch (e) {
      debugPrint('Notification schedule failed: $e');
    }
  }

  /// Syncs recurring daily Vedic alerts with user toggles in AstroRemindersScreen.
  Future<void> syncDailyVedicAlerts({
    required bool morningPanchang,
    required bool rahuKaal,
    required bool shubhMuhurat,
    required bool dailyCheckIn,
  }) async {
    if (!_supportedPlatform) return;
    await initialize();

    if (morningPanchang) {
      await _scheduleDaily(
        id: morningPanchangId,
        hour: 7,
        minute: 0,
        title: 'Today’s Panchang & Muhurat',
        body: 'Check today’s Tithi, Nakshatra, and auspicious Choghadiya.',
      );
    } else {
      await cancelNotification(morningPanchangId);
    }

    if (rahuKaal) {
      final now = DateTime.now();
      final rahuStart = _approxRahuKaalStart(now.weekday);
      final alertMinute = rahuStart.minute - 15;
      final hour = alertMinute < 0 ? rahuStart.hour - 1 : rahuStart.hour;
      final min = alertMinute < 0 ? alertMinute + 60 : alertMinute;
      await _scheduleDaily(
        id: rahuKaalId,
        hour: hour,
        minute: min,
        title: 'Rahu Kaal starts in 15 min',
        body: 'Consider wrapping up important starts for the next 90 minutes.',
      );
    } else {
      await cancelNotification(rahuKaalId);
    }

    if (shubhMuhurat) {
      await _scheduleDaily(
        id: abhijitMuhuratId,
        hour: 11,
        minute: 45,
        title: 'Abhijit Muhurat begins soon',
        body: 'Midday auspicious window (~11:45 AM – 12:35 PM) is ideal for key work.',
      );
    } else {
      await cancelNotification(abhijitMuhuratId);
    }

    if (dailyCheckIn) {
      await _scheduleDaily(
        id: eveningCheckInId,
        hour: 20,
        minute: 30,
        title: 'Evening Vedic reflection',
        body: 'Review tomorrow’s Tithi, Vrat, and auspicious timings.',
      );
    } else {
      await cancelNotification(eveningCheckInId);
    }
  }

  Future<void> _scheduleDaily({
    required int id,
    required int hour,
    required int minute,
    required String title,
    required String body,
  }) async {
    try {
      final now = tz.TZDateTime.now(tz.local);
      var scheduled = tz.TZDateTime(
        tz.local,
        now.year,
        now.month,
        now.day,
        hour,
        minute,
      );
      if (scheduled.isBefore(now)) {
        scheduled = scheduled.add(const Duration(days: 1));
      }
      _scheduledTimers[id] = scheduled;
      await _plugin.zonedSchedule(
        id: id,
        title: title,
        body: body,
        scheduledDate: scheduled,
        notificationDetails: _defaultDetails,
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
        matchDateTimeComponents: DateTimeComponents.time,
      );
    } catch (e) {
      debugPrint('Daily alert schedule failed (#$id): $e');
    }
  }

  /// Traditional weekday Rahu Kaal start times (~06:00 sunrise baseline).
  ({int hour, int minute}) _approxRahuKaalStart(int weekday) => switch (weekday) {
    DateTime.monday => (hour: 7, minute: 30),
    DateTime.tuesday => (hour: 15, minute: 0),
    DateTime.wednesday => (hour: 12, minute: 0),
    DateTime.thursday => (hour: 13, minute: 30),
    DateTime.friday => (hour: 10, minute: 30),
    DateTime.saturday => (hour: 9, minute: 0),
    _ => (hour: 16, minute: 30), // Sunday
  };

  Future<void> cancelNotification(int id) async {
    _scheduledTimers.remove(id);
    if (!_supportedPlatform || !_isInitialized) return;
    try {
      await _plugin.cancel(id: id);
    } catch (_) {}
  }

  bool isScheduled(int id) => _scheduledTimers.containsKey(id);
}
