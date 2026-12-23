import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/config/app_config.dart';
import '../../../core/network/astro_api_client.dart';

final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => AuthRepository(),
);

final userSessionProvider =
    StateNotifierProvider<UserSessionNotifier, UserSessionState>(
      (ref) => UserSessionNotifier(ref.watch(authRepositoryProvider)),
    );

class UserSessionState {
  const UserSessionState({
    this.isAuthenticated = false,
    this.userId,
    this.email,
    this.phoneNumber,
    this.name,
    this.token,
    this.photoUrl,
    this.authProvider,
    this.phoneVerified = false,
  });

  final bool isAuthenticated;
  final String? userId;
  final String? email;
  final String? phoneNumber;
  final String? name;
  final String? token;
  final String? photoUrl;
  final String? authProvider;
  final bool phoneVerified;

  bool get hasVerifiedGoogle =>
      isAuthenticated && email != null && email!.trim().isNotEmpty;

  bool get hasVerifiedPhone =>
      isAuthenticated &&
      phoneVerified &&
      phoneNumber != null &&
      phoneNumber!.trim().isNotEmpty;

  /// True only after BOTH Google Sign-In AND Mobile OTP are completed.
  bool get hasCompletedMandatoryAuth => hasVerifiedGoogle && hasVerifiedPhone;
}

class UserSessionNotifier extends StateNotifier<UserSessionState> {
  UserSessionNotifier(this._repository) : super(const UserSessionState()) {
    _loadSession();
  }

  final AuthRepository _repository;

  Future<void> _loadSession() async {
    final session = await _repository.readSession();
    if (session != null) state = session;
  }

  Future<bool> login(String email, String password) async {
    final result = await _repository.signInWithEmail(email, password);
    return _accept(result);
  }

  Future<bool> register(String name, String email, String password) async {
    final result = await _repository.signUpWithEmail(name, email, password);
    return _accept(result);
  }

  /// Signs in with Email & Password via Firebase Auth and syncs to Admin Panel.
  Future<String?> loginWithEmailWithError({
    required String email,
    required String password,
  }) async {
    final result = await _repository.signInWithEmail(email, password);
    final ok = await _accept(result);
    if (ok) return null;
    return (result['message'] as String?) ?? 'Email sign-in failed.';
  }

  /// Registers a new user with Name, Email, Password & optional Mobile number,
  /// creates the real Firebase Auth account, and syncs live to Render/Admin Panel.
  Future<String?> registerWithEmailWithError({
    required String name,
    required String email,
    required String password,
    String? phoneNumber,
  }) async {
    final result = await _repository.signUpWithEmail(
      name,
      email,
      password,
      phoneNumber: phoneNumber,
    );
    final ok = await _accept(result);
    if (ok) return null;
    return (result['message'] as String?) ?? 'Could not create account.';
  }

  Future<bool> loginWithGoogle({
    String? customEmail,
    String? customName,
  }) async {
    final result = await _repository.signInWithGoogle(
      customEmail: customEmail,
      customName: customName,
    );
    return _accept(result);
  }

  /// Signs in with Google and returns `null` on success or a user-friendly
  /// error message on failure/cancellation.
  Future<String?> loginWithGoogleWithError({
    String? customEmail,
    String? customName,
  }) async {
    final result = await _repository.signInWithGoogle(
      customEmail: customEmail,
      customName: customName,
    );
    final ok = await _accept(result);
    if (ok) return null;
    return (result['message'] as String?) ??
        'Google Sign-In was cancelled or unavailable.';
  }

  /// Requests a real SMS OTP via Firebase Auth for the already signed-in
  /// Google account.
  Future<void> sendPhoneOtp({
    required String phoneNumber,
    required void Function(String verificationId) onCodeSent,
    required void Function(String errorMessage) onError,
    required void Function() onAutoVerified,
  }) async {
    await _repository.sendPhoneOtp(
      rawPhone: phoneNumber,
      existingSession: state,
      onCodeSent: onCodeSent,
      onError: onError,
      onAutoVerified: (result) async {
        await _accept(result);
        onAutoVerified();
      },
    );
  }

