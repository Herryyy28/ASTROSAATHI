import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:speech_to_text/speech_to_text.dart' as stt;

import '../../../../core/config/app_config.dart';
import '../../../../core/engine/models/ai_data.dart';
import '../../../../core/providers/locale_provider.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/providers/subscription_provider.dart';
import '../../../../core/services/admob_service.dart';
import '../../../../core/services/content_report_service.dart';
import '../../../../core/services/telemetry_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../auth/data/auth_repository.dart';
import '../../../subscription/presentation/widgets/subscription_paywall_sheet.dart';
import '../providers/astro_baba_provider.dart';
import '../widgets/ai_memory_modal.dart';
import '../widgets/compare_dates_sheet.dart';
import '../widgets/cosmic_orb_painter.dart';

class AstroBabaScreen extends ConsumerStatefulWidget {
  const AstroBabaScreen({super.key, this.initialMessage});
  final String? initialMessage;
  @override
  ConsumerState<AstroBabaScreen> createState() => _AstroBabaScreenState();
}

class _AstroBabaScreenState extends ConsumerState<AstroBabaScreen> {
  final _controller = TextEditingController();
  final _scrollController = ScrollController();
  final FlutterTts _tts = FlutterTts();
  final stt.SpeechToText _speech = stt.SpeechToText();
  bool _isListening = false;
  bool _simpleMode = true;
  String? _speakingText;

