import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;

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
  });

  final bool maintenanceEnabled;
  final String maintenanceMessage;
  final bool bannerEnabled;
  final String bannerTitle;
  final String bannerBody;
  final String minAppVersion;
  final bool aiChatEnabled;

  factory RemoteAppConfig.fromJson(Map<String, dynamic> json) => RemoteAppConfig(
    maintenanceEnabled: json['maintenanceEnabled'] == true,
    maintenanceMessage: (json['maintenanceMessage'] as String?) ?? '',
    bannerEnabled: json['bannerEnabled'] == true,
    bannerTitle: (json['bannerTitle'] as String?) ?? '',
    bannerBody: (json['bannerBody'] as String?) ?? '',
    minAppVersion: (json['minAppVersion'] as String?) ?? '1.0.0',
    aiChatEnabled: json['aiChatEnabled'] == true,
  );
}

final remoteAppConfigProvider = FutureProvider<RemoteAppConfig>((ref) async {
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
        return RemoteAppConfig.fromJson(decoded);
      }
    }
  } catch (e) {
    debugPrint('RemoteAppConfig fetch skipped: $e');
  }
  return const RemoteAppConfig();
});