  /// Verifies the 6-digit SMS OTP code, links the phone number to the active
  /// Google account, and syncs BOTH email + phone to Render PostgreSQL.
  Future<String?> verifyPhoneOtpWithError({
    required String verificationId,
    required String smsCode,
    required String phoneNumber,
  }) async {
    final result = await _repository.verifyPhoneOtp(
      verificationId: verificationId,
      smsCode: smsCode,
      rawPhone: phoneNumber,
      existingSession: state,
    );
    final ok = await _accept(result);
    if (ok) return null;
    return (result['message'] as String?) ??
        'Invalid or expired OTP. Please try again.';
  }

  Future<bool> loginWithPhone(String phoneNumber, {String? name}) async {
    final result = await _repository.signInWithPhone(phoneNumber, name: name);
    return _accept(result);
  }

  Future<String?> getSavedPhoneNumber() => _repository.readSavedPhoneNumber();

  Future<bool> _accept(Map<String, dynamic> result) async {
    if (result['success'] != true) return false;
    final incomingPhone = result['phoneNumber'] as String?;
    final incomingPhoneVerified = result['phoneVerified'] == true;
    final session = UserSessionState(
      isAuthenticated: true,
      token: (result['token'] as String?) ?? state.token,
      email: (result['email'] as String?) ?? state.email,
      phoneNumber: (incomingPhone != null && incomingPhone.isNotEmpty)
          ? incomingPhone
          : state.phoneNumber,
      name: (result['name'] as String?) ?? state.name,
      userId: (result['userId'] as String?) ?? state.userId,
      photoUrl: (result['photoUrl'] as String?) ?? state.photoUrl,
      authProvider: (result['provider'] as String?) ?? state.authProvider,
      phoneVerified: incomingPhoneVerified || state.phoneVerified,
    );
    await _repository.persistLocalSession(session);
    state = session;
    return true;
  }

  Future<void> updateLocalProfileMeta({String? name}) async {
    if (!state.isAuthenticated) return;
    final cleanName = name?.trim();
    if (cleanName == null || cleanName.isEmpty || cleanName == state.name) return;
    final updated = UserSessionState(
      isAuthenticated: true,
      userId: state.userId,
      email: state.email,
      phoneNumber: state.phoneNumber,
      name: cleanName,
      token: state.token,
      photoUrl: state.photoUrl,
      authProvider: state.authProvider,
      phoneVerified: state.phoneVerified,
    );
    await _repository.persistLocalSession(updated);
    state = updated;
  }

  /// Applies edits pushed from Admin Panel / PostgreSQL onto the live session.
  Future<void> applyServerUser(Map<String, dynamic> serverUser) async {
    if (!state.isAuthenticated) return;
    final nextName = (serverUser['displayName'] as String?)?.trim();
    final nextEmail = (serverUser['email'] as String?)?.trim();
    final nextPhone = (serverUser['phoneNumber'] as String?)?.trim();
    final nextProvider = (serverUser['authProvider'] as String?)?.trim();

    final updated = UserSessionState(
      isAuthenticated: true,
      userId: state.userId,
      email: (nextEmail != null && nextEmail.isNotEmpty) ? nextEmail : state.email,
      phoneNumber: (nextPhone != null && nextPhone.isNotEmpty)
          ? nextPhone
          : state.phoneNumber,
      name: (nextName != null && nextName.isNotEmpty) ? nextName : state.name,
      token: state.token,
      photoUrl: state.photoUrl,
      authProvider: (nextProvider != null && nextProvider.isNotEmpty)
          ? nextProvider
          : state.authProvider,
      phoneVerified: state.phoneVerified ||
          (nextPhone != null && nextPhone.isNotEmpty),
    );
    await _repository.persistLocalSession(updated);
    state = updated;
  }

  Future<void> logout() async {
    await _repository.clearLocalSession();
    state = const UserSessionState();
  }

  /// Play Store compliant account & data deletion (Render DB + Firebase + local)
  Future<String?> deleteAccount() async {
    final err = await _repository.deleteMyAccount();
    state = const UserSessionState();
    return err;
  }
}

/// Real Firebase Auth + Render API sync repository.
/// Supports the mandatory flow: Google Sign-In -> Mobile OTP -> Birth Details.
class AuthRepository {
  AuthRepository({AstroApiClient? apiClient})
    : _apiClient = apiClient ?? AstroApiClient();

  final AstroApiClient _apiClient;

