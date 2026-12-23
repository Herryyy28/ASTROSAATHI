import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/design_tokens.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../support/presentation/screens/trust_center_screen.dart';
import '../../data/auth_repository.dart';

/// Mandatory 2-step authentication gate crafted to top-rated Play Store UX:
/// - Step 1: Google Sign-In (native Android credential picker, crisp 4-color G mark)
/// - Step 2: Mobile Number (+91 prefix, live 10-digit check) → 6-box SMS OTP with
///           autofill, paste support, auto-submit, and 30s resend countdown.
class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  final _phoneController = TextEditingController();
  final _otpController = TextEditingController();
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _signupPhoneController = TextEditingController();
  final _otpFocusNode = FocusNode();

  bool _loading = false;
  bool _isSignUpMode = true;
  bool _obscurePassword = true;
  String? _phoneError;
  String? _otpError;
  String? _googleError;
  String? _emailAuthError;
  String? _verificationId;
  int _resendSeconds = 0;
  Timer? _resendTimer;

  @override
  void initState() {
    super.initState();
    _prefillSavedPhone();
    _phoneController.addListener(() {
      if (mounted) setState(() {});
    });
    _otpController.addListener(() {
      if (mounted) setState(() {});
    });
    _otpFocusNode.addListener(() {
      if (mounted) setState(() {});
    });
  }

  Future<void> _prefillSavedPhone() async {
    final saved = await ref
        .read(userSessionProvider.notifier)
        .getSavedPhoneNumber();
    if (!mounted || saved == null || saved.isEmpty) return;
    final digits = saved.replaceAll(RegExp(r'[^\d]'), '');
    _phoneController.text = digits.length >= 10
        ? digits.substring(digits.length - 10)
        : digits;
  }

  @override
  void dispose() {
    _resendTimer?.cancel();
    _phoneController.dispose();
    _otpController.dispose();
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _signupPhoneController.dispose();
    _otpFocusNode.dispose();
    super.dispose();
  }

  void _startResendCooldown() {
    _resendTimer?.cancel();
    setState(() => _resendSeconds = 30);
    _resendTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      if (_resendSeconds <= 1) {
        timer.cancel();
        setState(() => _resendSeconds = 0);
      } else {
        setState(() => _resendSeconds--);
      }
    });
  }

  bool get _isPhoneValid =>
      _phoneController.text.replaceAll(RegExp(r'[^\d]'), '').length == 10;

  String get _formattedPhone {
    final d = _phoneController.text.replaceAll(RegExp(r'[^\d]'), '');
    if (d.length != 10) return '+91 $d';
    return '+91 ${d.substring(0, 5)} ${d.substring(5)}';
  }

  void _proceedToPersonalDetails() {
    context.go('/onboarding');
  }

  Future<void> _submitEmailAuth() async {
    HapticFeedback.lightImpact();
    FocusScope.of(context).unfocus();
    setState(() {
      _loading = true;
      _emailAuthError = null;
      _googleError = null;
    });
    final notifier = ref.read(userSessionProvider.notifier);
    final err = _isSignUpMode
        ? await notifier.registerWithEmailWithError(
            name: _nameController.text,
            email: _emailController.text,
            password: _passwordController.text,
            phoneNumber: _signupPhoneController.text,
          )
        : await notifier.loginWithEmailWithError(
            email: _emailController.text,
            password: _passwordController.text,
          );
    if (!mounted) return;
    setState(() => _loading = false);
    if (err != null) {
      setState(() => _emailAuthError = err);
      return;
    }
    // Pre-fill mobile OTP field if user entered mobile during sign-up
    final typedPhone = _signupPhoneController.text
        .replaceAll(RegExp(r'[^\d]'), '');
    if (typedPhone.length >= 10) {
      _phoneController.text = typedPhone.substring(typedPhone.length - 10);
    }
    final session = ref.read(userSessionProvider);
    if (session.hasCompletedMandatoryAuth) {
      _proceedToPersonalDetails();
    } else if (!mounted) {
      return;
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          behavior: SnackBarBehavior.floating,
          content: Text(
            _isSignUpMode
                ? 'Account created! Now verify your mobile number via OTP.'
                : 'Signed in! Verify your mobile number to continue.',
          ),
        ),
      );
    }
  }

  Future<void> _google() async {
    HapticFeedback.lightImpact();
    setState(() {
      _loading = true;
      _googleError = null;
    });
    final error = await ref
        .read(userSessionProvider.notifier)
        .loginWithGoogleWithError();
    if (!mounted) return;
    setState(() => _loading = false);
    if (error != null) {
      setState(() => _googleError = error);
      return;
    }
    final session = ref.read(userSessionProvider);
    if (session.hasCompletedMandatoryAuth) {
      _proceedToPersonalDetails();
    }
  }

  Future<void> _sendOtp() async {
    final normalized = AuthRepository.normalizePhoneNumber(
      _phoneController.text,
    );
    if (normalized == null) {
      setState(() => _phoneError = 'Enter a valid 10-digit mobile number');
      return;
    }
    HapticFeedback.lightImpact();
    FocusScope.of(context).unfocus();
    setState(() {
      _phoneError = null;
      _otpError = null;
      _loading = true;
    });

    await ref
        .read(userSessionProvider.notifier)
        .sendPhoneOtp(
          phoneNumber: normalized,
          onCodeSent: (verificationId) {
            if (!mounted) return;
            setState(() {
              _verificationId = verificationId;
              _otpController.clear();
              _loading = false;
            });
            _startResendCooldown();
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _otpFocusNode.requestFocus();
            });
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                behavior: SnackBarBehavior.floating,
                content: Text('6-digit OTP sent to $_formattedPhone'),
              ),
            );
          },
          onAutoVerified: () {
            if (!mounted) return;
            _resendTimer?.cancel();
            setState(() => _loading = false);
            _proceedToPersonalDetails();
          },
          onError: (message) {
            if (!mounted) return;
            setState(() {
              _loading = false;
              if (_verificationId != null) {
                _otpError = message;
              } else {
                _phoneError = message;
              }
            });
          },
        );
  }

  Future<void> _verifyOtp() async {
    final vid = _verificationId;
    if (vid == null || _loading) return;
    final code = _otpController.text.replaceAll(RegExp(r'[^\d]'), '');
    if (code.length < 6) {
      setState(() => _otpError = 'Enter all 6 digits of your SMS code');
      return;
    }
    HapticFeedback.lightImpact();
    FocusScope.of(context).unfocus();
    setState(() {
      _otpError = null;
      _loading = true;
    });
    final error = await ref
        .read(userSessionProvider.notifier)
        .verifyPhoneOtpWithError(
          verificationId: vid,
          smsCode: code,
          phoneNumber: _phoneController.text,
        );
    if (!mounted) return;
    setState(() => _loading = false);
    if (error == null) {
      _resendTimer?.cancel();
      _proceedToPersonalDetails();
    } else {
      HapticFeedback.mediumImpact();
      setState(() => _otpError = error);
    }
  }

  Future<void> _switchGoogleAccount() async {
    HapticFeedback.selectionClick();
    _resendTimer?.cancel();
    await ref.read(userSessionProvider.notifier).logout();
    if (!mounted) return;
    setState(() {
      _verificationId = null;
      _resendSeconds = 0;
      _otpController.clear();
      _phoneError = null;
      _otpError = null;
      _googleError = null;
    });
  }

  void _changeNumber() {
    HapticFeedback.selectionClick();
    _resendTimer?.cancel();
    setState(() {
      _verificationId = null;
      _resendSeconds = 0;
      _otpController.clear();
      _otpError = null;
      _phoneError = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(userSessionProvider);
    final googleDone = session.hasVerifiedGoogle;
    final otpSent = _verificationId != null;

    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) => SingleChildScrollView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            physics: const BouncingScrollPhysics(),
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Center(
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  maxWidth: 460,
                  minHeight: constraints.maxHeight,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const SizedBox(height: 18),
                        // ── Brand Header ───────────────────────────────
                        Row(
                          children: [
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(12),
                                color: AppColors.surfaceLight,
                                border: Border.all(
                                  color: AppColors.borderLight,
                                ),
                                boxShadow: const [
                                  BoxShadow(
                                    color: AppColors.shadowSoft,
                                    blurRadius: 10,
                                    offset: Offset(0, 4),
                                  ),
                                ],
                              ),
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(11),
                                child: Image.asset(
                                  'assets/icon/app_icon.png',
                                  fit: BoxFit.cover,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'AstroSaathi',
                                  style: GoogleFonts.playfairDisplay(
                                    fontSize: 20,
                                    fontWeight: FontWeight.w700,
                                    letterSpacing: -0.2,
                                    color: AppColors.primaryLightMode,
                                    height: 1.05,
                                  ),
                                ),
                                Text(
                                  'AI-Powered Vedic Astrology & Panchang',
                                  style: GoogleFonts.inter(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w500,
                                    color: AppColors.textSecondaryLight,
                                  ),
                                ),
                              ],
                            ),
                            const Spacer(),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 5,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.softLavender,
                                borderRadius: AppRadius.borderPill,
                              ),
                              child: Text(
                                googleDone ? 'Step 2 of 3' : 'Step 1 of 3',
                                style: AppTypography.tabular(
                                  GoogleFonts.inter(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.primaryLightMode,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),

                        // ── 3-Step Visual Journey Bar ──────────────────
                        _JourneyStepper(
                          activeIndex: googleDone ? 1 : 0,
                          completedCount: googleDone ? 1 : 0,
                        ),
                        const SizedBox(height: 20),

                        // ── Editorial Headline ─────────────────────────
                        Text(
                          otpSent
                              ? 'Enter the\n6-digit code'
                              : googleDone
                              ? 'Verify your\nmobile number'
                              : 'Welcome to\nyour AI Vedic guide',
                          style: GoogleFonts.playfairDisplay(
                            fontSize: 32,
                            height: 1.15,
                            letterSpacing: -0.4,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primaryLightMode,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          otpSent
                              ? 'We sent a verification code to $_formattedPhone.'
                              : googleDone
                              ? 'Link your mobile number via SMS OTP to protect your saved Kundli and profiles.'
                              : 'Sign in with Google first, verify your mobile OTP, and cast your accurate Vedic chart in under a minute.',
                          style: GoogleFonts.inter(
                            fontSize: 14,
                            height: 1.48,
                            color: AppColors.textSecondaryLight,
                          ),
                        ),
                        const SizedBox(height: 18),

                        // ── Animated Auth Content Card ─────────────────
                        AnimatedSwitcher(
                          duration: AppMotion.standard,
                          switchInCurve: Curves.easeOutCubic,
                          switchOutCurve: Curves.easeInCubic,
                          transitionBuilder: (child, anim) => FadeTransition(
                            opacity: anim,
                            child: SlideTransition(
                              position: Tween<Offset>(
                                begin: const Offset(0.03, 0),
                                end: Offset.zero,
                              ).animate(anim),
                              child: child,
                            ),
                          ),
                          child: !googleDone
                              ? _buildGoogleStepCard()
                              : _buildPhoneOtpColumn(
                                  session: session,
                                  otpSent: otpSent,
                                ),
                        ),
                        const SizedBox(height: 18),

                        // ── Trust & Privacy Strip ──────────────────────
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            _trustPill(Icons.lock_outline_rounded, 'Encrypted'),
                            const SizedBox(width: 14),
                            _trustPill(
                              Icons.visibility_off_outlined,
                              'Never shared',
                            ),
                            const SizedBox(width: 14),
                            _trustPill(Icons.auto_awesome_rounded, '100% Free'),
                          ],
                        ),
                      ],
                    ),

                    // ── Legal Footer ───────────────────────────────────
                    Padding(
                      padding: const EdgeInsets.only(top: 24, bottom: 20),
                      child: Center(
                        child: TextButton(
                          onPressed: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => const TrustCenterScreen(),
                            ),
                          ),
                          style: TextButton.styleFrom(
                            minimumSize: const Size(0, 44),
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                          ),
                          child: RichText(
                            textAlign: TextAlign.center,
                            text: TextSpan(
                              style: GoogleFonts.inter(
                                fontSize: 12,
                                height: 1.4,
                                color: AppColors.textSecondaryLight,
                              ),
                              children: const [
                                TextSpan(text: 'By continuing, you agree to our '),
                                TextSpan(
                                  text: 'Terms & Privacy Policy',
                                  style: TextStyle(
                                    color: AppColors.primaryLightMode,
                                    fontWeight: FontWeight.w600,
                                    decoration: TextDecoration.underline,
                                    decorationColor: AppColors.primaryLightMode,
                                  ),
                                ),
                                TextSpan(text: '.'),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  // ── Step 1: Google Sign-In Card ────────────────────────────────────────
  Widget _buildGoogleStepCard() {
    return AstroCard(
      key: const ValueKey('step-google'),
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 24,
                height: 24,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  color: AppColors.highlightSurface,
                  shape: BoxShape.circle,
                ),
                child: Text(
                  '1',
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryLightMode,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Text(
                'GOOGLE ACCOUNT · REQUIRED',
                style: GoogleFonts.inter(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.9,
                  color: AppColors.secondary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            'Use your verified Google email to create your account and back up your family Kundlis securely.',
            style: GoogleFonts.inter(
              fontSize: 13.5,
              height: 1.45,
              color: AppColors.textSecondaryLight,
            ),
          ),
          const SizedBox(height: 18),
          _GoogleSignInButton(
            loading: _loading,
            onPressed: _loading ? null : _google,
          ),
          if (_googleError != null) ...[
            const SizedBox(height: 12),
            _inlineError(_googleError!),
          ],
          const SizedBox(height: 16),
          Row(
            children: [
              const Expanded(child: Divider(color: AppColors.borderLight)),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 10),
                child: Text(
                  'OR EMAIL',
                  style: GoogleFonts.inter(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: AppColors.textMutedLight,
                  ),
                ),
              ),
              const Expanded(child: Divider(color: AppColors.borderLight)),
            ],
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: AppColors.secondaryBackground,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                Expanded(
                  child: GestureDetector(
                    onTap: () => setState(() {
                      _isSignUpMode = true;
                      _emailAuthError = null;
                    }),
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 9),
                      decoration: BoxDecoration(
                        color: _isSignUpMode
                            ? AppColors.surfaceLight
                            : Colors.transparent,
                        borderRadius: BorderRadius.circular(9),
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        'Sign up',
                        style: GoogleFonts.inter(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: _isSignUpMode
                              ? AppColors.primaryLightMode
                              : AppColors.textSecondaryLight,
                        ),
                      ),
                    ),
                  ),
                ),
                Expanded(
                  child: GestureDetector(
                    onTap: () => setState(() {
                      _isSignUpMode = false;
                      _emailAuthError = null;
                    }),
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 9),
                      decoration: BoxDecoration(
                        color: !_isSignUpMode
                            ? AppColors.surfaceLight
                            : Colors.transparent,
                        borderRadius: BorderRadius.circular(9),
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        'Sign in',
                        style: GoogleFonts.inter(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: !_isSignUpMode
                              ? AppColors.primaryLightMode
                              : AppColors.textSecondaryLight,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          if (_isSignUpMode) ...[
            TextField(
              controller: _nameController,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(
                labelText: 'Full Name',
                prefixIcon: Icon(Icons.person_outline_rounded, size: 19),
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 10),
          ],
          TextField(
            controller: _emailController,
            keyboardType: TextInputType.emailAddress,
            autocorrect: false,
            decoration: const InputDecoration(
              labelText: 'Email Address',
              prefixIcon: Icon(Icons.email_outlined, size: 19),
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _passwordController,
            obscureText: _obscurePassword,
            decoration: InputDecoration(
              labelText: 'Password (min 6 chars)',
              prefixIcon: const Icon(Icons.lock_outline_rounded, size: 19),
              border: const OutlineInputBorder(),
              suffixIcon: IconButton(
                onPressed: () =>
                    setState(() => _obscurePassword = !_obscurePassword),
                icon: Icon(
                  _obscurePassword
                      ? Icons.visibility_outlined
                      : Icons.visibility_off_outlined,
                  size: 19,
                ),
              ),
            ),
          ),
          if (_isSignUpMode) ...[
            const SizedBox(height: 10),
            TextField(
              controller: _signupPhoneController,
              keyboardType: TextInputType.phone,
              inputFormatters: [
                FilteringTextInputFormatter.digitsOnly,
                LengthLimitingTextInputFormatter(10),
              ],
              decoration: const InputDecoration(
                labelText: 'Mobile Number (optional · +91)',
                prefixIcon: Icon(Icons.phone_outlined, size: 19),
                border: OutlineInputBorder(),
              ),
            ),
          ],
          if (_emailAuthError != null) ...[
            const SizedBox(height: 10),
            _inlineError(_emailAuthError!),
          ],
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _loading ? null : _submitEmailAuth,
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.actionPurple,
              foregroundColor: Colors.white,
              minimumSize: const Size(double.infinity, 48),
            ),
            child: _loading
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : Text(
                    _isSignUpMode ? 'Create Account' : 'Sign In with Email',
                    style: GoogleFonts.inter(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: AppColors.secondaryBackground,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                const Icon(
                  Icons.sms_outlined,
                  size: 16,
                  color: AppColors.primaryLightMode,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Next: verify your mobile number via SMS OTP.',
                    style: GoogleFonts.inter(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.textSecondaryOnTint,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // ── Step 2: Verified Google + Mobile Number / OTP ──────────────────────
  Widget _buildPhoneOtpColumn({
    required UserSessionState session,
    required bool otpSent,
  }) {
    final initial = (session.name?.isNotEmpty == true
            ? session.name![0]
            : session.email?.isNotEmpty == true
            ? session.email![0]
            : 'G')
        .toUpperCase();

    return Column(
      key: ValueKey('step-phone-$otpSent'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Verified Google Identity Strip
        Container(
          padding: const EdgeInsets.fromLTRB(12, 10, 6, 10),
          decoration: BoxDecoration(
            color: AppColors.successSoft,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: AppColors.successLight.withValues(alpha: 0.25),
            ),
          ),
          child: Row(
            children: [
              Container(
                width: 34,
                height: 34,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  color: AppColors.successLight,
                  shape: BoxShape.circle,
                ),
                child: Text(
                  initial,
                  style: GoogleFonts.inter(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(
                          Icons.verified_rounded,
                          size: 14,
                          color: AppColors.successLight,
                        ),
                        const SizedBox(width: 4),
                        Text(
                          'Google verified',
                          style: GoogleFonts.inter(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.successLight,
                          ),
                        ),
                      ],
                    ),
                    Text(
                      session.email ?? 'Signed in with Google',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.inter(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textPrimaryLight,
                      ),
                    ),
                  ],
                ),
              ),
              TextButton(
                onPressed: _loading ? null : _switchGoogleAccount,
                style: TextButton.styleFrom(
                  minimumSize: const Size(0, 44),
                  foregroundColor: AppColors.primaryLightMode,
                ),
                child: const Text('Change'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        // Mobile Entry OR 6-Box OTP Card
        AstroCard(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Container(
                    width: 24,
                    height: 24,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(
                      color: AppColors.highlightSurface,
                      shape: BoxShape.circle,
                    ),
                    child: Text(
                      '2',
                      style: GoogleFonts.inter(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryLightMode,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    otpSent
                        ? 'SMS VERIFICATION CODE'
                        : 'MOBILE NUMBER · REQUIRED',
                    style: GoogleFonts.inter(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.9,
                      color: AppColors.secondary,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              if (!otpSent) ...[
                // Unified +91 Phone Field
                _PhoneInputField(
                  controller: _phoneController,
                  hasError: _phoneError != null,
                  isValid: _isPhoneValid,
                  enabled: !_loading,
                  onSubmitted: (_) {
                    if (_isPhoneValid && !_loading) _sendOtp();
                  },
                  onChanged: (_) {
                    if (_phoneError != null) {
                      setState(() => _phoneError = null);
                    }
                  },
                ),
                const SizedBox(height: 8),
                if (_phoneError != null)
                  _inlineError(_phoneError!)
                else
                  Text(
                    'We’ll send a 6-digit one-time password via SMS.',
                    style: GoogleFonts.inter(
                      fontSize: 12,
                      color: AppColors.textSecondaryLight,
                    ),
                  ),
                const SizedBox(height: 18),
                AstroPrimaryButton(
                  label: 'Send OTP',
                  icon: Icons.sms_outlined,
                  loading: _loading,
                  onPressed: (_loading || !_isPhoneValid) ? null : _sendOtp,
                ),
              ] else ...[
                // 6-Digit Individual OTP Boxes
                _OtpPinInput(
                  controller: _otpController,
                  focusNode: _otpFocusNode,
                  hasError: _otpError != null,
                  enabled: !_loading,
                  onChanged: (val) {
                    if (_otpError != null) setState(() => _otpError = null);
                    if (val.length == 6) _verifyOtp();
                  },
                ),
                const SizedBox(height: 10),
                if (_otpError != null) _inlineError(_otpError!),
                const SizedBox(height: 14),
                AstroPrimaryButton(
                  label: 'Verify OTP & Continue',
                  icon: Icons.check_circle_outline_rounded,
                  loading: _loading,
                  onPressed: (_loading || _otpController.text.length < 6)
                      ? null
                      : _verifyOtp,
                ),
                const SizedBox(height: 6),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    TextButton(
                      onPressed: (_loading || _resendSeconds > 0)
                          ? null
                          : _sendOtp,
                      style: TextButton.styleFrom(
                        minimumSize: const Size(0, 44),
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                      ),
                      child: Text(
                        _resendSeconds > 0
                            ? 'Resend in 0:${_resendSeconds.toString().padLeft(2, '0')}'
                            : 'Resend OTP',
                        style: AppTypography.tabular(
                          GoogleFonts.inter(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: _loading ? null : _changeNumber,
                      style: TextButton.styleFrom(
                        minimumSize: const Size(0, 44),
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                      ),
                      child: const Text('Change number'),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _inlineError(String message) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: AppColors.errorSoft,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.error_outline_rounded,
            size: 17,
            color: AppColors.errorLight,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: GoogleFonts.inter(
                fontSize: 12.5,
                height: 1.38,
                fontWeight: FontWeight.w500,
                color: AppColors.errorLight,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _trustPill(IconData icon, String label) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 13.5, color: AppColors.textSecondaryLight),
        const SizedBox(width: 4),
        Text(
          label,
          style: GoogleFonts.inter(
            fontSize: 11.5,
            fontWeight: FontWeight.w500,
            color: AppColors.textSecondaryLight,
          ),
        ),
      ],
    );
  }
}

/// 3-step visual roadmap: Google → Mobile OTP → Birth Details.
class _JourneyStepper extends StatelessWidget {
  const _JourneyStepper({
    required this.activeIndex,
    required this.completedCount,
  });

  final int activeIndex;
  final int completedCount;

  static const _labels = ['Google', 'Mobile OTP', 'Birth Details'];

  @override
  Widget build(BuildContext context) {
    return Row(
      children: List.generate(_labels.length * 2 - 1, (i) {
        if (i.isOdd) {
          final done = (i ~/ 2) < completedCount;
          return Expanded(
            child: Container(
              height: 2,
              margin: const EdgeInsets.only(bottom: 18, left: 4, right: 4),
              color: done ? AppColors.successLight : AppColors.softLavender,
            ),
          );
        }
        final idx = i ~/ 2;
        final done = idx < completedCount;
        final active = idx == activeIndex;
        return SizedBox(
          width: 80,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              AnimatedContainer(
                duration: AppMotion.standard,
                width: 26,
                height: 26,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: done
                      ? AppColors.successLight
                      : active
                      ? AppColors.primaryLightMode
                      : AppColors.softLavender,
                ),
                child: done
                    ? const Icon(
                        Icons.check_rounded,
                        size: 15,
                        color: Colors.white,
                      )
                    : Text(
                        '${idx + 1}',
                        style: AppTypography.tabular(
                          GoogleFonts.inter(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: active
                                ? Colors.white
                                : AppColors.textSecondaryLight,
                          ),
                        ),
                      ),
              ),
              const SizedBox(height: 5),
              Text(
                _labels[idx],
                textAlign: TextAlign.center,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: GoogleFonts.inter(
                  fontSize: 11,
                  fontWeight: active || done ? FontWeight.w700 : FontWeight.w500,
                  color: done
                      ? AppColors.successLight
                      : active
                      ? AppColors.primaryLightMode
                      : AppColors.textSecondaryLight,
                ),
              ),
            ],
          ),
        );
      }),
    );
  }
}

/// Official-style Google Sign-In button with crisp 4-color vector G mark.
class _GoogleSignInButton extends StatelessWidget {
  const _GoogleSignInButton({
    required this.loading,
    required this.onPressed,
  });

  final bool loading;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: AppControlHeight.button,
      child: OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          backgroundColor: AppColors.surfaceLight,
          foregroundColor: AppColors.textPrimaryLight,
          side: const BorderSide(color: AppColors.highlightSurface, width: 1.4),
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.button),
          ),
        ),
        child: loading
            ? const SizedBox.square(
                dimension: 20,
                child: CircularProgressIndicator(
                  strokeWidth: 2.2,
                  color: AppColors.primaryLightMode,
                ),
              )
            : Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const SizedBox(
                    width: 22,
                    height: 22,
                    child: CustomPaint(painter: _GoogleGLogoPainter()),
                  ),
                  const SizedBox(width: 12),
                  Text(
                    'Continue with Google',
                    style: GoogleFonts.inter(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textPrimaryLight,
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

class _GoogleGLogoPainter extends CustomPainter {
  const _GoogleGLogoPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width;
    final stroke = s * 0.2;
    final rect = Rect.fromLTWH(
      stroke / 2,
      stroke / 2,
      s - stroke,
      s - stroke,
    );
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.butt;

    // Red top arc
    paint.color = const Color(0xFFEA4335);
    canvas.drawArc(rect, -2.35, 1.55, false, paint);
    // Yellow left arc
    paint.color = const Color(0xFFFBBC05);
    canvas.drawArc(rect, 2.35, 1.58, false, paint);
    // Green bottom arc
    paint.color = const Color(0xFF34A853);
    canvas.drawArc(rect, 0.78, 1.58, false, paint);
    // Blue right arc
    paint.color = const Color(0xFF4285F4);
    canvas.drawArc(rect, -0.05, 0.85, false, paint);
    // Blue crossbar
    final barPaint = Paint()..color = const Color(0xFF4285F4);
    canvas.drawRect(
      Rect.fromLTWH(s * 0.5, s * 0.41, s * 0.49, s * 0.19),
      barPaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Unified +91 Indian mobile input with numeric-only formatting and live check.
class _PhoneInputField extends StatelessWidget {
  const _PhoneInputField({
    required this.controller,
    required this.hasError,
    required this.isValid,
    required this.enabled,
    required this.onChanged,
    required this.onSubmitted,
  });

  final TextEditingController controller;
  final bool hasError;
  final bool isValid;
  final bool enabled;
  final ValueChanged<String> onChanged;
  final ValueChanged<String> onSubmitted;

  @override
  Widget build(BuildContext context) {
    final borderColor = hasError
        ? AppColors.errorLight
        : isValid
        ? AppColors.successLight
        : AppColors.borderLight;

    return AnimatedContainer(
      duration: AppMotion.fast,
      height: AppControlHeight.input,
      padding: const EdgeInsets.symmetric(horizontal: 14),
      decoration: BoxDecoration(
        color: AppColors.surfaceLight,
        borderRadius: BorderRadius.circular(AppRadius.input),
        border: Border.all(
          color: borderColor,
          width: hasError || isValid ? 1.5 : 1.0,
        ),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: AppColors.secondaryBackground,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Text(
              'IN +91',
              style: AppTypography.tabular(
                GoogleFonts.inter(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primaryLightMode,
                ),
              ),
            ),
          ),
          Container(
            width: 1,
            height: 24,
            margin: const EdgeInsets.symmetric(horizontal: 12),
            color: AppColors.dividerLight,
          ),
          Expanded(
            child: TextField(
              controller: controller,
              enabled: enabled,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.done,
              autofillHints: const [AutofillHints.telephoneNumber],
              inputFormatters: [
                FilteringTextInputFormatter.digitsOnly,
                LengthLimitingTextInputFormatter(10),
              ],
              onChanged: onChanged,
              onSubmitted: onSubmitted,
              style: AppTypography.tabular(
                GoogleFonts.inter(
                  fontSize: 16.5,
                  fontWeight: FontWeight.w600,
                  letterSpacing: 1.2,
                  color: AppColors.textPrimaryLight,
                ),
              ),
              decoration: InputDecoration(
                isDense: true,
                filled: false,
                fillColor: Colors.transparent,
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                contentPadding: EdgeInsets.zero,
                hintText: '98765 43210',
                hintStyle: AppTypography.tabular(
                  GoogleFonts.inter(
                    fontSize: 15.5,
                    fontWeight: FontWeight.w400,
                    letterSpacing: 1.0,
                    color: AppColors.textMutedLight,
                  ),
                ),
              ),
            ),
          ),
          if (isValid && !hasError)
            const Icon(
              Icons.check_circle_rounded,
              color: AppColors.successLight,
              size: 20,
            ),
        ],
      ),
    );
  }
}

/// 6-box OTP entry backed by a single hidden TextField for flawless paste,
/// backspace, and Android SMS OTP autofill support.
class _OtpPinInput extends StatelessWidget {
  const _OtpPinInput({
    required this.controller,
    required this.focusNode,
    required this.hasError,
    required this.enabled,
    required this.onChanged,
  });

  final TextEditingController controller;
  final FocusNode focusNode;
  final bool hasError;
  final bool enabled;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final code = controller.text;
    final hasFocus = focusNode.hasFocus;

    return GestureDetector(
      onTap: () {
        if (enabled) focusNode.requestFocus();
      },
      child: Stack(
        alignment: Alignment.center,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: List.generate(6, (i) {
              final filled = i < code.length;
              final active =
                  hasFocus &&
                  (i == code.length || (code.length == 6 && i == 5));
              return Expanded(
                child: AnimatedContainer(
                  duration: AppMotion.fast,
                  height: 54,
                  margin: EdgeInsets.only(right: i == 5 ? 0 : 8),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: filled
                        ? AppColors.highlightSurface.withValues(alpha: 0.45)
                        : AppColors.surfaceLight,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: hasError
                          ? AppColors.errorLight
                          : active
                          ? AppColors.primaryLightMode
                          : filled
                          ? AppColors.secondary
                          : AppColors.borderLight,
                      width: hasError || active ? 1.8 : 1.1,
                    ),
                  ),
                  child: Text(
                    filled ? code[i] : '',
                    style: AppTypography.tabular(
                      GoogleFonts.inter(
                        fontSize: 22,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryLightMode,
                      ),
                    ),
                  ),
                ),
              );
            }),
          ),
          // Invisible real input capturing keyboard, paste, and SMS autofill
          Opacity(
            opacity: 0,
            child: SizedBox(
              height: 54,
              child: TextField(
                controller: controller,
                focusNode: focusNode,
                enabled: enabled,
                keyboardType: TextInputType.number,
                autofillHints: const [AutofillHints.oneTimeCode],
                inputFormatters: [
                  FilteringTextInputFormatter.digitsOnly,
                  LengthLimitingTextInputFormatter(6),
                ],
                enableInteractiveSelection: false,
                onChanged: onChanged,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
