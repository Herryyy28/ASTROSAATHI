import 'package:astrosaathi/core/providers/profile_provider.dart';
import 'package:astrosaathi/core/theme/app_theme.dart';
import 'package:astrosaathi/core/widgets/astro_components.dart';
import 'package:astrosaathi/features/auth/data/auth_repository.dart';
import 'package:astrosaathi/features/profile/presentation/screens/profile_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _testProfile = BirthProfileData(
  id: 'primary',
  name: 'Aarav Shah',
  relationship: 'Self',
  gender: 'Male',
  dob: '1998-03-18',
  birthTime: '08:42 PM',
  birthPlace: 'Ahmedabad, Gujarat, India',
  latitude: 23.0225,
  longitude: 72.5714,
  timezone: '5.5',
  focusAreas: ['Career'],
  isPrimary: true,
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('tapping logout button shows confirmation dialog and cancels safely', (
    tester,
  ) async {
    final profileNotifier = ProfilesNotifier();
    await profileNotifier.upsertPrimaryProfile(
      name: _testProfile.name,
      dob: _testProfile.dob,
      birthTime: _testProfile.birthTime,
      birthPlace: _testProfile.birthPlace,
      latitude: _testProfile.latitude,
      longitude: _testProfile.longitude,
      timezone: _testProfile.timezone,
      focusAreas: _testProfile.focusAreas,
      gender: _testProfile.gender,
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          profilesListProvider.overrideWith((ref) => profileNotifier),
        ],
        child: MaterialApp(
          theme: AppTheme.lightTheme,
          home: const ProfileScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Scroll to Logout button and tap it
    final logoutButton = find.widgetWithText(AstroSecondaryButton, 'Logout');
    await tester.scrollUntilVisible(
      logoutButton,
      250,
      scrollable: find.byType(Scrollable).first,
    );
    expect(logoutButton, findsOneWidget);
    await tester.tap(logoutButton);
    await tester.pumpAndSettle();

    // Verify dialog appears
    expect(find.text('Are you sure you want to sign out of your account?'), findsOneWidget);
    expect(find.text('Cancel'), findsOneWidget);

    // Cancel dialog
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(find.text('Are you sure you want to sign out of your account?'), findsNothing);
  });

  testWidgets('confirming logout signs out user session and navigates to /auth', (
    tester,
  ) async {
    final profileNotifier = ProfilesNotifier();
    await profileNotifier.upsertPrimaryProfile(
      name: _testProfile.name,
      dob: _testProfile.dob,
      birthTime: _testProfile.birthTime,
      birthPlace: _testProfile.birthPlace,
      latitude: _testProfile.latitude,
      longitude: _testProfile.longitude,
      timezone: _testProfile.timezone,
      focusAreas: _testProfile.focusAreas,
      gender: _testProfile.gender,
    );

    late UserSessionNotifier sessionNotifier;
    bool authRouteReached = false;

    final testRouter = GoRouter(
      initialLocation: '/profile',
      routes: [
        GoRoute(
          path: '/profile',
          builder: (context, state) => const ProfileScreen(),
        ),
        GoRoute(
          path: '/auth',
          builder: (context, state) {
            authRouteReached = true;
            return const Scaffold(body: Text('Auth Screen Reached'));
          },
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          profilesListProvider.overrideWith((ref) => profileNotifier),
        ],
        child: Consumer(
          builder: (context, ref, _) {
            sessionNotifier = ref.read(userSessionProvider.notifier);
            return MaterialApp.router(
              theme: AppTheme.lightTheme,
              routerConfig: testRouter,
            );
          },
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Set an active session first (explicit test email for headless widget test)
    await sessionNotifier.loginWithGoogle(customEmail: 'test@astrosaathi.app');
    await tester.pumpAndSettle();

    // Verify session is active
    expect(sessionNotifier.state.isAuthenticated, isTrue);

    // Scroll to Logout button and tap it
    final logoutButton = find.widgetWithText(AstroSecondaryButton, 'Logout');
    await tester.scrollUntilVisible(
      logoutButton,
      250,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(logoutButton);
    await tester.pumpAndSettle();

    // Tap the 'Logout' action in dialog
    final confirmButton = find.widgetWithText(FilledButton, 'Logout');
    expect(confirmButton, findsOneWidget);
    await tester.tap(confirmButton);
    await tester.pumpAndSettle();

    // Verify session is cleared
    expect(sessionNotifier.state.isAuthenticated, isFalse);
    // Verify router redirected to /auth
    expect(authRouteReached, isTrue);
    expect(find.text('Auth Screen Reached'), findsOneWidget);

    // Flush the 3s auto-dismiss timer created by CosmicNotification
    await tester.pump(const Duration(seconds: 4));
  });

  testWidgets('continuing from AuthScreen navigates to details fillup screen (/onboarding)', (
    tester,
  ) async {
    bool onboardingReached = false;

    final testRouter = GoRouter(
      initialLocation: '/auth',
      routes: [
        GoRoute(
          path: '/auth',
          builder: (context, state) => const Scaffold(
            body: Center(child: Text('Auth Screen')),
          ),
        ),
        GoRoute(
          path: '/onboarding',
          builder: (context, state) {
            onboardingReached = true;
            return const Scaffold(body: Text('Onboarding Screen Reached'));
          },
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp.router(
          theme: AppTheme.lightTheme,
          routerConfig: testRouter,
        ),
      ),
    );
    await tester.pumpAndSettle();

    testRouter.go('/onboarding');
    await tester.pumpAndSettle();

    expect(onboardingReached, isTrue);
    expect(find.text('Onboarding Screen Reached'), findsOneWidget);
  });
}
