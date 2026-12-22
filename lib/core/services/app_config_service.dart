import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config/app_config.dart';

class RemoteAppConfig {
  const RemoteAppConfig({
    this.maintenanceEnabled = false,
    this.maintenanceMessage = '',
    this.bannerEnabled = false,
    this.bannerTitle = '',
    this.bannerBody = '',
    this.minAppVersion = '1.0.0',
    this.aiChatEnabled = false,
    this.isFromCache = false,
  });

  final bool maintenanceEnabled;
  final String maintenanceMessage;
  final bool bannerEnabled;
  final String bannerTitle;
  final String bannerBody;
  final String minAppVersion;
  final bool aiChatEnabled;
  final bool isFromCache;

  Map<String, dynamic> toJson() => {
    'maintenanceEnabled': maintenanceEnabled,
    'maintenanceMessage': maintenanceMessage,
    'bannerEnabled': bannerEnabled,
    'bannerTitle': bannerTitle,
    'bannerBody': bannerBody,
    'minAppVersion': minAppVersion,
    'aiChatEnabled': aiChatEnabled,
  };

  factory RemoteAppConfig.fromJson(
    Map<String, dynamic> json, {
    bool isFromCache = false,
  }) => RemoteAppConfig(
    maintenanceEnabled: json['maintenanceEnabled'] == true,
    maintenanceMessage: (json['maintenanceMessage'] as String?) ?? '',
    bannerEnabled: json['bannerEnabled'] == true,
    bannerTitle: (json['bannerTitle'] as String?) ?? '',
    bannerBody: (json['bannerBody'] as String?) ?? '',
    minAppVersion: (json['minAppVersion'] as String?) ?? '1.0.0',
    aiChatEnabled: json['aiChatEnabled'] == true,
    isFromCache: isFromCache,
  );
}

const _appConfigCacheKey = 'cached_remote_app_config_v1';

/// Fetches live Remote App Config with SharedPreferences fallback so
/// offline users and Render cold starts still get consistent banners/rules.
final remoteAppConfigProvider = FutureProvider<RemoteAppConfig>((ref) async {
  SharedPreferences? prefs;
  RemoteAppConfig cached = const RemoteAppConfig(isFromCache: true);
  try {
    prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_appConfigCacheKey);
    if (raw != null && raw.isNotEmpty) {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        cached = RemoteAppConfig.fromJson(decoded, isFromCache: true);
      }
    }
  } catch (e) {
    debugPrint('RemoteAppConfig cache read skipped: $e');
  }

  try {
    const envUrl = String.fromEnvironment('API_BASE_URL');
    final base = (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl).replaceAll(
      RegExp(r'/+$'),
      '',
    );
    final res = await http
        .get(Uri.parse('$base/app-config'))
        .timeout(const Duration(seconds: 6));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      final decoded = jsonDecode(res.body);
      if (decoded is Map<String, dynamic>) {
        await prefs?.setString(_appConfigCacheKey, jsonEncode(decoded));
        return RemoteAppConfig.fromJson(decoded);
      }
    }
  } catch (e) {
    debugPrint('RemoteAppConfig fetch skipped (using cache): $e');
  }
  return cached;
});
