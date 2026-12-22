import 'package:flutter/foundation.dart';
import 'package:local_auth/local_auth.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Real fingerprint / face / device PIN lock powered by `local_auth`.
/// Safe no-op on Web/desktop widget tests.
class BiometricLockService {
  BiometricLockService._();
  static final BiometricLockService instance = BiometricLockService._();

  static const _prefKey = 'app_biometric_lock_enabled_v1';
  final LocalAuthentication _auth = LocalAuthentication();

  bool get isSupported =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  Future<bool> isLockEnabled() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_prefKey) ?? false;
  }

  Future<void> setLockEnabled(bool enabled) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_prefKey, enabled);
  }

  Future<bool> canCheckBiometrics() async {
    if (!isSupported) return false;
    try {
      return await _auth.canCheckBiometrics || await _auth.isDeviceSupported();
    } catch (e) {
      debugPrint('Biometric check failed: $e');
      return false;
    }
  }

  Future<bool> authenticate({
    String reason = 'Unlock AstroSaathi to view your private Kundli & chats',
  }) async {
    if (!isSupported) return true;
    try {
      final supported = await canCheckBiometrics();
      if (!supported) return true;
      return await _auth.authenticate(
        localizedReason: reason,
        biometricOnly: false,
        persistAcrossBackgrounding: true,
      );
    } catch (e) {
      debugPrint('Biometric auth error: $e');
      return false;
    }
  }
}