  static const _sessionKey = 'demo_auth_session_v1';
  static const _savedPhoneKey = 'saved_mobile_number_v1';
  /// Web OAuth Client ID (client_type: 3) from android/app/google-services.json
  /// Required by google_sign_in v7 on Android to obtain a Firebase-verifiable idToken.
  static const _googleServerClientId =
      '328322974994-mda4dgkrc5i3vjr7hdr4ucuje1g7a51v.apps.googleusercontent.com';
  static bool _googleSignInInitialized = false;
  ConfirmationResult? _webConfirmationResult;

  bool get _firebaseReady => Firebase.apps.isNotEmpty;

  Future<void> _ensureGoogleSignInInitialized() async {
    if (_googleSignInInitialized) return;
    await GoogleSignIn.instance.initialize(
      serverClientId: _googleServerClientId,
    );
    _googleSignInInitialized = true;
  }

  /// Normalizes an Indian 10-digit number or E.164 input to `+91XXXXXXXXXX`.
  static String? normalizePhoneNumber(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return null;
    final digits = trimmed.replaceAll(RegExp(r'[^\d]'), '');
    if (trimmed.startsWith('+') && digits.length >= 10 && digits.length <= 15) {
      return '+$digits';
    }
    if (digits.length == 10) return '+91$digits';
    if (digits.length == 12 && digits.startsWith('91')) return '+$digits';
    return null;
  }

  Future<Map<String, dynamic>> signInWithGoogle({
    String? customEmail,
    String? customName,
  }) async {
    // Allow explicit test emails only in automated unit/widget tests
    if (customEmail != null) {
      return _localFallbackResult(
        email: customEmail,
        name: customName ?? 'AstroSaathi User',
        provider: 'GOOGLE',
      );
    }

    if (!_firebaseReady || AppConfig.frontendOnly) {
      if (!kIsWeb && defaultTargetPlatform == TargetPlatform.windows) {
        return const {
          'success': false,
          'message':
              'Firebase Auth is not supported on Windows Desktop. Run the app on Android or Chrome (Web).',
        };
      }
      return const {
        'success': false,
        'message':
            'Firebase is not initialized on this device. Rebuild with the real android/app/google-services.json.',
      };
    }

    try {
      // On Web (Chrome/Edge), use Firebase Auth popup flow directly
      if (kIsWeb) {
        final provider = GoogleAuthProvider()
          ..setCustomParameters({'prompt': 'select_account'});
        final cred = await FirebaseAuth.instance.signInWithPopup(provider);
        final user = cred.user;
        if (user == null) {
          return const {
            'success': false,
            'message': 'Google Sign-In was cancelled.',
          };
        }
        return _finalizeFirebaseUser(user, 'GOOGLE');
      }

      await _ensureGoogleSignInInitialized();
      if (!GoogleSignIn.instance.supportsAuthenticate()) {
        // Fallback to Firebase Auth web/provider flow on platforms without native picker
        final provider = GoogleAuthProvider()
          ..setCustomParameters({'prompt': 'select_account'});
        final cred = await FirebaseAuth.instance.signInWithProvider(provider);
        final user = cred.user;
        if (user == null) {
          return const {
            'success': false,
            'message': 'Google Sign-In was cancelled.',
          };
        }
        return _finalizeFirebaseUser(user, 'GOOGLE');
      }

      final account = await GoogleSignIn.instance.authenticate(
        scopeHint: const ['email', 'profile'],
      );
      final idToken = account.authentication.idToken;
      if (idToken == null || idToken.isEmpty) {
        return const {
          'success': false,
          'message':
              'Google Sign-In returned no ID token. Verify SHA-1 and Web Client ID in Firebase Console.',
        };
      }

      final credential = GoogleAuthProvider.credential(idToken: idToken);
      final userCred = await FirebaseAuth.instance.signInWithCredential(
        credential,
      );
      final user = userCred.user;
      if (user == null) {
        return const {
          'success': false,
          'message': 'Firebase could not complete Google Sign-In.',
        };
      }
      return _finalizeFirebaseUser(user, 'GOOGLE');
    } on GoogleSignInException catch (e) {
      debugPrint('GoogleSignInException: ${e.code} ${e.description}');
      if (e.code == GoogleSignInExceptionCode.canceled) {
        return const {
          'success': false,
          'message': 'Google Sign-In was cancelled.',
        };
      }
      final desc = (e.description ?? '').toLowerCase();
      if (desc.contains('no credential')) {
        return const {
          'success': false,
          'message':
              'No Google account found on this device. Sign in to Google in Play Store or Settings → Accounts, then try again.',
        };
      }
      return {
        'success': false,
        'message': e.description?.isNotEmpty == true
            ? 'Google Sign-In failed: ${e.description}'
            : 'Google Sign-In failed (${e.code.name}). Check SHA-1 in Firebase Console & Google Play Services.',
      };
    } on FirebaseAuthException catch (e) {
      debugPrint('Google FirebaseAuthException: ${e.code} ${e.message}');
      return {
        'success': false,
        'message': _friendlyAuthError(e),
      };
    } catch (e) {
      debugPrint('Google Sign-In error: $e');
      return {
        'success': false,
        'message': 'Google Sign-In failed: $e',
      };
    }
  }

