import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:razorpay_flutter/razorpay_flutter.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/providers/subscription_provider.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/design_tokens.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../auth/data/auth_repository.dart';

/// Production Razorpay subscription & one-time pack paywall for AstroSaathi:
/// Fetches live prices from `/api/v1/payments/plans` (managed by Admin Growth & Offers).
class SubscriptionPaywallSheet extends ConsumerStatefulWidget {
  const SubscriptionPaywallSheet({super.key, this.reason, this.initialPlanId});

  final String? reason;
  final String? initialPlanId;

  static Future<void> show(
    BuildContext context, {
    String? reason,
    String? initialPlanId,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surfaceLight,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (_) => SubscriptionPaywallSheet(
        reason: reason,
        initialPlanId: initialPlanId,
      ),
    );
  }

  @override
  ConsumerState<SubscriptionPaywallSheet> createState() =>
      _SubscriptionPaywallSheetState();
}

class _SubscriptionPaywallSheetState
    extends ConsumerState<SubscriptionPaywallSheet> {
  late List<
    ({
      String id,
      PlanTier tier,
      String title,
      String price,
      String subtitle,
      String badge,
    })
  >
  _plans = [
    (
      id: 'plan_1m',
      tier: PlanTier.monthlyVip,
      title: '1 Month',
      price: '₹49',
      subtitle: 'Ad-free & unlimited AI for 30 days',
      badge: 'Starter',
    ),
    (
      id: 'plan_3m',
      tier: PlanTier.quarterlyVip,
      title: '3 Months',
      price: '₹129',
      subtitle: '90 days full access + priority PDFs',
      badge: 'Popular',
    ),
    (
      id: 'plan_1y',
      tier: PlanTier.yearlyVip,
      title: '1 Year',
      price: '₹499',
      subtitle: 'Best value · ~₹41/month all year',
      badge: 'Best Value',
    ),
    (
      id: 'pack_ai_5',
      tier: PlanTier.monthlyVip,
      title: '5 AI Question Pack',
      price: '₹19',
      subtitle: 'One-time · No auto-pay',
      badge: 'One-Time',
    ),
    (
      id: 'pdf_varshaphal_2027',
      tier: PlanTier.monthlyVip,
      title: '2027 Year-Ahead PDF',
      price: '₹49',
      subtitle: 'One-time · Full 12-month forecast PDF',
      badge: 'One-Time',
    ),
    (
      id: 'pdf_marriage_match',
      tier: PlanTier.quarterlyVip,
      title: 'Marriage Match PDF',
      price: '₹79',
      subtitle: 'One-time · 36-point Gun Milan PDF',
      badge: 'One-Time',
    ),
  ];

  late String _selectedPlanId;
  bool _processing = false;
  String? _error;
  Razorpay? _razorpay;
  String? _pendingOrderId;

  String get _apiBase {
    const envUrl = String.fromEnvironment('API_BASE_URL');
    return (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl).replaceAll(
      RegExp(r'/+$'),
      '',
    );
  }

  @override
  void initState() {
    super.initState();
    _selectedPlanId = widget.initialPlanId ?? 'plan_1y';
    _syncLivePrices();
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      _razorpay = Razorpay();
      _razorpay!.on(Razorpay.EVENT_PAYMENT_SUCCESS, _onPaymentSuccess);
      _razorpay!.on(Razorpay.EVENT_PAYMENT_ERROR, _onPaymentError);
      _razorpay!.on(Razorpay.EVENT_EXTERNAL_WALLET, _onExternalWallet);
    }
  }

  Future<void> _syncLivePrices() async {
    try {
      final res = await http
          .get(Uri.parse('$_apiBase/payments/plans'))
          .timeout(const Duration(seconds: 6));
      if (res.statusCode < 200 || res.statusCode >= 300) return;
      final body = jsonDecode(res.body) as Map<String, dynamic>;
      final serverPlans = (body['plans'] as List?) ?? const [];
      final priceMap = <String, String>{};
      for (final p in serverPlans.whereType<Map<String, dynamic>>()) {
        final id = p['id']?.toString();
        final amt = p['amountInr'];
        if (id != null && amt != null) priceMap[id] = '₹$amt';
      }
      if (!mounted || priceMap.isEmpty) return;
      setState(() {
        _plans = _plans
            .map(
              (p) => priceMap.containsKey(p.id)
                  ? (
                      id: p.id,
                      tier: p.tier,
                      title: p.title,
                      price: priceMap[p.id]!,
                      subtitle: p.subtitle,
                      badge: p.badge,
                    )
                  : p,
            )
            .toList();
      });
    } catch (_) {}
  }

  @override
  void dispose() {
    _razorpay?.clear();
    super.dispose();
  }

  Future<void> _startCheckout() async {
    HapticFeedback.lightImpact();
    setState(() {
      _error = null;
      _processing = true;
    });

    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) {
      setState(() {
        _processing = false;
        _error =
            'Razorpay native checkout runs on Android. Open the AstroSaathi Android app to subscribe.';
      });
      return;
    }

    try {
      final token = await ref.read(authRepositoryProvider).getAuthToken();
      if (token == null || token.isEmpty) {
        setState(() {
          _processing = false;
          _error = 'Please sign in first to purchase a subscription.';
        });
        return;
      }

      final res = await http
          .post(
            Uri.parse('$_apiBase/payments/create-order'),
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer $token',
            },
            body: jsonEncode({'planId': _selectedPlanId}),
          )
          .timeout(const Duration(seconds: 20));

      final body = jsonDecode(res.body) as Map<String, dynamic>;
      if (res.statusCode < 200 || res.statusCode >= 300) {
        setState(() {
          _processing = false;
          _error =
              (body['message']?.toString()) ??
              'Could not start checkout (${res.statusCode}).';
        });
        return;
      }

      final data = (body['data'] as Map<String, dynamic>?) ?? body;
      _pendingOrderId = data['orderId'] as String?;
      final session = ref.read(userSessionProvider);

      _razorpay!.open({
        'key': data['keyId'],
        'amount': data['amountPaise'],
        'currency': data['currency'] ?? 'INR',
        'name': 'AstroSaathi',
        'description': data['planName'] ?? 'Ad-Free & Unlimited AI',
        'order_id': _pendingOrderId,
        'prefill': {
          if (session.phoneNumber != null) 'contact': session.phoneNumber,
          if (session.email != null) 'email': session.email,
        },
        'theme': {'color': '#3F4DB8'},
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _processing = false;
        _error = 'Checkout failed: $e';
      });
    }
  }

  Future<void> _onPaymentSuccess(PaymentSuccessResponse response) async {
    final orderId = response.orderId ?? _pendingOrderId ?? '';
    final paymentId = response.paymentId ?? '';
    final signature = response.signature ?? '';

    try {
      final token = await ref.read(authRepositoryProvider).getAuthToken();
      final res = await http
          .post(
            Uri.parse('$_apiBase/payments/verify-signature'),
            headers: {
              'Content-Type': 'application/json',
              if (token != null && token.isNotEmpty)
                'Authorization': 'Bearer $token',
            },
            body: jsonEncode({
              'orderId': orderId,
              'paymentId': paymentId,
              'signature': signature,
            }),
          )
          .timeout(const Duration(seconds: 20));

      if (!mounted) return;
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final chosen = _plans.firstWhere((p) => p.id == _selectedPlanId);
        await ref.read(subscriptionProvider.notifier).upgradeToTier(chosen.tier);
        if (!mounted) return;
        Navigator.pop(context);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            behavior: SnackBarBehavior.floating,
            content: Text(
              'Welcome to AstroSaathi Pro (${chosen.title}) — Ads removed & Unlimited AI unlocked!',
            ),
          ),
        );
      } else {
        final body = jsonDecode(res.body);
        setState(() {
          _processing = false;
          _error =
              body['message']?.toString() ??
              'Payment verification failed. Contact support with $paymentId.';
        });
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _processing = false;
        _error = 'Verification error: $e';
      });
    }
  }

  void _onPaymentError(PaymentFailureResponse response) {
    if (!mounted) return;
    setState(() {
      _processing = false;
      _error = response.message?.isNotEmpty == true
          ? response.message
          : 'Payment was cancelled.';
    });
  }

  void _onExternalWallet(ExternalWalletResponse response) {
    if (!mounted) return;
    setState(() => _processing = false);
  }

  @override
  Widget build(BuildContext context) {
    final chosen = _plans.firstWhere((p) => p.id == _selectedPlanId);
    final isPremium = ref.watch(isPremiumProvider);

    return SafeArea(
      top: false,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          AstroSheetHeader(
            title: isPremium ? 'Your Pro Plan is Active' : 'Go Ad-Free & Unlimited AI',
            subtitle:
                widget.reason ?? 'Remove all ads and chat with AI AstroBaba without limits.',
          ),
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 22),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.secondaryBackground,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Column(
                      children: [
                        _benefitRow(Icons.block_rounded, 'Remove all ads permanently'),
                        const SizedBox(height: 8),
                        _benefitRow(Icons.auto_awesome_rounded, 'Unlimited AI AstroBaba chats (Free: 3/day)'),
                        const SizedBox(height: 8),
                        _benefitRow(Icons.cloud_done_outlined, 'Cloud backup for family Kundlis & PDFs'),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  ..._plans.map((plan) {
                    final selected = plan.id == _selectedPlanId;
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(18),
                        onTap: () {
                          HapticFeedback.selectionClick();
                          setState(() {
                            _selectedPlanId = plan.id;
                            _error = null;
                          });
                        },
                        child: AnimatedContainer(
                          duration: AppMotion.fast,
                          padding: const EdgeInsets.all(15),
                          decoration: BoxDecoration(
                            color: selected
                                ? AppColors.highlightSurface
                                : AppColors.surfaceLight,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(
                              color: selected
                                  ? AppColors.primaryLightMode
                                  : AppColors.borderLight,
                              width: selected ? 1.8 : 1.0,
                            ),
                          ),
                          child: Row(
                            children: [
                              Icon(
                                selected
                                    ? Icons.radio_button_checked_rounded
                                    : Icons.radio_button_off_rounded,
                                color: selected
                                    ? AppColors.primaryLightMode
                                    : AppColors.textSecondaryLight,
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Text(
                                          plan.title,
                                          style: GoogleFonts.inter(
                                            fontSize: 15,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.textPrimaryLight,
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 8,
                                            vertical: 2,
                                          ),
                                          decoration: BoxDecoration(
                                            color: selected
                                                ? AppColors.primaryLightMode
                                                : AppColors.softLavender,
                                            borderRadius: AppRadius.borderPill,
                                          ),
                                          child: Text(
                                            plan.badge,
                                            style: GoogleFonts.inter(
                                              fontSize: 11,
                                              fontWeight: FontWeight.w700,
                                              color: selected
                                                  ? Colors.white
                                                  : AppColors.primaryLightMode,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      plan.subtitle,
                                      style: GoogleFonts.inter(
                                        fontSize: 12,
                                        color: AppColors.textSecondaryLight,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Text(
                                plan.price,
                                style: AppTypography.tabular(
                                  GoogleFonts.inter(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryLightMode,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }),
                  if (_error != null) ...[
                    const SizedBox(height: 4),
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.errorSoft,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        _error!,
                        style: GoogleFonts.inter(
                          fontSize: 12.5,
                          color: AppColors.errorLight,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 14),
                  AstroPrimaryButton(
                    label: 'Pay ${chosen.price} via Razorpay',
                    icon: Icons.lock_outline_rounded,
                    loading: _processing,
                    onPressed: _processing ? null : _startCheckout,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Secured by Razorpay (UPI, Cards, NetBanking). Instant activation after server verification.',
                    textAlign: TextAlign.center,
                    style: GoogleFonts.inter(
                      fontSize: 11.5,
                      color: AppColors.textSecondaryLight,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _benefitRow(IconData icon, String text) => Row(
    children: [
      Icon(icon, size: 17, color: AppColors.primaryLightMode),
      const SizedBox(width: 9),
      Expanded(
        child: Text(
          text,
          style: GoogleFonts.inter(
            fontSize: 13,
            fontWeight: FontWeight.w500,
            color: AppColors.textPrimaryLight,
          ),
        ),
      ),
    ],
  );
}
