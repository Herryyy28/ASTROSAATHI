import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import 'core/routing/app_router.dart';
import 'core/services/admob_service.dart';
import 'core/services/biometric_lock_service.dart';
import 'core/services/notification_service.dart';
import 'core/services/telemetry_service.dart';
import 'core/theme/app_theme.dart';
import 'core/providers/locale_provider.dart';
import 'firebase_options.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Initialize Firebase with explicit options for Android and Web
  try {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
  } catch (e) {
    debugPrint('Firebase initialization skipped/failed: $e');
  }

  // Initialize on-device daily Vedic notifications safely (Android only)
  try {
    await NotificationService.instance.initialize();
  } catch (e) {
    debugPrint('NotificationService init skipped: $e');
  }

  // Initialize Google AdMob safely on Android (test IDs until live IDs are set)
  try {
    await AdMobService.instance.initialize();
  } catch (e) {
    debugPrint('AdMob init skipped: $e');
  }

  // Initialize Crashlytics & Funnel Analytics safely
  try {
    await TelemetryService.instance.initialize();
  } catch (e) {
    debugPrint('Telemetry init skipped: $e');
  }

  // Enable edge-to-edge layout for Android 15/16 (API 35/36) compatibility
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      statusBarBrightness: Brightness.light,
      systemNavigationBarColor: Colors.transparent,
      systemNavigationBarIconBrightness: Brightness.dark,
      systemNavigationBarContrastEnforced: false,
    ),
  );

  // Fallback error handlers (TelemetryService overrides on Android Crashlytics)
  FlutterError.onError ??= (details) {
    FlutterError.presentError(details);
    debugPrint('Flutter Error: ${details.exception}');
  };

  // Keep runtime fetching enabled until TTF fonts are bundled in assets/fonts/
  GoogleFonts.config.allowRuntimeFetching = true;

  runApp(const ProviderScope(child: AstroSaathiApp()));
}

class AstroSaathiApp extends ConsumerWidget {
  const AstroSaathiApp({super.key});

  static const _supportedCodes = {'en', 'hi', 'gu'};

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);
    final language = ref.watch(localeProvider);
    final activeLocale = Locale(
      _supportedCodes.contains(language.code) ? language.code : 'en',
    );

    return MaterialApp.router(
      title: 'AstroSaathi',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: ThemeMode.light,
      locale: activeLocale,
      supportedLocales: const [Locale('en'), Locale('hi'), Locale('gu')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      routerConfig: router,
      builder: (context, child) {
        final mediaQueryData = MediaQuery.of(context);
        // Clamp system font scaling so accessibility "Large" / "XL" works
        // without breaking layouts on compact 360dp devices.
        final clampedTextScaler = mediaQueryData.textScaler.clamp(
          minScaleFactor: 0.85,
          maxScaleFactor: 1.30,
        );
        return MediaQuery(
          data: mediaQueryData.copyWith(textScaler: clampedTextScaler),
          child: _BiometricAppGate(child: child ?? const SizedBox.shrink()),
        );
      },
    );
  }
}

/// Optional biometric / device PIN gate shown only if the user explicitly
/// enabled App Lock inside Security Center.
class _BiometricAppGate extends StatefulWidget {
  const _BiometricAppGate({required this.child});
  final Widget child;

  @override
  State<_BiometricAppGate> createState() => _BiometricAppGateState();
}

class _BiometricAppGateState extends State<_BiometricAppGate> {
  bool _checked = false;
  bool _unlocked = true;

  @override
  void initState() {
    super.initState();
    _checkLock();
  }

  Future<void> _checkLock() async {
    if (!BiometricLockService.instance.isSupported) {
      if (mounted) setState(() => _checked = true);
      return;
    }
    final enabled = await BiometricLockService.instance.isLockEnabled();
    if (!enabled) {
      if (mounted) setState(() => _checked = true);
      return;
    }
    final ok = await BiometricLockService.instance.authenticate();
    if (mounted) {
      setState(() {
        _unlocked = ok;
        _checked = true;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_checked || _unlocked) return widget.child;
    return Scaffold(
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.lock_outline_rounded, size: 52),
              const SizedBox(height: 16),
              const Text(
                'AstroSaathi is Locked',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              const Text(
                'Authenticate to view your saved Kundli and private chats.',
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 20),
              FilledButton.icon(
                icon: const Icon(Icons.fingerprint_rounded),
                label: const Text('Unlock'),
                onPressed: _checkLock,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