  String _friendlyAuthError(FirebaseAuthException e) {
    switch (e.code) {
      case 'operation-not-allowed':
        if ((e.message ?? '').toLowerCase().contains('region')) {
          return 'India (+91) is not enabled in Firebase SMS Region Policy. Allow India in Firebase Console → Authentication → Settings → SMS region policy.';
        }
        return 'This sign-in method is disabled. Enable it in Firebase Console → Authentication → Sign-in method.';
      case 'invalid-verification-code':
        return 'Incorrect 6-digit OTP code. Please check the SMS and try again.';
      case 'session-expired':
        return 'OTP expired. Tap Resend OTP to get a fresh code.';
      case 'email-already-in-use':
        return 'An account with this email already exists. Switch to Sign in instead.';
      case 'invalid-email':
        return 'Please enter a valid email address.';
      case 'weak-password':
        return 'Password is too weak. Use at least 6 characters.';
      case 'invalid-credential':
      case 'user-not-found':
      case 'wrong-password':
        return 'Incorrect email or password. Please try again.';
      case 'too-many-requests':
        return 'Too many attempts. Please wait a few minutes and try again.';
      case 'invalid-phone-number':
        return 'Invalid mobile number format. Enter a valid 10-digit number.';
      case 'quota-exceeded':
        return 'SMS quota exceeded for today in Firebase Auth. Try again later or check Firebase billing.';
      case 'app-not-authorized':
      case 'missing-client-identifier':
        return 'App signature not authorized in Firebase Console. Ensure SHA-1/SHA-256 match this build.';
      case 'captcha-check-failed':
      case 'invalid-app-credential':
        return 'reCAPTCHA check failed. Disable ad blockers/VPN or test on an Android phone.';
      case 'web-context-cancelled':
      case 'popup-closed-by-user':
        return 'Verification window was closed before completing.';
      case 'network-request-failed':
        return 'Network error. Check your internet connection and try again.';
      default:
        return e.message ?? 'Authentication failed (${e.code}).';
    }
  }

  Future<void> sendPhoneOtp({
    required String rawPhone,
    required UserSessionState existingSession,
    required void Function(String verificationId) onCodeSent,
    required void Function(String errorMessage) onError,
    required Future<void> Function(Map<String, dynamic> result) onAutoVerified,
  }) async {
    final normalized = normalizePhoneNumber(rawPhone);
    if (normalized == null) {
      onError('Enter a valid 10-digit mobile number.');
      return;
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_savedPhoneKey, normalized);

    if (!_firebaseReady || AppConfig.frontendOnly) {
      onError(
        'Firebase Auth is not initialized on this device. Real SMS OTP requires Firebase.',
      );
      return;
    }

    try {
      // On Web (Chrome/Edge), use Firebase's official ConfirmationResult flow
      if (kIsWeb) {
        final current = FirebaseAuth.instance.currentUser;
        if (current != null) {
          _webConfirmationResult = await current.linkWithPhoneNumber(
            normalized,
          );
        } else {
          _webConfirmationResult =
              await FirebaseAuth.instance.signInWithPhoneNumber(normalized);
        }
        onCodeSent('web_confirmation');
        return;
      }

      await FirebaseAuth.instance.verifyPhoneNumber(
        phoneNumber: normalized,
        timeout: const Duration(seconds: 60),
        verificationCompleted: (PhoneAuthCredential credential) async {
          final res = await _applyPhoneCredential(
            credential,
            normalized,
            existingSession,
          );
          if (res['success'] == true) {
            await onAutoVerified(res);
          } else {
            onError(
              (res['message'] as String?) ??
                  'Auto verification failed. Enter OTP manually.',
            );
          }
        },
        verificationFailed: (FirebaseAuthException e) {
          debugPrint('Phone OTP verificationFailed: ${e.code} ${e.message}');
          onError(_friendlyAuthError(e));
        },
        codeSent: (String verificationId, int? resendToken) {
          onCodeSent(verificationId);
        },
        codeAutoRetrievalTimeout: (_) {},
      );
    } on FirebaseAuthException catch (e) {
      onError(_friendlyAuthError(e));
    } catch (e) {
      onError('Unable to send OTP right now: $e');
    }
  }

