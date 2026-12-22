import 'dart:convert';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../../core/providers/astrology_provider.dart';
import '../../../../core/providers/locale_provider.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/engine/models/ai_data.dart';
import '../../../../core/providers/repository_providers.dart';
import '../../../../core/errors/app_exceptions.dart';
import '../../../auth/data/auth_repository.dart';

class AstroBabaNotifier extends StateNotifier<List<ChatMessage>> {
  AstroBabaNotifier(this.ref)
      : super([
          ChatMessage(
            text: _getGreeting(ref.read(localeProvider)),
            isUser: false,
          )
        ]) {
    _loadHistoryOrInitGreeting();
  }

  final Ref ref;
  String get _storageKey {
    final uid = ref.read(userSessionProvider).userId ?? 'guest';
    return 'astrobaba_chat_history_${uid}_v2';
  }

  String get _convIdStorageKey {
    final uid = ref.read(userSessionProvider).userId ?? 'guest';
    return 'astrobaba_active_conversation_id_${uid}_v2';
  }

  String? _activeConversationId;
  String? get activeConversationId => _activeConversationId;

  static String _getGreeting(AppLanguage lang) {
    switch (lang) {
      case AppLanguage.hindi:
        return 'प्रणाम। मैं एस्ट्रो बाबा हूँ, आपका वैदिक ज्योतिष एआई मार्गदर्शक। पारंपरिक ज्योतिषीय सिद्धांतों एवं आपकी जन्मपत्रिका के आधार पर आपके प्रश्नों में स्पष्टता लाने के लिए मैं यहाँ उपस्थित हूँ। आज आप किस विषय में मार्गदर्शन चाहते हैं?';
      case AppLanguage.gujarati:
        return 'પ્રણામ. હું એસ્ટ્રો બાબા છું, આપનો વૈદિક જ્યોતિષ એઆઈ માર્ગદર્શક. પરંપરાગત જ્યોતિષીય સિદ્ધાંતો અને આપની જન્મકુંડળીના આધાર પર આપના પ્રશ્નોમાં સ્પષ્ટતા લાવવા માટે હું અહીં ઉપસ્થિત છું. આજે આપ કયા વિષય પર માર્ગદર્શન મેળવવા માંગો છો?';
      case AppLanguage.english:
      default:
        return 'Namaste. I am Astro Baba, your Vedic astrology AI guide. Grounded in traditional Jyotish wisdom and your birth chart, I am here to help bring clarity and perspective to your life questions. How may I assist you today?';
    }
  }

