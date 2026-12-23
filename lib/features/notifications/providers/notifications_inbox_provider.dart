import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/config/app_config.dart';
import '../../../core/engine/choghadiya_calculator.dart';
import '../../../core/engine/hora_timeline_calculator.dart';
import '../../../core/providers/locale_provider.dart';
import '../../../core/providers/subscription_provider.dart';
import '../../../core/services/festivals_service.dart';

enum AppNotificationKind { live, announcement, festival, muhurat }

class AppNotificationItem {
  const AppNotificationItem({
    required this.id,
    required this.title,
    required this.body,
    required this.timeLabel,
    required this.kind,
    required this.isUnread,
  });

  final String id;
  final String title;
  final String body;
  final String timeLabel;
  final AppNotificationKind kind;
  final bool isUnread;

  AppNotificationItem copyWith({bool? isUnread}) => AppNotificationItem(
    id: id,
    title: title,
    body: body,
    timeLabel: timeLabel,
    kind: kind,
    isUnread: isUnread ?? this.isUnread,
  );
}

class NotificationsInboxState {
  const NotificationsInboxState({
    required this.items,
    required this.unreadCount,
    required this.loading,
  });

  final List<AppNotificationItem> items;
  final int unreadCount;
  final bool loading;
}

class NotificationsInboxNotifier extends StateNotifier<NotificationsInboxState> {
  NotificationsInboxNotifier(this._ref)
    : super(
        const NotificationsInboxState(
          items: [],
          unreadCount: 0,
          loading: true,
        ),
      ) {
    refresh();
  }

  final Ref _ref;
  static const _readIdsKey = 'notifications_read_ids_v1';
  Set<String> _readIds = {};

  Future<void> refresh() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getStringList(_readIdsKey) ?? const [];
      _readIds = saved.toSet();
    } catch (_) {}

    final now = DateTime.now();
    final todayKey = DateFormat('yyyy-MM-dd').format(now);
    final fmt = DateFormat('h:mm a');
    final list = <AppNotificationItem>[];

    // 1. Live Admin Broadcast Campaigns matching user's language / tier
    try {
      const envUrl = String.fromEnvironment('API_BASE_URL');
      final base = (envUrl.isNotEmpty ? envUrl : AppConfig.apiBaseUrl)
          .replaceAll(RegExp(r'/+$'), '');
      final res = await http
          .get(Uri.parse('$base/notifications/feed'))
          .timeout(const Duration(seconds: 7));
      if (res.statusCode >= 200 && res.statusCode < 300) {
        final decoded = jsonDecode(res.body);
        final rows = (decoded is Map ? decoded['items'] : null) as List?;
        final lang = _ref.read(localeProvider).code.toUpperCase();
        final isPro = _ref.read(isPremiumProvider);
        if (rows != null) {
          for (final raw in rows.whereType<Map<String, dynamic>>()) {
            final aud = (raw['audience'] ?? 'ALL').toString().toUpperCase();
            final matches =
                aud == 'ALL' ||
                aud == lang ||
                (aud == 'PRO' && isPro) ||
                (aud == 'FREE' && !isPro);
            if (!matches) continue;
            final id = 'camp_${raw['id']}';
            final created = DateTime.tryParse(
              raw['createdAt']?.toString() ?? '',
            )?.toLocal();
            list.add(
              AppNotificationItem(
                id: id,
                title: (raw['title'] ?? 'AstroSaathi Update').toString(),
                body: (raw['body'] ?? '').toString(),
                timeLabel: created != null
                    ? DateFormat('dd MMM · h:mm a').format(created)
                    : 'New',
                kind: AppNotificationKind.announcement,
                isUnread: !_readIds.contains(id),
              ),
            );
          }
        }
      }
    } catch (e) {
      debugPrint('Notification feed fetch skipped: $e');
    }

    // 2. Real-time Daily Vedic Windows (Choghadiya / Abhijit / Rahu Kaal)
    final chog = ChoghadiyaCalculator.computeAt(now);
    final hora = HoraTimelineCalculator.computeAt(now);
    list.add(
      AppNotificationItem(
        id: 'chog_${todayKey}_${chog.current.name}',
        title:
            'Now Active: ${chog.current.name} Choghadiya (${chog.current.qualityLabel})',
        body:
            '${fmt.format(chog.current.start)} – ${fmt.format(chog.current.end)} · ${chog.current.meaning}',
        timeLabel: 'Live now',
        kind: AppNotificationKind.live,
        isUnread: !_readIds.contains('chog_${todayKey}_${chog.current.name}'),
      ),
    );
    list.add(
      AppNotificationItem(
        id: 'abhijit_$todayKey',
        title: 'Abhijit Muhurat Today',
        body:
            'Most auspicious midday window: ${fmt.format(hora.abhijit.start)} – ${fmt.format(hora.abhijit.end)}.',
        timeLabel: 'Upcoming today',
        kind: AppNotificationKind.muhurat,
        isUnread: !_readIds.contains('abhijit_$todayKey'),
      ),
    );
    list.add(
      AppNotificationItem(
        id: 'rahu_$todayKey',
        title: 'Rahu Kaal Caution Window',
        body:
            'Avoid new starts between ${fmt.format(hora.rahuKaal.start)} – ${fmt.format(hora.rahuKaal.end)}.',
        timeLabel: 'Today',
        kind: AppNotificationKind.muhurat,
        isUnread: !_readIds.contains('rahu_$todayKey'),
      ),
    );

    // 3. Upcoming Festivals (next 14 days from live Festivals API/cache)
    final langCode = _ref.read(localeProvider).code;
    final festivals = _ref.read(festivalsProvider).valueOrNull ?? const [];
    final cutoff = DateFormat(
      'yyyy-MM-dd',
    ).format(now.add(const Duration(days: 14)));
    for (final f in festivals) {
      if (f.date.compareTo(todayKey) >= 0 && f.date.compareTo(cutoff) <= 0) {
        final id = 'fest_${f.id}';
        list.add(
          AppNotificationItem(
            id: id,
            title: 'Upcoming: ${f.titleForLocale(langCode)}',
            body: f.description.isNotEmpty
                ? f.description
                : 'Check puja vidhi & vrat timings inside Calendar.',
            timeLabel: f.date,
            kind: AppNotificationKind.festival,
            isUnread: !_readIds.contains(id),
          ),
        );
      }
    }

    final unread = list.where((e) => e.isUnread).length;
    state = NotificationsInboxState(
      items: list,
      unreadCount: unread,
      loading: false,
    );
  }

  Future<void> markAsRead(String id) async {
    if (_readIds.contains(id)) return;
    _readIds.add(id);
    final updated = state.items
        .map((e) => e.id == id ? e.copyWith(isUnread: false) : e)
        .toList();
    state = NotificationsInboxState(
      items: updated,
      unreadCount: updated.where((e) => e.isUnread).length,
      loading: false,
    );
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList(_readIdsKey, _readIds.toList());
    } catch (_) {}
  }

  Future<void> markAllRead() async {
    for (final item in state.items) {
      _readIds.add(item.id);
    }
    final updated = state.items.map((e) => e.copyWith(isUnread: false)).toList();
    state = NotificationsInboxState(
      items: updated,
      unreadCount: 0,
      loading: false,
    );
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList(_readIdsKey, _readIds.toList());
    } catch (_) {}
  }
}

final notificationsInboxProvider =
    StateNotifierProvider<NotificationsInboxNotifier, NotificationsInboxState>(
      (ref) => NotificationsInboxNotifier(ref),
    );