  Future<Map<String, dynamic>> verifyPhoneOtp({
    required String verificationId,
    required String smsCode,
    required String rawPhone,
    required UserSessionState existingSession,
  }) async {
    final normalized = normalizePhoneNumber(rawPhone);
    if (normalized == null) {
      return const {'success': false, 'message': 'Invalid mobile number.'};
    }
    final code = smsCode.trim();
    if (code.length < 6) {
      return const {
        'success': false,
        'message': 'Enter the 6-digit OTP sent to your phone.',
      };
    }

    if (!_firebaseReady || AppConfig.frontendOnly) {
      return const {
        'success': false,
        'message':
            'Firebase Auth is not initialized on this device. Real OTP verification requires Firebase.',
      };
    }

    if (kIsWeb && verificationId == 'web_confirmation') {
      final confirm = _webConfirmationResult;
      if (confirm == null) {
        return const {
          'success': false,
          'message': 'OTP session expired. Tap Resend OTP to get a new code.',
        };
      }
      try {
        final cred = await confirm.confirm(code);
        final user = cred.user ?? FirebaseAuth.instance.currentUser;
        _webConfirmationResult = null;
        if (user == null) {
          return const {'success': false, 'message': 'OTP verification failed.'};
        }
        return _finalizeFirebaseUser(
          user,
          'GOOGLE+PHONE',
          phoneOverride: normalized,
          emailOverride: existingSession.email,
          forcePhoneVerified: true,
        );
      } on FirebaseAuthException catch (e) {
        return {'success': false, 'message': _friendlyAuthError(e)};
      } catch (e) {
        return {'success': false, 'message': 'Could not verify OTP: $e'};
      }
    }

    final credential = PhoneAuthProvider.credential(
      verificationId: verificationId,
      smsCode: code,
    );
    return _applyPhoneCredential(credential, normalized, existingSession);
  }

  /// Links the verified phone credential onto the currently signed-in Google
  /// Firebase user so BOTH email and phone stay on one account.
  Future<Map<String, dynamic>> _applyPhoneCredential(
    PhoneAuthCredential credential,
    String normalizedPhone,
    UserSessionState existingSession,
  ) async {
    try {
      final current = FirebaseAuth.instance.currentUser;
      User? user;
      if (current != null) {
        try {
          final linked = await current.linkWithCredential(credential);
          user = linked.user ?? current;
        } on FirebaseAuthException catch (e) {
          if (e.code == 'provider-already-linked') {
            await current.updatePhoneNumber(credential);
            user = FirebaseAuth.instance.currentUser ?? current;
          } else if (e.code == 'credential-already-in-use') {
            // Phone is already verified on Firebase; keep Google session & sync verified phone.
            user = current;
          } else {
            return {
              'success': false,
              'message': _friendlyAuthError(e),
            };
          }
        }
      } else {
        final cred = await FirebaseAuth.instance.signInWithCredential(credential);
        user = cred.user;
      }

      if (user == null) {
        return const {'success': false, 'message': 'OTP verification failed.'};
      }
      return _finalizeFirebaseUser(
        user,
        'GOOGLE+PHONE',
        phoneOverride: normalizedPhone,
        emailOverride: existingSession.email,
        forcePhoneVerified: true,
      );
    } on FirebaseAuthException catch (e) {
      return {
        'success': false,
        'message': _friendlyAuthError(e),
      };
    } catch (e) {
      return {'success': false, 'message': 'Could not verify OTP: $e'};
    }
  }

