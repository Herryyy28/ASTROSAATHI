import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:astrosaathi/core/engine/models/ai_data.dart';
import 'package:astrosaathi/core/network/astro_api_client.dart';
import 'package:astrosaathi/core/providers/repository_providers.dart';
import 'package:astrosaathi/features/ai/presentation/providers/astro_baba_provider.dart';
import 'package:astrosaathi/features/ai/presentation/screens/astro_baba_screen.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('Astro Baba AI Models & Memory Integration Tests', () {
    test('AstroBabaResponse correctly serializes conversationId and reusedMemories', () {
      final response = AstroBabaResponse(
        answer: 'Sun in the 10th house brings dignity and career success.',
        confidence: 'high',
        actions: ['Meditate at sunrise', 'Wear ruby if suited'],
        warnings: ['Avoid pride'],
        conversationId: 'test-conv-uuid-123',
        reusedMemories: [
          {'key': 'preferred_language', 'value': 'hi'},
          {'key': 'career_goal', 'value': 'civil services'},
        ],
        uncertaintyFlags: {'isChartMissing': false},
      );

      final json = response.toJson();
      expect(json['conversationId'], 'test-conv-uuid-123');
      expect(json['reusedMemories'], isNotNull);
      expect((json['reusedMemories'] as List).length, 2);

      final deserialized = AstroBabaResponse.fromJson(json);
      expect(deserialized.conversationId, 'test-conv-uuid-123');
      expect(deserialized.reusedMemories?.length, 2);
      expect(deserialized.uncertaintyFlags?['isChartMissing'], false);
    });

    test('AstroMemoryModel and AstroConversationModel deserialization', () {
      final memoryJson = {
        'id': 'mem-1',
        'key': 'explanation_depth',
        'value': 'concise and actionable',
        'category': 'preferences',
        'userApproved': true,
        'createdAt': '2026-10-15T12:00:00.000Z',
      };

      final memory = AstroMemoryModel.fromJson(memoryJson);
      expect(memory.id, 'mem-1');
      expect(memory.key, 'explanation_depth');
      expect(memory.value, 'concise and actionable');
      expect(memory.userApproved, isTrue);

      final convJson = {
        'id': 'conv-101',
        'title': 'Career & Dasha Analysis',
        'messageCount': 4,
        'summary': 'Seeker inquired about 10th house placements.',
        'updatedAt': '2026-10-15T12:05:00.000Z',
      };

      final conv = AstroConversationModel.fromJson(convJson);
      expect(conv.id, 'conv-101');
      expect(conv.title, 'Career & Dasha Analysis');
      expect(conv.messageCount, 4);
      expect(conv.summary, contains('10th house'));
    });

    test('AstroApiClient resolves configured base URL correctly', () async {
      SharedPreferences.setMockInitialValues({
        'custom_api_base_url': 'http://custom-host:8080/api/v1',
      });

      final client = AstroApiClient();
      final url = await client.getBaseUrl();
      expect(url, 'http://custom-host:8080/api/v1');
    });

    test('AstroApiClient constructor overrides stored URL', () async {
      SharedPreferences.setMockInitialValues({
        'custom_api_base_url': 'http://custom-host:8080/api/v1',
      });

      final client = AstroApiClient(customBaseUrl: 'http://override-host:3000/api/v1');
      final url = await client.getBaseUrl();
      expect(url, 'http://override-host:3000/api/v1');
    });
  });

  group('AstroBabaNotifier State Management Tests', () {
    test('Initializes with localized greeting', () async {
      final container = ProviderContainer(
        overrides: [
          useMockRepositoriesProvider.overrideWith((ref) => true),
        ],
      );
      addTearDown(container.dispose);

      final messages = container.read(astroBabaProvider);
      expect(messages.length, 1);
      expect(messages.first.isUser, isFalse);
      expect(messages.first.text, contains('Astro Baba'));
    });

    test('Clear history resets messages to greeting', () async {
      final container = ProviderContainer(
        overrides: [
          useMockRepositoriesProvider.overrideWith((ref) => true),
        ],
      );
      addTearDown(container.dispose);

      final notifier = container.read(astroBabaProvider.notifier);
      await notifier.sendMessage('Hello Astro Baba');
      expect(container.read(astroBabaProvider).length, greaterThan(1));

      await notifier.clearHistory();
      final cleared = container.read(astroBabaProvider);
      expect(cleared.length, 1);
      expect(cleared.first.isUser, isFalse);
      expect(notifier.activeConversationId, isNull);
    });
  });

  group('AstroBabaScreen Widget Tests', () {
    testWidgets('Renders header with memory management button and chat input',
        (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            useMockRepositoriesProvider.overrideWith((ref) => true),
          ],
          child: const MaterialApp(
            home: Scaffold(
              body: AstroBabaScreen(),
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      // Verify header texts
      expect(find.text('Ask AstroSaathi'), findsOneWidget);
      expect(find.text('Your chart-aware astrology guide'), findsOneWidget);

      // Verify Memory & History button presence
      expect(find.byIcon(Icons.psychology_alt_rounded), findsOneWidget);

      // Verify Send input field
      expect(find.byType(TextField), findsOneWidget);
    });
  });
}