  @override
  void initState() {
    super.initState();
    _loadSimpleMode();
    _tts.setCompletionHandler(() {
      if (mounted) setState(() => _speakingText = null);
    });
    if (widget.initialMessage?.isNotEmpty == true) {
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => _send(widget.initialMessage!),
      );
    }
  }

  Future<void> _loadSimpleMode() async {
    final prefs = await SharedPreferences.getInstance();
    if (mounted) {
      setState(() => _simpleMode = prefs.getBool('ai_simple_mode_v1') ?? true);
    }
  }

  Future<void> _toggleSimpleMode() async {
    final next = !_simpleMode;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('ai_simple_mode_v1', next);
    if (mounted) setState(() => _simpleMode = next);
  }

  Future<void> _explainSimply(String text) async {
    final lang = ref.read(localeProvider).code;
    String out =
        'In simple words: Focus on one important task calmly today and avoid rushing decisions.';
    try {
      const envUrl = String.fromEnvironment('API_BASE_URL');
      final base = (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl)
          .replaceAll(RegExp(r'/+$'), '');
      final res = await http
          .post(
            Uri.parse('$base/ai/explain-simple'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'text': text, 'lang': lang}),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final d = jsonDecode(res.body) as Map<String, dynamic>;
        out = (d['simpleText'] ?? out).toString();
      }
    } catch (_) {}
    if (!mounted) return;
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.surfaceLight,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 26),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'In Simple Words',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              Text(out, style: const TextStyle(fontSize: 14.5, height: 1.45)),
            ],
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    _tts.stop();
    _speech.stop();
    _controller.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  String _ttsLocale() {
    final code = ref.read(localeProvider).code;
    return switch (code) {
      'hi' => 'hi-IN',
      'gu' => 'gu-IN',
      _ => 'en-IN',
    };
  }

  String _sttLocale() {
    final code = ref.read(localeProvider).code;
    return switch (code) {
      'hi' => 'hi_IN',
      'gu' => 'gu_IN',
      _ => 'en_IN',
    };
  }

  Future<void> _toggleSpeak(String text) async {
    try {
      if (_speakingText == text) {
        await _tts.stop();
        if (mounted) setState(() => _speakingText = null);
        return;
      }
      await _tts.stop();
      await _tts.setLanguage(_ttsLocale());
      await _tts.setSpeechRate(0.48);
      if (mounted) setState(() => _speakingText = text);
      await _tts.speak(text);
    } catch (e) {
      debugPrint('TTS unavailable: $e');
      if (mounted) setState(() => _speakingText = null);
    }
  }

  Future<void> _toggleVoiceInput() async {
    try {
      if (_isListening) {
        await _speech.stop();
        if (mounted) setState(() => _isListening = false);
        return;
      }
      final available = await _speech.initialize(
        onStatus: (s) {
          if ((s == 'done' || s == 'notListening') && mounted) {
            setState(() => _isListening = false);
          }
        },
        onError: (_) {
          if (mounted) setState(() => _isListening = false);
        },
      );
      if (!available) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Microphone speech recognition unavailable.'),
            ),
          );
        }
        return;
      }
      setState(() => _isListening = true);
      await _speech.listen(
        listenOptions: stt.SpeechListenOptions(localeId: _sttLocale()),
        onResult: (result) {
          if (!mounted) return;
          setState(() {
            _controller.text = result.recognizedWords;
            _controller.selection = TextSelection.fromPosition(
              TextPosition(offset: _controller.text.length),
            );
          });
        },
      );
    } catch (e) {
      debugPrint('Speech input error: $e');
      if (mounted) setState(() => _isListening = false);
    }
  }

  void _showVoiceOrbSheet() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.surfaceLight,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (_, setModalState) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 30),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Live Voice AI Mode',
                  style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Tap the glowing orb to speak in English, Hindi, or Gujarati.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12.5,
                    color: AppColors.textSecondaryLight,
                  ),
                ),
                const SizedBox(height: 22),
                GestureDetector(
                  onTap: () async {
                    await _toggleVoiceInput();
                    setModalState(() {});
                  },
                  child: CosmicOrbWidget(
                    size: 132,
                    isSpeaking: _isListening || _speakingText != null,
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  _isListening
                      ? 'Listening… speak your question'
                      : 'Tap orb to start speaking',
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: _isListening
                        ? AppColors.errorLight
                        : AppColors.primaryLightMode,
                  ),
                ),
                const SizedBox(height: 14),
                FilledButton.icon(
                  icon: const Icon(Icons.arrow_upward_rounded, size: 17),
                  label: const Text('Ask Question'),
                  onPressed: () {
                    Navigator.pop(ctx);
                    if (_controller.text.trim().isNotEmpty) {
                      _send(_controller.text);
                    }
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _reportMessage(String text) async {
    final token = await ref.read(authRepositoryProvider).getAuthToken();
    final ok = await ContentReportService.instance.submitAiReport(
      authToken: token,
      messageText: text,
      reason: 'inappropriate_or_inaccurate',
    );
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          ok
              ? 'Reported to AstroSaathi moderation team. Thank you!'
              : 'Sign in first to submit a moderation report.',
        ),
      ),
    );
  }

  Future<void> _send(String text) async {
    final query = text.trim();
    if (query.isEmpty) return;
    final subscription = ref.read(subscriptionProvider.notifier);
    if (!subscription.canAskAiQuery()) {
      TelemetryService.instance.logEvent('ai_chat_limit_hit');
      if (mounted) {
        final action = await showModalBottomSheet<String>(
          context: context,
          backgroundColor: AppColors.surfaceLight,
          shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          builder: (ctx) => SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Daily 3 Free AI Chats Used',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimaryLight,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Watch one short video to unlock +1 free chat now, or upgrade to Pro for unlimited chats & zero ads.',
                    style: TextStyle(
                      fontSize: 13.5,
                      color: AppColors.textSecondaryLight,
                      height: 1.4,
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (AdMobService.instance.isSupported) ...[
                    FilledButton.tonalIcon(
                      icon: const Icon(Icons.play_circle_outline_rounded),
                      label: const Text('Watch 1 Short Video · +1 Free Chat'),
                      onPressed: () => Navigator.pop(ctx, 'rewarded'),
                    ),
                    const SizedBox(height: 10),
                  ],
                  FilledButton.icon(
                    icon: const Icon(Icons.workspace_premium_rounded),
                    label: const Text('Upgrade · Remove Ads & Unlimited AI'),
                    onPressed: () => Navigator.pop(ctx, 'upgrade'),
                  ),
                ],
              ),
            ),
          ),
        );

        if (!mounted) return;
        if (action == 'rewarded') {
          final earned = await AdMobService.instance.showRewardedForAiChat();
          if (!mounted) return;
          if (earned) {
            await subscription.grantBonusAiChat();
            TelemetryService.instance.logEvent('ai_rewarded_ad_earned');
            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('+1 free AI chat unlocked!')),
              );
            }
          } else {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Video unavailable right now. Please try again.'),
              ),
            );
          }
        } else if (action == 'upgrade') {
          SubscriptionPaywallSheet.show(
            context,
            reason:
                'You used your 3 free AI chats today. Subscribe to unlock unlimited chats & remove all ads.',
          );
        }
      }
      return;
    }
    _controller.clear();
    await subscription.recordAiQuery();
    TelemetryService.instance.logEvent('ai_chat_sent');
    await ref.read(astroBabaProvider.notifier).sendMessage(query);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final messages = ref.watch(astroBabaProvider);
    final loading = ref.watch(astroBabaLoadingProvider);
    final remaining = ref.watch(
      subscriptionProvider.select(
        (s) => s.isPremium ? 999 : 3 - s.aiQueriesToday,
      ),
    );
    final showSuggestions = messages.length <= 1;
    final suggestions = _suggestionsFor(
      ref.watch(activeProfileProvider).focusAreas,
    );
    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      resizeToAvoidBottomInset: true,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            AstroPrimaryHeader(
              eyebrow: 'Chart intelligence',
              title: 'Ask AstroSaathi',
              subtitle: 'Your chart-aware astrology guide',
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    constraints: const BoxConstraints(minHeight: 34),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 7,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.softLavender,
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.auto_awesome_rounded,
                          size: 14,
                          color: AppColors.primaryLightMode,
                        ),
                        const SizedBox(width: 5),
                        Text(
                          remaining > 100
                              ? 'Premium'
                              : '${remaining.clamp(0, 3)} left',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: AppColors.primaryLightMode,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 6),
                  Tooltip(
                    message: 'Live Voice AI Orb',
                    child: InkWell(
                      borderRadius: BorderRadius.circular(18),
                      onTap: _showVoiceOrbSheet,
                      child: Container(
                        padding: const EdgeInsets.all(3),
                        decoration: const BoxDecoration(
                          gradient: AppColors.purpleGradient,
                          shape: BoxShape.circle,
                        ),
                        child: const CosmicOrbWidget(size: 28, isSpeaking: false),
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Tooltip(
                    message: 'Manage AI Memory & History',
                    child: InkWell(
                      borderRadius: BorderRadius.circular(18),
                      onTap: () => AiMemoryModal.show(context),
                      child: Container(
                        constraints: const BoxConstraints(
                          minHeight: 34,
                          minWidth: 34,
                        ),
                        padding: const EdgeInsets.all(7),
                        decoration: BoxDecoration(
                          color: AppColors.softLavender,
                          borderRadius: BorderRadius.circular(18),
                        ),
                        child: const Icon(
                          Icons.psychology_alt_rounded,
                          size: 18,
                          color: AppColors.primaryLightMode,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Container(
              width: double.infinity,
              margin: const EdgeInsets.fromLTRB(20, 4, 20, 4),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: AppColors.softLavender.withValues(alpha: 0.7),
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Row(
                children: [
                  Icon(
                    Icons.verified_user_outlined,
                    size: 13.5,
                    color: AppColors.primaryLightMode,
                  ),
                  SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      'AI guidance for reflection — not medical, legal, or financial advice.',
                      style: TextStyle(
                        fontSize: 10.5,
                        color: AppColors.textSecondaryLight,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                controller: _scrollController,
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                children: [
                  if (showSuggestions) ...[
                    const SizedBox(height: 12),
                    const Text(
                      'YOUR GOALS (MEMORY)',
                      style: TextStyle(
                        fontSize: 11,
                        letterSpacing: .7,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryLightMode,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        for (final g in const [
                          'Job Switch',
                          'Marriage Timing',
                          'Business Growth',
                          'Family Peace',
                        ])
                          ActionChip(
                            avatar: const Icon(
                              Icons.bookmark_outline_rounded,
                              size: 13,
                              color: AppColors.primaryLightMode,
                            ),
                            backgroundColor: AppColors.softLavender,
                            label: Text(
                              g,
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            onPressed: () => _send(
                              'Guide me on my goal: $g based on my chart.',
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    const Text(
                      'FAMILY & PARENT PACKS',
                      style: TextStyle(
                        fontSize: 11,
                        letterSpacing: .7,
                        fontWeight: FontWeight.w700,
                        color: AppColors.secondary,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        ActionChip(
                          avatar: Icon(
                            _simpleMode
                                ? Icons.auto_awesome_rounded
                                : Icons.menu_book_rounded,
                            size: 13,
                            color: AppColors.primaryLightMode,
                          ),
                          backgroundColor: AppColors.softLavender,
                          label: Text(
                            _simpleMode ? 'Mode: Simple' : 'Mode: Jyotish',
                            style: const TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          onPressed: _toggleSimpleMode,
                        ),
                        ActionChip(
                          avatar: const Icon(
                            Icons.compare_arrows_rounded,
                            size: 13,
                            color: AppColors.actionPurple,
                          ),
                          label: const Text(
                            'Compare 2 Dates',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          onPressed: () => showCompareDatesSheet(context),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        for (final pack in const [
                          (
                            'Child Education',
                            'What supports my child’s education and focus this year?',
                          ),
                          (
                            'Griha Pravesh',
                            'What should our family check before planning a Griha Pravesh?',
                          ),
                          (
                            'Partnership',
                            'What strengths and cautions matter in a business partnership?',
                          ),
                          (
                            'Senior Wellbeing',
                            'What simple daily routine supports calm senior wellbeing?',
                          ),
                        ])
                          ActionChip(
                            avatar: const Icon(
                              Icons.family_restroom_rounded,
                              size: 13,
                              color: AppColors.actionPurple,
                            ),
                            label: Text(
                              pack.$1,
                              style: const TextStyle(fontSize: 11.5),
                            ),
                            onPressed: () => _send(pack.$2),
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    const Text(
                      'SUGGESTED FOR YOU',
                      style: TextStyle(
                        fontSize: 12,
                        letterSpacing: .7,
                        fontWeight: FontWeight.w600,
                        color: AppColors.secondary,
                      ),
                    ),
                    const SizedBox(height: 10),
                    ...suggestions.map(
                      (q) => Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: AstroCard(
                          onTap: () => _send(q),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 17,
                          ),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.auto_awesome,
                                size: 18,
                                color: AppColors.secondary,
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Text(
                                  q,
                                  style: const TextStyle(
                                    fontSize: 14.5,
                                    color: AppColors.textPrimaryLight,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                  if (!showSuggestions) ...[
                    const SizedBox(height: 20),
                    ...messages.map(_bubble),
                  ],
                  if (loading)
                    const Padding(
                      padding: EdgeInsets.only(top: 8),
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: _TypingDots(),
                      ),
                    ),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
              decoration: const BoxDecoration(
                color: AppColors.backgroundLight,
                border: Border(top: BorderSide(color: AppColors.softLavender)),
              ),
              child: AstroInput(
                controller: _controller,
                hintText: _isListening
                    ? 'Listening… speak now'
                    : 'Ask AstroSaathi anything…',
                onSubmitted: loading ? null : _send,
                suffixIcon: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    IconButton(
                      tooltip: _isListening ? 'Stop listening' : 'Voice input',
                      onPressed: loading ? null : _toggleVoiceInput,
                      icon: Icon(
                        _isListening
                            ? Icons.mic_rounded
                            : Icons.mic_none_rounded,
                        color: _isListening
                            ? AppColors.errorLight
                            : AppColors.primaryLightMode,
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(right: 5),
                      child: IconButton(
                        onPressed: loading
                            ? null
                            : () => _send(_controller.text),
                        icon: const Icon(
                          Icons.arrow_upward_rounded,
                          color: Colors.white,
                        ),
                        style: IconButton.styleFrom(
                          backgroundColor: AppColors.actionPurple,
                          disabledBackgroundColor: AppColors.highlightSurface,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<String> _suggestionsFor(List<String> focusAreas) {
    const prompts = <String, String>{
      'Love & Relationships': 'What relationship pattern should I notice?',
      'Marriage': 'What does my chart show about marriage?',
      'Career': 'How is my current career period?',
      'Money & Wealth': 'What should I know about money right now?',
      'Health & Wellness': 'How can I support my wellbeing today?',
      'Family': 'What patterns are active around family?',
      'Education': 'What supports learning and study right now?',
      'Business': 'What should I prioritize in business?',
      'Spiritual Growth': 'What supports my spiritual growth now?',
      'Life Purpose': 'What theme is guiding my life purpose?',
      'Personal Growth': 'Where is my strongest growth opportunity?',
      'Timing & Decisions': 'What is the best timing theme for decisions?',
    };
    final values =
        focusAreas.map((area) => prompts[area]).whereType<String>().toList()
          ..addAll(const [
            'How is the current transit affecting me?',
            'What should I focus on today?',
            'What theme is shaping my month ahead?',
          ]);
    return values.toSet().take(5).toList();
  }

  Widget _bubble(ChatMessage message) {
    final aiData = message.aiData;
    final hasCitations = aiData != null && aiData.citations.isNotEmpty;
    final isNoEvidence = aiData != null && !aiData.evidenceAvailable;

    return Align(
      alignment: message.isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        constraints: BoxConstraints(maxWidth: hasCitations ? 340 : 310),
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 12),
        decoration: BoxDecoration(
          color: message.isUser
              ? AppColors.secondary
              : message.isError
              ? AppColors.softLavender
              : AppColors.surfaceLight,
          borderRadius: BorderRadius.only(
            topLeft: const Radius.circular(20),
            topRight: const Radius.circular(20),
            bottomLeft: Radius.circular(message.isUser ? 20 : 5),
            bottomRight: Radius.circular(message.isUser ? 5 : 20),
          ),
          border: message.isUser
              ? null
              : Border.all(color: AppColors.borderLight),
          boxShadow: message.isUser
              ? null
              : [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.03),
                    blurRadius: 8,
                    offset: const Offset(0, 2),
                  ),
                ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (!message.isUser && aiData != null) ...[
              Container(
                margin: const EdgeInsets.only(bottom: 6),
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                decoration: BoxDecoration(
                  color: (aiData.uncertaintyFlags?['isChartMissing'] == true)
                      ? Colors.amber.withValues(alpha: 0.15)
                      : const Color(0xFFE8F5E9),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      (aiData.uncertaintyFlags?['isChartMissing'] == true)
                          ? Icons.cloud_outlined
                          : Icons.verified_user_rounded,
                      size: 11,
                      color:
                          (aiData.uncertaintyFlags?['isChartMissing'] == true)
                          ? const Color(0xFFB78103)
                          : const Color(0xFF2E7D32),
                    ),
                    const SizedBox(width: 4),
                    Text(
                      (aiData.uncertaintyFlags?['isChartMissing'] == true)
                          ? 'General Transit • Chart Not Provided'
                          : 'Verified Birth Chart Grounded',
                      style: TextStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w600,
                        color:
                            (aiData.uncertaintyFlags?['isChartMissing'] == true)
                            ? const Color(0xFFB78103)
                            : const Color(0xFF2E7D32),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            Text(
              message.text,
              style: TextStyle(
                height: 1.45,
                fontSize: 14,
                color: message.isUser
                    ? Colors.white
                    : AppColors.textPrimaryLight,
              ),
            ),
            if (message.isError)
              Padding(
                padding: const EdgeInsets.only(top: 6.0),
                child: OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    foregroundColor: AppColors.primaryLightMode,
                    side: const BorderSide(color: AppColors.primaryLightMode),
                  ),
                  icon: const Icon(Icons.refresh_rounded, size: 14),
                  label: const Text('Retry', style: TextStyle(fontSize: 12)),
                  onPressed: () =>
                      ref.read(astroBabaProvider.notifier).retryLastError(),
                ),
              ),
            if (isNoEvidence) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 6,
                ),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF3CD),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFFFFEEBA)),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: const [
                    Icon(
                      Icons.info_outline,
                      size: 14,
                      color: Color(0xFF856404),
                    ),
                    SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        'No direct scripture found in verified classical index. Answer formulated from fundamental Jyotish principles.',
                        style: TextStyle(
                          fontSize: 11,
                          color: Color(0xFF856404),
                          height: 1.3,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            if (hasCitations) ...[
              const SizedBox(height: 12),
              _buildCitationsSection(aiData),
            ],
            if (aiData != null && aiData.actions.isNotEmpty) ...[
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 4,
                children: aiData.actions
                    .take(2)
                    .map(
                      (act) => Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.softLavender.withValues(alpha: 0.6),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.check_circle_outline,
                              size: 12,
                              color: AppColors.primaryLightMode,
                            ),
                            const SizedBox(width: 4),
                            Flexible(
                              child: Text(
                                act,
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w500,
                                  color: AppColors.primaryLightMode,
                                ),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                      ),
                    )
                    .toList(),
              ),
            ],
            if (aiData != null && aiData.followUpQuestions.isNotEmpty) ...[
              const SizedBox(height: 10),
              const Text(
                'EXPLORE DEEPER:',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.5,
                  color: AppColors.secondary,
                ),
              ),
              const SizedBox(height: 4),
              Wrap(
                spacing: 6,
                runSpacing: 5,
                children: aiData.followUpQuestions
                    .map(
                      (q) => InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: () => _send(q),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 9,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.softLavender,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: AppColors.primaryLightMode.withValues(
                                alpha: 0.25,
                              ),
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.chat_bubble_outline_rounded,
                                size: 11,
                                color: AppColors.primaryLightMode,
                              ),
                              const SizedBox(width: 5),
                              Flexible(
                                child: Text(
                                  q,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w500,
                                    color: AppColors.textPrimaryLight,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    )
                    .toList(),
              ),
            ],
            if (!message.isUser && !message.isError) ...[
              const SizedBox(height: 6),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => _toggleSpeak(message.text),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 3,
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            _speakingText == message.text
                                ? Icons.stop_circle_outlined
                                : Icons.volume_up_outlined,
                            size: 13.5,
                            color: AppColors.primaryLightMode,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            _speakingText == message.text ? 'Stop' : 'Listen',
                            style: const TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w600,
                              color: AppColors.primaryLightMode,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => _explainSimply(message.text),
                    child: const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.lightbulb_outline_rounded,
                            size: 13,
                            color: AppColors.actionPurple,
                          ),
                          SizedBox(width: 4),
                          Text(
                            'Simple',
                            style: TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w600,
                              color: AppColors.actionPurple,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => _reportMessage(message.text),
                    child: const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.flag_outlined,
                            size: 13,
                            color: AppColors.textMutedLight,
                          ),
                          SizedBox(width: 4),
                          Text(
                            'Report',
                            style: TextStyle(
                              fontSize: 10.5,
                              color: AppColors.textMutedLight,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildCitationsSection(AstroBabaResponse aiData) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Icon(
              Icons.menu_book_rounded,
              size: 14,
              color: AppColors.actionPurple,
            ),
            const SizedBox(width: 6),
            const Text(
              'VERIFIED SCRIPTURAL CITATIONS',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.5,
                color: AppColors.actionPurple,
              ),
            ),
            const Spacer(),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(
                color: AppColors.softLavender,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                '${aiData.citations.length} Sources',
                style: const TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.bold,
                  color: AppColors.primaryLightMode,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        ...aiData.citations.map((c) => _buildCitationItem(c)),
        if (aiData.disagreements.isNotEmpty) ...[
          const SizedBox(height: 6),
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: Colors.amber.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: Colors.amber.withValues(alpha: 0.3)),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.compare_arrows_rounded,
                  size: 14,
                  color: Colors.deepOrange,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    aiData.disagreements.first,
                    style: const TextStyle(
                      fontSize: 11,
                      color: Color(0xFF7A4100),
                      height: 1.3,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildCitationItem(BookCitation citation) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.backgroundLight,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.borderLight),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  citation.bookTitle,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: AppColors.textPrimaryLight,
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                decoration: BoxDecoration(
                  color: AppColors.softLavender,
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text(
                  'p. ${citation.pageNumber}',
                  style: const TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                    color: AppColors.primaryLightMode,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            '${citation.author} • ${citation.chapter}',
            style: const TextStyle(
              fontSize: 11,
              fontStyle: FontStyle.italic,
              color: AppColors.secondary,
            ),
          ),
          if (citation.shloka != null && citation.shloka!.isNotEmpty) ...[
            const SizedBox(height: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
              decoration: BoxDecoration(
                color: const Color(0xFFFFF9E6),
                borderRadius: BorderRadius.circular(6),
                border: Border.all(color: const Color(0xFFFFECC0)),
              ),
              child: Text(
                citation.shloka!,
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFF6B4500),
                  fontFamily: 'serif',
                  height: 1.35,
                ),
              ),
            ),
          ],
          const SizedBox(height: 6),
          Text(
            citation.translation,
            style: const TextStyle(
              fontSize: 11.5,
              color: AppColors.textPrimaryLight,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _TypingDots extends StatefulWidget {
  const _TypingDots();
  @override
  State<_TypingDots> createState() => _TypingDotsState();
}

class _TypingDotsState extends State<_TypingDots>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 800),
  )..repeat();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AstroCard(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
    child: AnimatedBuilder(
      animation: _c,
      builder: (_, _) => Row(
        mainAxisSize: MainAxisSize.min,
        children: List.generate(
          3,
          (i) => Container(
            width: 6,
            height: 6,
            margin: const EdgeInsets.symmetric(horizontal: 2),
            decoration: BoxDecoration(
              color: AppColors.secondary.withValues(
                alpha: .35 + (((_c.value * 3).floor() % 3) == i ? .65 : 0),
              ),
              shape: BoxShape.circle,
            ),
          ),
        ),
      ),
    ),
  );
}
