import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;

import '../../../../core/config/app_config.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../auth/data/auth_repository.dart';

/// In-app Feedback & "Request a City" sheet wired straight to Render Postgres
/// (`POST /api/v1/feedback`) so submissions appear in the Admin Web Panel.
class FeedbackModal extends ConsumerStatefulWidget {
  const FeedbackModal({super.key, this.initialCategory = 'CITY_REQUEST'});

  final String initialCategory;

  static Future<void> show(
    BuildContext context, {
    String initialCategory = 'CITY_REQUEST',
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surfaceLight,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (_) => FeedbackModal(initialCategory: initialCategory),
    );
  }

  @override
  ConsumerState<FeedbackModal> createState() => _FeedbackModalState();
}

class _FeedbackModalState extends ConsumerState<FeedbackModal> {
  late String _category;
  final _cityController = TextEditingController();
  final _messageController = TextEditingController();
  bool _submitting = false;
  String? _error;

  static const _categories = [
    ('CITY_REQUEST', 'Request City'),
    ('BUG', 'Report Bug'),
    ('FESTIVAL', 'Festival Idea'),
    ('OTHER', 'Other'),
  ];

  @override
  void initState() {
    super.initState();
    _category = widget.initialCategory;
  }

  @override
  void dispose() {
    _cityController.dispose();
    _messageController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final msg = _messageController.text.trim();
    final city = _cityController.text.trim();
    if (_category == 'CITY_REQUEST' && city.isEmpty && msg.isEmpty) {
      setState(() => _error = 'Enter your city and state/country.');
      return;
    }
    if (_category != 'CITY_REQUEST' && msg.length < 4) {
      setState(() => _error = 'Please share a few words about your feedback.');
      return;
    }

    FocusScope.of(context).unfocus();
    setState(() {
      _error = null;
      _submitting = true;
    });

    try {
      const envUrl = String.fromEnvironment('API_BASE_URL');
      final base = (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl)
          .replaceAll(RegExp(r'/+$'), '');
      final token = await ref.read(authRepositoryProvider).getAuthToken();
      final res = await http
          .post(
            Uri.parse('$base/feedback'),
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
              if (token != null && token.isNotEmpty)
                'Authorization': 'Bearer $token',
            },
            body: jsonEncode({
              'category': _category,
              'cityName': city,
              'message': msg.isNotEmpty ? msg : 'Please add city: $city',
            }),
          )
          .timeout(const Duration(seconds: 15));

      if (!mounted) return;
      if (res.statusCode >= 200 && res.statusCode < 300) {
        HapticFeedback.lightImpact();
        Navigator.pop(context);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            behavior: SnackBarBehavior.floating,
            content: Text('Thank you! Your feedback reached the AstroSaathi team.'),
          ),
        );
      } else {
        setState(() {
          _submitting = false;
          _error = 'Could not send right now (${res.statusCode}). Try again.';
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = 'Network issue. Check your connection and try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const AstroSheetHeader(
              title: 'Feedback & City Request',
              subtitle: 'Goes directly to the AstroSaathi team.',
            ),
            SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: _categories.map((c) {
                      final selected = _category == c.$1;
                      return ChoiceChip(
                        label: Text(c.$2),
                        selected: selected,
                        showCheckmark: false,
                        selectedColor: AppColors.primaryLightMode,
                        backgroundColor: AppColors.secondaryBackground,
                        labelStyle: GoogleFonts.inter(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                          color: selected
                              ? Colors.white
                              : AppColors.textPrimaryLight,
                        ),
                        onSelected: (_) => setState(() {
                          _category = c.$1;
                          _error = null;
                        }),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 16),
                  if (_category == 'CITY_REQUEST') ...[
                    AstroInput(
                      controller: _cityController,
                      hintText: 'City, State / Country (e.g. Anand, Gujarat)',
                      prefixIcon: Icons.location_on_outlined,
                      textCapitalization: TextCapitalization.words,
                    ),
                    const SizedBox(height: 12),
                  ],
                  TextField(
                    controller: _messageController,
                    maxLines: 3,
                    textCapitalization: TextCapitalization.sentences,
                    style: GoogleFonts.inter(
                      fontSize: 14.5,
                      color: AppColors.textPrimaryLight,
                    ),
                    decoration: InputDecoration(
                      hintText: _category == 'CITY_REQUEST'
                          ? 'Optional note (e.g. for family birth chart)…'
                          : 'Describe what happened or what you’d like added…',
                      filled: true,
                      fillColor: AppColors.surfaceLight,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(18),
                        borderSide:
                            const BorderSide(color: AppColors.borderLight),
                      ),
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 10),
                    Text(
                      _error!,
                      style: GoogleFonts.inter(
                        fontSize: 12.5,
                        color: AppColors.errorLight,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  AstroPrimaryButton(
                    label: 'Send to AstroSaathi',
                    icon: Icons.send_rounded,
                    loading: _submitting,
                    onPressed: _submitting ? null : _submit,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
