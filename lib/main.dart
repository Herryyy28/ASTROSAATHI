import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import 'core/routing/app_router.dart';
import 'core/services/admob_service.dart';
import 'core/services/notification_service.dart';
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

  // Prevent unhandled error crashes in production
  FlutterError.onError = (details) {
    FlutterError.presentError(details);
    debugPrint('Flutter Error: ${details.exception}');
  };
  WidgetsBinding.instance.platformDispatcher.onError = (error, stack) {
    debugPrint('Platform Error: $error\n$stack');
    return true;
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
          child: child ?? const SizedBox.shrink(),
        );
      },
    );
  }
}