  Future<void> _loadHistoryOrInitGreeting() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      _activeConversationId = prefs.getString(_convIdStorageKey);
      final raw = prefs.getString(_storageKey);
      if (raw != null && raw.isNotEmpty) {
        final List<dynamic> decoded = jsonDecode(raw) as List<dynamic>;
        final loaded = decoded
            .map((e) => ChatMessage.fromJson(e as Map<String, dynamic>))
            .toList();
        if (loaded.isNotEmpty) {
          state = loaded;
          return;
        }
      }
    } catch (_) {}

    _initGreeting();
  }

  void _initGreeting() {
    final lang = ref.read(localeProvider);
    state = [ChatMessage(text: _getGreeting(lang), isUser: false)];
    _persistHistory();
  }

  Future<void> _persistHistory() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final toSave =
          state.length > 50 ? state.sublist(state.length - 50) : state;
      final encoded = jsonEncode(toSave.map((m) => m.toJson()).toList());
      await prefs.setString(_storageKey, encoded);
      if (_activeConversationId != null) {
        await prefs.setString(_convIdStorageKey, _activeConversationId!);
      }
    } catch (_) {}
  }

  Future<void> clearHistory() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_storageKey);
    await prefs.remove(_convIdStorageKey);
    _activeConversationId = null;
    _initGreeting();
  }

  /// Restores and continues a previous conversation by ID from the backend.
  Future<bool> loadConversation(String conversationId) async {
    ref.read(astroBabaLoadingProvider.notifier).state = true;
    try {
      final apiClient = ref.read(astroApiClientProvider);
      final session = ref.read(userSessionProvider);
      final result = await apiClient.getConversationDetails(
        conversationId,
        authToken: session.token,
      );

      return result.when(
        success: (data) {
          final rawMessages = (data['messages'] as List<dynamic>?) ?? [];
          final restored = <ChatMessage>[];

          for (final raw in rawMessages) {
            final m = raw as Map<String, dynamic>;
            final q = m['userQuestion']?.toString();
            final a = m['aiAnswer']?.toString();
            if (q != null && q.isNotEmpty) {
              restored.add(ChatMessage(text: q, isUser: true));
            }
            if (a != null && a.isNotEmpty) {
              restored.add(ChatMessage(text: a, isUser: false));
            }
          }

          if (restored.isNotEmpty) {
            _activeConversationId = conversationId;
            state = restored;
            _persistHistory();
            return true;
          }
          return false;
        },
        failure: (_) => false,
      );
    } catch (_) {
      return false;
    } finally {
      ref.read(astroBabaLoadingProvider.notifier).state = false;
    }
  }

  Future<void> sendMessage(String text) async {
    if (text.trim().isEmpty) return;

    // Add user message
    state = [...state, ChatMessage(text: text, isUser: true)];

    // Mark loading
    ref.read(astroBabaLoadingProvider.notifier).state = true;
    _persistHistory();

    final lang = ref.read(localeProvider);
    final profile = ref.read(activeProfileProvider);
    final session = ref.read(userSessionProvider);
    final apiClient = ref.read(astroApiClientProvider);
    final isMockMode = ref.read(useMockRepositoriesProvider);

    try {
      late final AstroBabaResponse aiResponse;

      // 1. If not strictly locked to mock mode, call real backend API
      if (!isMockMode) {
        final apiResult = await apiClient.askAstroBaba(
          question: text,
          date: DateTime.now(),
          latitude: profile.latitude,
          longitude: profile.longitude,
          timeZone: profile.timezone.isNotEmpty ? profile.timezone : '5.5',
          language: lang.code,
          conversationId: _activeConversationId,
          profileId: profile.id.isNotEmpty ? profile.id : null,
          birthDetails: profile.dob.isNotEmpty
              ? {
                  'date': profile.dob,
                  'time': profile.birthTime,
                  'location': profile.birthPlace,
                  'latitude': profile.latitude,
                  'longitude': profile.longitude,
                  'timezone': profile.timezone,
                  'name': profile.name,
                }
              : null,
          authToken: session.token,
        );

        aiResponse = apiResult.when(
          success: (resp) {
            if (resp.conversationId != null) {
              _activeConversationId = resp.conversationId;
            }
            return resp;
          },
          failure: (exception) {
            // If offline, check if fallback is permitted
            if (exception is NetworkException) {
              throw exception;
            }
            if (exception is AuthException) {
              throw exception;
            }
            throw exception;
          },
        );
      } else {
        // Fallback demo engine
        final engine = ref.read(astrologyEngineProvider);
        final location = '${profile.latitude},${profile.longitude},${profile.timezone}';
        final date = DateTime.now().toIso8601String();
        final enrichedQuestion = profile.name.isNotEmpty
            ? '$text [Seeker: ${profile.name}, DOB: ${profile.dob}, Time: ${profile.birthTime}, Place: ${profile.birthPlace}]'
            : text;
        aiResponse = await engine.askAstroBaba(
          enrichedQuestion,
          date,
          location,
          languageCode: lang.code,
        );
      }

      state = [
        ...state,
        ChatMessage(
          text: aiResponse.answer,
          isUser: false,
          aiData: aiResponse,
        )
      ];
    } catch (e) {
      String errorMsg;
      if (e is AuthException) {
        if (lang == AppLanguage.hindi) {
          errorMsg = 'सत्र समाप्त हो गया है। कृपया पुनः साइन इन करें।';
        } else if (lang == AppLanguage.gujarati) {
          errorMsg = 'તમારું સત્ર સમાપ્ત થઈ ગયું છે. કૃપા કરીને ફરીથી સાઇન ઇન કરો.';
        } else {
          errorMsg = 'Your session has expired. Please sign in again.';
        }
      } else if (e is NetworkException) {
        if (lang == AppLanguage.hindi) {
          errorMsg = 'सर्वर से संपर्क नहीं हो सका। कृपया इंटरनेट कनेक्शन जांचें और पुनः प्रयास करें।';
        } else if (lang == AppLanguage.gujarati) {
          errorMsg = 'સર્વર સાથે જોડાણ થઈ શક્યું નથી. કૃપા કરીને ઇન્ટરનેટ કનેક્શન તપાસો અને ફરી પ્રયાસ કરો.';
        } else {
          errorMsg = 'Unable to connect to AstroSaathi backend. Please verify your connection and tap Retry.';
        }
      } else {
        if (lang == AppLanguage.hindi) {
          errorMsg = 'क्षमा करें, वर्तमान में नक्षत्र धुंधले हैं। नीचे "पुनः प्रयास करें" दबाएं।';
        } else if (lang == AppLanguage.gujarati) {
          errorMsg = 'માફ કરશો, અત્યારે ગ્રહો સ્પષ્ટ નથી. નીચે "ફરી પ્રયાસ" ટૅપ કરો.';
        } else {
          errorMsg = 'The stars are cloudy right now. Tap "Retry" to try again.';
        }
      }

      state = [
        ...state,
        ChatMessage(
          text: errorMsg,
          isUser: false,
          isError: true,
          retryQuery: text,
        )
      ];
    } finally {
      ref.read(astroBabaLoadingProvider.notifier).state = false;
      _persistHistory();
    }
  }

  /// Removes the last error message and re-sends its query.
  Future<void> retryLastError() async {
    final last = state.isNotEmpty ? state.last : null;
    if (last == null || !last.isError || last.retryQuery == null) return;
    state = state.sublist(0, state.length - 1);
    if (state.isNotEmpty && state.last.isUser) {
      state = state.sublist(0, state.length - 1);
    }
    await sendMessage(last.retryQuery!);
  }
}

final astroBabaProvider =
    StateNotifierProvider<AstroBabaNotifier, List<ChatMessage>>((ref) {
  return AstroBabaNotifier(ref);
});

/// True while Astro Baba is awaiting an AI response.
final astroBabaLoadingProvider = StateProvider<bool>((ref) => false);