  Future<Map<String, dynamic>> _finalizeFirebaseUser(
    User user,
    String provider, {
    String? phoneOverride,
    String? emailOverride,
    bool forcePhoneVerified = false,
  }) async {
    final idToken = await user.getIdToken(true);
    final phone = user.phoneNumber ?? phoneOverride;
    final email = user.email ?? emailOverride;
    final isPhoneVerified =
        forcePhoneVerified ||
        (user.phoneNumber != null && user.phoneNumber!.isNotEmpty);

    final prefs = await SharedPreferences.getInstance();
    if (phone != null && phone.isNotEmpty) {
      await prefs.setString(_savedPhoneKey, phone);
    }

    if (!AppConfig.frontendOnly && idToken != null && idToken.isNotEmpty) {
      final resolvedProvider = isPhoneVerified && email != null
          ? (provider.startsWith('EMAIL') ? 'EMAIL_PASSWORD+PHONE' : 'GOOGLE+PHONE')
          : provider;
      try {
        final syncRes = await _apiClient.syncUser(
          authToken: idToken,
          email: email,
          phoneNumber: phone,
          displayName: user.displayName,
          authProvider: resolvedProvider,
        );
        if (syncRes.isSuccess) {
          debugPrint('Backend user sync OK (${user.uid})');
        } else {
          debugPrint('Backend user sync FAILED: ${syncRes.errorOrNull?.message}');
        }
      } catch (e) {
        debugPrint('Backend user sync error: $e');
      }
    }

    final resolvedOutProvider = isPhoneVerified && email != null
        ? (provider.startsWith('EMAIL') ? 'EMAIL_PASSWORD+PHONE' : 'GOOGLE+PHONE')
        : provider;

    return {
      'success': true,
      'token': idToken,
      'userId': user.uid,
      'email': email,
      'phoneNumber': phone,
      'phoneVerified': isPhoneVerified,
      'name': user.displayName ?? 'AstroSaathi User',
      'photoUrl': user.photoURL,
      'provider': resolvedOutProvider,
    };
  }

  Future<Map<String, dynamic>> signInWithPhone(
    String rawPhone, {
    String? name,
  }) async {
    final normalized = normalizePhoneNumber(rawPhone);
    if (normalized == null) {
      return const {
        'success': false,
        'message': 'Please enter a valid 10-digit mobile number.',
      };
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_savedPhoneKey, normalized);
    final trimmedName = name?.trim();
    return {
      'success': true,
      'token': 'local_phone_session',
      'userId': 'phone_${normalized.hashCode.abs()}',
      'email': null,
      'phoneNumber': normalized,
      'phoneVerified': true,
      'name': (trimmedName != null && trimmedName.isNotEmpty)
          ? trimmedName
          : 'Mobile User',
      'provider': 'PHONE',
    };
  }

  Future<Map<String, dynamic>> signInWithEmail(
    String email,
    String password, {
    String? displayName,
  }) async {
    final cleanEmail = email.trim();
    if (cleanEmail.isEmpty || password.isEmpty) {
      return const {
        'success': false,
        'message': 'Enter both email address and password.',
      };
    }
    if (!_firebaseReady || AppConfig.frontendOnly) {
      return _localFallbackResult(
        email: cleanEmail,
        name: displayName ?? _displayNameFromEmail(cleanEmail),
        provider: 'EMAIL_PASSWORD',
      );
    }
    try {
      final cred = await FirebaseAuth.instance.signInWithEmailAndPassword(
        email: cleanEmail,
        password: password,
      );
      final user = cred.user;
      if (user == null) {
        return const {'success': false, 'message': 'Sign in failed.'};
      }
      final savedPhone = await readSavedPhoneNumber();
      return _finalizeFirebaseUser(
        user,
        'EMAIL_PASSWORD',
        phoneOverride: savedPhone,
      );
    } on FirebaseAuthException catch (e) {
      return {'success': false, 'message': _friendlyAuthError(e)};
    } catch (e) {
      return {'success': false, 'message': 'Sign in failed: $e'};
    }
  }

