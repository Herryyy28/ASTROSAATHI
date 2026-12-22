import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import '../config/app_config.dart';

/// Submits user-flagged AI messages to `POST /api/v1/reports/content` so they
/// appear immediately in the Admin Panel's Moderation queue (Play Store AI policy).
class ContentReportService {
  ContentReportService._();
  static final ContentReportService instance = ContentReportService._();

  Future<bool> submitAiReport({
    required String? authToken,
    required String messageText,
    required String reason,
  }) async {
    if (authToken == null || authToken.isEmpty) return false;
    try {
      const envUrl = String.fromEnvironment('API_BASE_URL');
      final base = (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl)
          .replaceAll(RegExp(r'/+$'), '');
      final res = await http
          .post(
            Uri.parse('$base/reports/content'),
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer $authToken',
            },
            body: jsonEncode({
              'contentType': 'ai_reply',
              'contentSnippet': messageText.length > 500
                  ? messageText.substring(0, 500)
                  : messageText,
              'reason': reason,
            }),
          )
          .timeout(const Duration(seconds: 10));
      return res.statusCode >= 200 && res.statusCode < 300;
    } catch (e) {
      debugPrint('Content report submit skipped: $e');
      return false;
    }
  }
}
