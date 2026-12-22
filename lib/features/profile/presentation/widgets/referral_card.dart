import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:share_plus/share_plus.dart';

import '../../../../core/config/app_config.dart';
import '../../../../core/providers/subscription_provider.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../auth/data/auth_repository.dart';

/// Opens a clean modal for:
/// 1) Family Referral Invite Code ("Share -> both get 3 ad-free days")
/// 2) Applying a Friend's Referral Code or Launch Promo Code (e.g. BETA30D)
Future<void> showReferralAndPromoModal(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.surfaceLight,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const _ReferralAndPromoSheet(),
  );
}

class _ReferralAndPromoSheet extends ConsumerStatefulWidget {
  const _ReferralAndPromoSheet();

  @override
  ConsumerState<_ReferralAndPromoSheet> createState() =>
      _ReferralAndPromoSheetState();
}

class _ReferralAndPromoSheetState
    extends ConsumerState<_ReferralAndPromoSheet> {
  final _codeCtrl = TextEditingController();
  String? _myCode;
  int _referredCount = 0;
  bool _loading = true;
  bool _submitting = false;
  String? _statusMsg;

  String get _base {
    const envUrl = String.fromEnvironment('API_BASE_URL');
    return (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl).replaceAll(
      RegExp(r'/+$'),
      '',
    );
  }

  @override
  void initState() {
    super.initState();
    _loadReferral();
  }

  @override
  void dispose() {
    _codeCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadReferral() async {
    try {
      final token = await ref.read(authRepositoryProvider).getAuthToken();
      if (token != null && token.isNotEmpty) {
        final res = await http
            .get(
              Uri.parse('$_base/referral/me'),
              headers: {'Authorization': 'Bearer $token'},
            )
            .timeout(const Duration(seconds: 8));
        if (res.statusCode >= 200 && res.statusCode < 300) {
          final json = jsonDecode(res.body) as Map<String, dynamic>;
          _myCode = json['referralCode']?.toString();
          _referredCount = (json['referredCount'] as num?)?.toInt() ?? 0;
        }
      }
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _redeemCode() async {
    final code = _codeCtrl.text.trim().toUpperCase();
    if (code.length < 3) {
      setState(() => _statusMsg = 'Enter a valid referral or promo code.');
      return;
    }
    setState(() {
      _submitting = true;
      _statusMsg = null;
    });
    try {
      final token = await ref.read(authRepositoryProvider).getAuthToken();
      if (token == null || token.isEmpty) {
        setState(() {
          _submitting = false;
          _statusMsg = 'Please sign in first.';
        });
        return;
      }
      final endpoint = code.startsWith('AS') && code.length == 8
          ? '$_base/referral/apply'
          : '$_base/promos/redeem';
      final res = await http
          .post(
            Uri.parse(endpoint),
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer $token',
            },
            body: jsonEncode({'code': code}),
          )
          .timeout(const Duration(seconds: 10));
      final body = jsonDecode(res.body) as Map<String, dynamic>;
      if (res.statusCode >= 200 && res.statusCode < 300) {
        _codeCtrl.clear();
        await ref.read(subscriptionProvider.notifier).syncFromServer(token);
        setState(() => _statusMsg = body['message']?.toString() ?? 'Applied!');
      } else {
        setState(() => _statusMsg = body['message']?.toString() ?? 'Invalid code.');
      }
    } catch (e) {
      setState(() => _statusMsg = 'Could not reach server. Try again.');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        24 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'Invite Family & Promo Codes',
            style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 6),
          const Text(
            'Share your invite code — when family joins, both of you unlock 3 ad-free Pro days!',
            style: TextStyle(
              fontSize: 13,
              color: AppColors.textSecondaryLight,
            ),
          ),
          const SizedBox(height: 14),
          if (_loading)
            const Center(child: CircularProgressIndicator())
          else if (_myCode != null)
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.softLavender,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'YOUR INVITE CODE',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primaryLightMode,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          _myCode!,
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 1.5,
                            color: AppColors.primaryLightMode,
                          ),
                        ),
                        Text(
                          '$_referredCount family member(s) joined',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textSecondaryLight,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Copy code',
                    icon: const Icon(Icons.copy_rounded),
                    onPressed: () {
                      Clipboard.setData(ClipboardData(text: _myCode!));
                      setState(() => _statusMsg = 'Invite code copied!');
                    },
                  ),
                  IconButton(
                    tooltip: 'Share invite',
                    icon: const Icon(Icons.share_rounded),
                    onPressed: () => Share.share(
                      'Join me on AstroSaathi — daily Panchang, Choghadiya & Vedic Kundli! Use my invite code $_myCode to unlock 3 free ad-free Pro days.',
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _codeCtrl,
                  textCapitalization: TextCapitalization.characters,
                  decoration: const InputDecoration(
                    labelText: 'Enter Promo or Invite Code',
                    hintText: 'e.g. BETA30D or AS1A2B3C',
                    border: OutlineInputBorder(),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: _submitting ? null : _redeemCode,
                child: _submitting
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Text('Apply'),
              ),
            ],
          ),
          if (_statusMsg != null) ...[
            const SizedBox(height: 10),
            Text(
              _statusMsg!,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: AppColors.primaryLightMode,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
