import 'package:firebase_analytics/firebase_analytics.dart';
import 'package:firebase_crashlytics/firebase_crashlytics.dart';
import 'package:flutter/foundation.dart';

/// Unified Firebase Crashlytics + Funnel Analytics wrapper.
/// Safe no-op on Web/desktop widget tests where Crashlytics is unsupported.
class TelemetryService {
  TelemetryService._();
  static final TelemetryService instance = TelemetryService._();

  FirebaseAnalytics? _analytics;
  bool get _crashlyticsSupported =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  Future<void> initialize() async {
    try {
      _analytics = FirebaseAnalytics.instance;
    } catch (e) {
      debugPrint('Analytics init skipped: $e');
    }

    if (_crashlyticsSupported) {
      try {
        await FirebaseCrashlytics.instance.setCrashlyticsCollectionEnabled(
          !kDebugMode,
        );
        FlutterError.onError = (details) {
          FlutterError.presentError(details);
          FirebaseCrashlytics.instance.recordFlutterFatalError(details);
        };
        PlatformDispatcher.instance.onError = (error, stack) {
          FirebaseCrashlytics.instance.recordError(error, stack, fatal: true);
          return true;
        };
        debugPrint('TelemetryService: Crashlytics & Analytics ready.');
      } catch (e) {
        debugPrint('Crashlytics init skipped: $e');
      }
    }
  }

  Future<void> setUserId(String? uid) async {
    try {
      await _analytics?.setUserId(id: uid);
      if (_crashlyticsSupported && uid != null) {
        await FirebaseCrashlytics.instance.setUserIdentifier(uid);
      }
    } catch (_) {}
  }

  Future<void> logEvent(
    String name, {
    Map<String, Object>? parameters,
  }) async {
    try {
      await _analytics?.logEvent(name: name, parameters: parameters);
    } catch (e) {
      debugPrint('Analytics logEvent($name) skipped: $e');
    }
  }

  Future<void> recordError(Object error, StackTrace stack, {String? reason}) async {
    if (!_crashlyticsSupported) return;
    try {
      await FirebaseCrashlytics.instance.recordError(
        error,
        stack,
        reason: reason,
      );
    } catch (_) {}
  }
}
