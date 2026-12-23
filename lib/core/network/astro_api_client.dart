import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config/app_config.dart';
import '../engine/models/ai_data.dart';
import '../errors/app_exceptions.dart';
import 'api_result.dart';

/// Production-ready HTTP API Client for AstroSaathi backend services.
/// Manages base URL resolution, authentication headers, request timeouts,
/// offline states, and error transformations.
class AstroApiClient {
  AstroApiClient({String? customBaseUrl}) : _explicitBaseUrl = customBaseUrl;

  final String? _explicitBaseUrl;
  static const Duration _defaultTimeout = Duration(seconds: 25);

  /// Resolves the active API base URL.
  /// Priority:
  /// 1. Explicit constructor URL
  /// 2. SharedPreferences override ('custom_api_base_url')
  /// 3. Dart define compile-time constant ('API_BASE_URL')
  /// 4. Platform-aware default (10.0.2.2 for Android emulator, 127.0.0.1 for others)
  Future<String> getBaseUrl() async {
    final explicitBaseUrl = _explicitBaseUrl;
    if (explicitBaseUrl != null && explicitBaseUrl.isNotEmpty) {
      return explicitBaseUrl;
    }

    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString('custom_api_base_url');
      if (saved != null && saved.trim().isNotEmpty) {
        return saved.trim();
      }
    } catch (_) {}

    const envUrl = String.fromEnvironment('API_BASE_URL');
    if (envUrl.isNotEmpty) {
      return envUrl;
    }

