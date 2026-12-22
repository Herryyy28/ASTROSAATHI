import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/responsive_layout.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../auth/data/auth_repository.dart';

/// Elite Production Splash Screen for AstroSaathi
/// Displays official App Icon, gold gradient brand logo title, and slogan badge.
class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  @override
  void initState() {
    super.initState();
    _navigateToNext();
  }

  Future<void> _navigateToNext() async {
    await Future.delayed(const Duration(milliseconds: 600));
    if (!mounted) return;

    bool isDone = false;
    bool authComplete = false;
    try {
      await ref.read(profilesListProvider.notifier).loadProfiles();
      isDone = ref.read(onboardingCompleteProvider);
      // Allow persisted session restore a brief moment before routing
      final savedSession = await ref.read(authRepositoryProvider).readSession();
      authComplete = savedSession?.hasCompletedMandatoryAuth ??
          ref.read(userSessionProvider).hasCompletedMandatoryAuth;
    } catch (e) {
      debugPrint('Error checking startup status: $e');
    }

    if (!mounted) return;
    if (!authComplete) {
      context.go('/auth');
    } else if (!isDone) {
      context.go('/onboarding');
    } else {
      context.go('/');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      body: ResponsiveLayout(
        child: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              // ── Official App Icon Emblem ──────────────────────────────
              Container(
                width: 132,
                height: 132,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(30),
                  color: AppColors.surfaceLight,
                  border: Border.all(
                    color: AppColors.borderLight,
                    width: 1.5,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: AppColors.primaryLightMode.withValues(alpha: 0.14),
                      blurRadius: 24,
                      offset: const Offset(0, 10),
                    ),
                  ],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(28),
                  child: Image.asset(
                    'assets/icon/app_icon.png',
                    width: 132,
                    height: 132,
                    fit: BoxFit.cover,
                  ),
                ),
              ),

              const SizedBox(height: 24),

              // ── AstroSaathi Brand Title (High-Contrast on Light) ──────
              Text(
                'AstroSaathi',
                style: GoogleFonts.playfairDisplay(
                  fontSize: 36,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primaryLightMode,
                  letterSpacing: -0.3,
                ),
              ),

              const SizedBox(height: 10),

              // ── Slogan Pill Badge ─────────────────────────────────────
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 6,
                ),
                decoration: BoxDecoration(
                  color: AppColors.softLavender,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(
                    color: AppColors.highlightSurface,
                    width: 1,
                  ),
                ),
                child: Text(
                  'YOUR DAILY VEDIC COMPANION',
                  textAlign: TextAlign.center,
                  style: GoogleFonts.inter(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textSecondaryOnTint,
                    letterSpacing: 1.2,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