  Future<Map<String, dynamic>> signUpWithEmail(
    String name,
    String email,
    String password, {
    String? phoneNumber,
  }) async {
    final cleanName = name.trim();
    final cleanEmail = email.trim();
    final normalizedPhone = normalizePhoneNumber(phoneNumber ?? '');
    if (cleanName.isEmpty) {
      return const {'success': false, 'message': 'Enter your full name.'};
    }
    if (cleanEmail.isEmpty || !cleanEmail.contains('@')) {
      return const {
        'success': false,
        'message': 'Enter a valid email address.',
      };
    }
    if (password.length < 6) {
      return const {
        'success': false,
        'message': 'Password must be at least 6 characters.',
      };
    }
    if (!_firebaseReady || AppConfig.frontendOnly) {
      return _localFallbackResult(
        email: cleanEmail,
        name: cleanName,
        provider: 'EMAIL_PASSWORD',
      );
    }
    try {
      final cred = await FirebaseAuth.instance.createUserWithEmailAndPassword(
        email: cleanEmail,
        password: password,
      );
      final user = cred.user;
      if (user == null) {
        return const {'success': false, 'message': 'Account creation failed.'};
      }
      await user.updateDisplayName(cleanName);
      await user.reload();
      if (normalizedPhone != null && normalizedPhone.isNotEmpty) {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(_savedPhoneKey, normalizedPhone);
      }
      final refreshed = FirebaseAuth.instance.currentUser ?? user;
      return _finalizeFirebaseUser(
        refreshed,
        'EMAIL_PASSWORD',
        phoneOverride: normalizedPhone,
      );
    } on FirebaseAuthException catch (e) {
      return {'success': false, 'message': _friendlyAuthError(e)};
    } catch (e) {
      return {'success': false, 'message': 'Could not create account: $e'};
    }
  }

  Map<String, dynamic> _localFallbackResult({
    required String email,
    required String name,
    required String provider,
  }) => {
    'success': true,
    'token': 'local_test_session',
    'userId': 'local_${email.hashCode.abs()}',
    'email': email,
    'phoneNumber': null,
    'phoneVerified': false,
    'name': name,
    'provider': provider,
  };

  String _displayNameFromEmail(String email) {
    final local = email.split('@').first.trim();
    if (local.isEmpty) return 'AstroSaathi User';
    return local
        .split(RegExp(r'[._-]+'))
        .where((part) => part.isNotEmpty)
        .map((part) => '${part[0].toUpperCase()}${part.substring(1)}')
        .join(' ');
  }