    return AppConfig.apiBaseUrl;
  }

  /// Syncs a verified Firebase user (Google or Phone OTP) to PostgreSQL so
  /// they appear in the live Admin Web Panel.
  Future<ApiResult<Map<String, dynamic>>> syncUser({
    required String authToken,
    String? email,
    String? phoneNumber,
    String? displayName,
    required String authProvider,
  }) async {
    return _post<Map<String, dynamic>>(
      '/users/sync',
      {
        if (email != null && email.isNotEmpty) 'email': email,
        if (phoneNumber != null && phoneNumber.isNotEmpty)
          'phoneNumber': phoneNumber,
        if (displayName != null && displayName.isNotEmpty)
          'displayName': displayName,
        'authProvider': authProvider,
      },
      authToken: authToken,
      parser: (json) => json,
    );
  }

  /// Syncs the user's primary birth details to PostgreSQL.
  Future<ApiResult<Map<String, dynamic>>> syncUserProfile({
    required String authToken,
    required Map<String, dynamic> profileData,
  }) async {
    return _post<Map<String, dynamic>>(
      '/users/profile',
      profileData,
      authToken: authToken,
      parser: (json) => json,
    );
  }

  /// Syncs a family/partner birth profile to PostgreSQL (`birth_profiles`).
  Future<ApiResult<Map<String, dynamic>>> createBirthProfile({
    required String authToken,
    required Map<String, dynamic> profileData,
  }) async {
    return _post<Map<String, dynamic>>(
      '/profiles',
      profileData,
      authToken: authToken,
      parser: (json) => json,
    );
  }

  /// Fetches full user account, primary profile, and saved family profiles.
  Future<ApiResult<Map<String, dynamic>>> getFullAccountState({
    required String authToken,
  }) async {
    return _get<Map<String, dynamic>>(
      '/users/me',
      authToken: authToken,
      parser: (json) => json,
    );
  }

  /// Lists saved family/partner birth profiles from PostgreSQL.
  Future<ApiResult<List<Map<String, dynamic>>>> getBirthProfiles({
    required String authToken,
  }) async {
    return _get<List<Map<String, dynamic>>>(
      '/profiles',
      authToken: authToken,
      parser: (json) {
        final raw = json['data'];
        if (raw is List) {
          return raw.whereType<Map<String, dynamic>>().toList();
        }
        return const [];
      },
    );
  }

  /// Updates an existing family/partner birth profile in PostgreSQL.
  Future<ApiResult<Map<String, dynamic>>> updateBirthProfile({
    required String authToken,
    required String id,
    required Map<String, dynamic> profileData,
  }) async {
    return _sendRequest<Map<String, dynamic>>(
      'PATCH',
      '/profiles/$id',
      body: profileData,
      authToken: authToken,
      parser: (json) => json,
    );
  }

  /// Marks a saved birth profile as primary in PostgreSQL.
  Future<ApiResult<Map<String, dynamic>>> setPrimaryBirthProfile({
    required String authToken,
    required String id,
  }) async {
    return _sendRequest<Map<String, dynamic>>(
      'PATCH',
      '/profiles/$id/set-primary',
      authToken: authToken,
      parser: (json) => json,
    );
  }

  /// Deletes a family/partner birth profile in PostgreSQL.
  Future<ApiResult<Map<String, dynamic>>> deleteBirthProfile({
    required String authToken,
    required String id,
  }) async {
    return _sendRequest<Map<String, dynamic>>(
      'DELETE',
      '/profiles/$id',
      authToken: authToken,
      parser: (json) => json,
    );
  }

  /// Play Store compliant self-service account & data deletion.
  Future<ApiResult<Map<String, dynamic>>> deleteAccount({
    required String authToken,
  }) async {
    return _sendRequest<Map<String, dynamic>>(
      'DELETE',
      '/users/me',
      authToken: authToken,
      parser: (json) => json,
    );
  }

  /// Sends a query to Astro Baba AI with verified chart, memory, and conversation continuity.
  Future<ApiResult<AstroBabaResponse>> askAstroBaba({
    required String question,
    required DateTime date,
    required double latitude,
    required double longitude,
    String timeZone = '5.5',
    String language = 'en',
    String? conversationId,
    String? profileId,
    Map<String, dynamic>? birthDetails,
    String? authToken,
  }) async {
    final payload = {
      'question': question,
      'date': date.toIso8601String(),
      'lat': latitude,
      'lon': longitude,
      'tz': timeZone,
      'language': language,
      if (conversationId != null && conversationId.isNotEmpty)
        'conversationId': conversationId,
      if (profileId != null && profileId.isNotEmpty) 'profileId': profileId,
      'birthDetails': ?birthDetails,
    };

    return _post<AstroBabaResponse>(
      '/ai/ask',
      payload,
      authToken: authToken,
      parser: (json) {
        final data = json['data'] as Map<String, dynamic>? ?? json;
        return AstroBabaResponse.fromJson(data);
      },
    );
  }

  /// Retrieves previous conversations for the authenticated user.
  Future<ApiResult<List<AstroConversationModel>>> getConversations({
    String? authToken,
  }) async {
    return _get<List<AstroConversationModel>>(
      '/ai/conversations',
      authToken: authToken,
      parser: (json) {
        final list = (json['conversations'] as List<dynamic>?) ?? [];
        return list
            .map((e) => AstroConversationModel.fromJson(e as Map<String, dynamic>))
            .toList();
      },
    );
  }

  /// Retrieves details and chronological messages for a specific conversation.
  Future<ApiResult<Map<String, dynamic>>> getConversationDetails(
    String conversationId, {
    String? authToken,
  }) async {
    return _get<Map<String, dynamic>>(
      '/ai/conversations/$conversationId',
      authToken: authToken,
      parser: (json) => json,
    );
  }

  /// Deletes a conversation and its messages.
  Future<ApiResult<bool>> deleteConversation(
    String conversationId, {
    String? authToken,
  }) async {
    return _delete<bool>(
      '/ai/conversations/$conversationId',
      authToken: authToken,
      parser: (json) => json['success'] == true,
    );
  }

  /// Retrieves user-approved memories.
  Future<ApiResult<List<AstroMemoryModel>>> getMemories({
    String? authToken,
  }) async {
    return _get<List<AstroMemoryModel>>(
      '/ai/memories',
      authToken: authToken,
      parser: (json) {
        final list = (json['memories'] as List<dynamic>?) ?? [];
        return list
            .map((e) => AstroMemoryModel.fromJson(e as Map<String, dynamic>))
            .toList();
      },
    );
  }

  /// Saves a memory entry with explicit user consent.
  Future<ApiResult<AstroMemoryModel>> saveMemory({
    required String key,
    required String value,
    String category = 'life_context',
    String? conversationId,
    String? authToken,
  }) async {
    return _post<AstroMemoryModel>(
      '/ai/memories',
      {
        'key': key,
        'value': value,
        'category': category,
        'conversationId': ?conversationId,
      },
      authToken: authToken,
      parser: (json) =>
          AstroMemoryModel.fromJson(json['memory'] as Map<String, dynamic>),
    );
  }

  /// Deletes a memory entry (Right to be Forgotten).
  Future<ApiResult<bool>> deleteMemory(
    String memoryId, {
    String? authToken,
  }) async {
    return _delete<bool>(
      '/ai/memories/$memoryId',
      authToken: authToken,
      parser: (json) => json['success'] == true,
    );
  }

  /// Clears all stored memories for the user.
  Future<ApiResult<int>> clearAllMemories({
    String? authToken,
  }) async {
    return _delete<int>(
      '/ai/memories',
      authToken: authToken,
      parser: (json) => (json['deletedCount'] as num?)?.toInt() ?? 0,
    );
  }

  // --------------------------------------------------------------------------
  // Core HTTP Request Implementation
  // --------------------------------------------------------------------------

  Future<ApiResult<T>> _post<T>(
    String path,
    Map<String, dynamic> body, {
    String? authToken,
    required T Function(Map<String, dynamic> json) parser,
  }) async {
    return _sendRequest<T>('POST', path, body: body, authToken: authToken, parser: parser);
  }

  Future<ApiResult<T>> _get<T>(
    String path, {
    String? authToken,
    required T Function(Map<String, dynamic> json) parser,
  }) async {
    return _sendRequest<T>('GET', path, authToken: authToken, parser: parser);
  }

  Future<ApiResult<T>> _delete<T>(
    String path, {
    String? authToken,
    required T Function(Map<String, dynamic> json) parser,
  }) async {
    return _sendRequest<T>('DELETE', path, authToken: authToken, parser: parser);
  }

  Future<ApiResult<T>> _sendRequest<T>(
    String method,
    String path, {
    Map<String, dynamic>? body,
    String? authToken,
    required T Function(Map<String, dynamic> json) parser,
  }) async {
    final bool canRetry =
        method == 'GET' ||
        path == '/users/sync' ||
        path == '/users/profile' ||
        path == '/users/me' ||
        path.startsWith('/ai/');
    final int maxAttempts = canRetry ? 3 : 1;

    for (int attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        final base = (await getBaseUrl()).replaceAll(RegExp(r'/+$'), '');
        final uri = Uri.parse('$base$path');

        final headers = <String, String>{
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          if (authToken != null && authToken.isNotEmpty)
            'Authorization': 'Bearer $authToken',
        };
        final encodedBody = body != null ? jsonEncode(body) : null;

        final http.Response response;
        switch (method) {
          case 'POST':
            response = await http
                .post(uri, headers: headers, body: encodedBody)
                .timeout(_defaultTimeout);
            break;
          case 'DELETE':
            response = await http
                .delete(uri, headers: headers)
                .timeout(_defaultTimeout);
            break;
          case 'PATCH':
            response = await http
                .patch(uri, headers: headers, body: encodedBody)
                .timeout(_defaultTimeout);
            break;
          case 'GET':
          default:
            response = await http
                .get(uri, headers: headers)
                .timeout(_defaultTimeout);
            break;
        }

        final responseBody = response.body;

        if (response.statusCode >= 200 && response.statusCode < 300) {
          final dynamic decoded = jsonDecode(responseBody);
          if (decoded is Map<String, dynamic>) {
            return Success(parser(decoded));
          } else {
            return Success(parser({'data': decoded}));
          }
        }

        // Transient gateway / cold-start / rate-limit errors -> retry automatically
        if (attempt + 1 < maxAttempts &&
            (response.statusCode == 502 ||
                response.statusCode == 503 ||
                response.statusCode == 504 ||
                response.statusCode == 429)) {
          await Future.delayed(Duration(milliseconds: 1500 * (attempt + 1)));
          continue;
        }

        // Error Handling
        if (response.statusCode == 401 || response.statusCode == 403) {
          return Failure(
            AuthException(
              'Session expired or unauthorized. Please sign in again.',
              code: 'AUTH_REQUIRED_${response.statusCode}',
            ),
          );
        }

        if (response.statusCode == 404) {
          return Failure(
            NotFoundException(
              'The requested resource was not found.',
              'NOT_FOUND',
            ),
          );
        }

        String errorMsg = 'Server temporarily unavailable (${response.statusCode}). Please retry.';
        try {
          final errJson = jsonDecode(responseBody);
          if (errJson is Map && errJson['message'] != null) {
            errorMsg = errJson['message'].toString();
          }
        } catch (_) {}

        return Failure(
          ServerException(
            message: errorMsg,
            statusCode: response.statusCode,
          ),
        );
      } on FormatException {
        return const Failure(
          ServerException(
            message: 'Received an unexpected response from server. Please retry.',
          ),
        );
      } catch (e) {
        if (attempt + 1 < maxAttempts) {
          await Future.delayed(Duration(milliseconds: 1500 * (attempt + 1)));
          continue;
        }
        return const Failure(
          NetworkException(
            'Unable to reach AstroSaathi server right now. Check internet or try again in a moment.',
            'OFFLINE',
          ),
        );
      }
    }
    return const Failure(
      NetworkException(
        'Unable to reach AstroSaathi server right now. Please try again.',
        'OFFLINE',
      ),
    );
  }
}
