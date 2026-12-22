import 'package:flutter_test/flutter_test.dart';
import 'package:astrosaathi/core/engine/models/ai_data.dart';
import 'package:astrosaathi/core/engine/mock_astrology_engine.dart';

void main() {
  group('50-Book Vedic Astrology Knowledge Engine - Model & Citation Tests', () {
    test('BookCitation serialization and deserialization', () {
      final citation = BookCitation(
        bookId: 'bphs',
        bookTitle: 'Brihat Parashara Hora Shastra',
        author: 'Maharishi Parashara',
        chapter: 'Chapter 12: Effects of the Tenth House',
        pageNumber: 142,
        shloka: 'दशमे भानुसंयुक्ते कीर्तिमान् राजपूजितः।',
        translation: 'Sun in 10th house gives leadership, honor, and prosperity.',
        relevanceScore: 0.95,
      );

      final json = citation.toJson();
      expect(json['bookId'], 'bphs');
      expect(json['pageNumber'], 142);
      expect(json['shloka'], 'दशमे भानुसंयुक्ते कीर्तिमान् राजपूजितः।');

      final deserialized = BookCitation.fromJson(json);
      expect(deserialized.bookTitle, 'Brihat Parashara Hora Shastra');
      expect(deserialized.pageNumber, 142);
      expect(deserialized.relevanceScore, 0.95);
    });

    test('MockAstrologyEngine returns genuine citations for career queries', () async {
      final engine = MockAstrologyEngine();
      final response = await engine.askAstroBaba(
        'What does astrology say about my career and Sun in the 10th house?',
        '2026-10-15',
        '28.6139,77.2090,5.5',
      );

      expect(response.evidenceAvailable, isTrue);
      expect(response.citations.isNotEmpty, isTrue);

      final firstCitation = response.citations.first;
      expect(firstCitation.bookTitle, contains('Brihat Parashara Hora Shastra'));
      expect(firstCitation.pageNumber, 142);
      expect(firstCitation.shloka, isNotNull);
      expect(firstCitation.shloka, contains('दशमे'));
    });

    test('MockAstrologyEngine returns genuine citations for relationship queries', () async {
      final engine = MockAstrologyEngine();
      final response = await engine.askAstroBaba(
        'What does my 7th house say about marriage and love?',
        '2026-10-15',
        '28.6139,77.2090,5.5',
      );

      expect(response.evidenceAvailable, isTrue);
      expect(response.citations.isNotEmpty, isTrue);
      expect(response.citations.first.chapter, contains('Seventh House'));
      expect(response.citations.first.pageNumber, 168);
    });

    test('MockAstrologyEngine returns genuine citations for remedies and Shani', () async {
      final engine = MockAstrologyEngine();
      final response = await engine.askAstroBaba(
        'What remedies should I do for Shani and Sade Sati?',
        '2026-10-15',
        '28.6139,77.2090,5.5',
      );

      expect(response.evidenceAvailable, isTrue);
      expect(response.citations.any((c) => c.bookTitle == 'Phaladeepika'), isTrue);
    });
  });
}