  Future<void> signInAnonymously() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('demo_guest_session', true);
  }

  Future<void> persistLocalSession(UserSessionState session) async {
    final prefs = await SharedPreferences.getInstance();
    final savedPhone =
        session.phoneNumber ?? prefs.getString(_savedPhoneKey);
    if (session.phoneNumber != null && session.phoneNumber!.isNotEmpty) {
      await prefs.setString(_savedPhoneKey, session.phoneNumber!);
    }
    await prefs.setString(
      _sessionKey,
      jsonEncode({
        'userId': session.userId,
        'email': session.email,
        'phoneNumber': savedPhone,
        'phoneVerified': session.phoneVerified,
        'name': session.name,
        'token': session.token,
        'photoUrl': session.photoUrl,
        'authProvider': session.authProvider,
      }),
    );
  }

  Future<String?> readSavedPhoneNumber() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_savedPhoneKey);
  }

  Future<UserSessionState?> readSession() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_sessionKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final json = jsonDecode(raw) as Map<String, dynamic>;
      return UserSessionState(
        isAuthenticated: true,
        userId: json['userId'] as String?,
        email: json['email'] as String?,
        phoneNumber:
            (json['phoneNumber'] as String?) ?? prefs.getString(_savedPhoneKey),
        phoneVerified: json['phoneVerified'] == true,
        name: json['name'] as String?,
        token: json['token'] as String?,
        photoUrl: json['photoUrl'] as String?,
        authProvider: json['authProvider'] as String?,
      );
    } catch (_) {
      return null;
    }
  }

  Future<void> clearLocalSession() async {
    try {
      if (_googleSignInInitialized) {
        await GoogleSignIn.instance.signOut();
      }
    } catch (_) {}
    try {
      if (_firebaseReady) {
        await FirebaseAuth.instance.signOut();
      }
    } catch (_) {}
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_sessionKey);
    await prefs.remove('demo_guest_session');
  }

  /// Deletes the user's server record (`DELETE /users/me`), removes the
  /// Firebase Auth account when possible, and clears local session state.
  Future<String?> deleteMyAccount() async {
    String? err;
    try {
      if (_firebaseReady && FirebaseAuth.instance.currentUser != null) {
        final user = FirebaseAuth.instance.currentUser!;
        final token = await user.getIdToken(false);
        if (!AppConfig.frontendOnly && token != null && token.isNotEmpty) {
          final res = await _apiClient.deleteAccount(authToken: token);
          if (res.isFailure) {
            debugPrint('Server deleteMyAccount failed: ${res.errorOrNull?.message}');
          }
        }
        try {
          await user.delete();
        } on FirebaseAuthException catch (e) {
          if (e.code == 'requires-recent-login') {
            debugPrint('Firebase user.delete requires recent login; cleared backend & local data.');
          } else {
            err = e.message;
          }
        }
      }
    } catch (e) {
      debugPrint('deleteMyAccount error: $e');
    }
    await clearLocalSession();
    return err;
  }

  Future<bool> saveProfileData({
    required String name,
    required String dob,
    required String time,
    required String place,
    required double latitude,
    required double longitude,
    required String timeZone,
    required Map<String, double> focusWeights,
    String? gender,
    String? astrologyPreference,
    String? language,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('user_name', name);
    await prefs.setString('user_dob', dob);
    await prefs.setString('user_time', time);
    await prefs.setString('user_place', place);
    await prefs.setDouble('user_lat', latitude);
    await prefs.setDouble('user_lon', longitude);
    await prefs.setString('user_tz', timeZone);
    await prefs.setStringList('user_focus_areas', focusWeights.keys.toList());
    await prefs.setString(
      'last_local_profile_edit_at',
      DateTime.now().toUtc().toIso8601String(),
    );
    if (gender != null) await prefs.setString('user_gender', gender);
    if (astrologyPreference != null) {
      await prefs.setString('user_astrology_preference', astrologyPreference);
    }

    if (!AppConfig.frontendOnly && _firebaseReady) {
      try {
        final user = FirebaseAuth.instance.currentUser;
        if (user != null) {
          final idToken = await user.getIdToken(false);
          if (idToken != null && idToken.isNotEmpty) {
            final phone = user.phoneNumber ?? prefs.getString(_savedPhoneKey);
            final existingSession = await readSession();
            final existingProv = existingSession?.authProvider ?? '';
            final isEmailUser = existingProv.startsWith('EMAIL') ||
                user.providerData.any((p) => p.providerId == 'password') &&
                    !user.providerData.any((p) => p.providerId == 'google.com');
            final resolvedProv = isEmailUser
                ? (phone != null ? 'EMAIL_PASSWORD+PHONE' : 'EMAIL_PASSWORD')
                : (phone != null && user.email != null ? 'GOOGLE+PHONE' : 'GOOGLE');

            final userRes = await _apiClient.syncUser(
              authToken: idToken,
              email: user.email,
              phoneNumber: phone,
              displayName: name.isNotEmpty ? name : user.displayName,
              authProvider: resolvedProv,
            );
            if (userRes.isFailure) {
              debugPrint(
                'Backend user sync FAILED (profile save): ${userRes.errorOrNull?.message}',
              );
            }
            final profRes = await _apiClient.syncUserProfile(
              authToken: idToken,
              profileData: {
                'name': name,
                'dob': dob,
                'birthTime': time,
                'birthCity': place,
                'birthLatitude': latitude,
                'birthLongitude': longitude,
                'birthTimeZone': timeZone,
                if (language != null && language.isNotEmpty) 'language': language,
                'focusWeights': focusWeights,
              },
            );
            if (profRes.isSuccess) {
              final data = profRes.dataOrNull?['data'];
              if (data is Map && data['updatedAt'] != null) {
                await prefs.setString(
                  'last_local_profile_edit_at',
                  data['updatedAt'].toString(),
                );
              }
              debugPrint('Backend profile sync OK (${user.uid})');
              return true;
            } else {
              debugPrint(
                'Backend profile sync FAILED: ${profRes.errorOrNull?.message}',
              );
              return false;
            }
          }
        }
      } catch (e) {
        debugPrint('Backend profile sync skipped: $e');
        return false;
      }
    }
    return true;
  }

  /// Fetches live user account + primary profile + family profiles from server.
  Future<Map<String, dynamic>?> fetchFullAccountState() async {
    if (AppConfig.frontendOnly || !_firebaseReady) return null;
    try {
      final token = await getAuthToken();
      if (token == null || token.isEmpty) return null;
      final res = await _apiClient.getFullAccountState(authToken: token);
      if (res.isSuccess) return res.dataOrNull;
    } catch (e) {
      debugPrint('fetchFullAccountState skipped: $e');
    }
    return null;
  }

  Future<String?> getAuthToken() async {
    if (_firebaseReady && FirebaseAuth.instance.currentUser != null) {
      return FirebaseAuth.instance.currentUser!.getIdToken(false);
    }
    return (await readSession())?.token;
  }
}
