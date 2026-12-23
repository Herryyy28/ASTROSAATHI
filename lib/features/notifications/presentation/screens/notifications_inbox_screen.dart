import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../reminders/presentation/screens/astro_reminders_screen.dart';
import '../../providers/notifications_inbox_provider.dart';

/// Instagram-style Notification Center opened from the Home Bell button.
/// Shows real-time admin broadcasts, live Choghadiya/Muhurat alerts, and
/// upcoming festivals with unread dots, Mark-all-read, and a gear button to
/// open Smart Astro Reminders settings.
class NotificationsInboxScreen extends ConsumerStatefulWidget {
  const NotificationsInboxScreen({super.key});

  @override
  ConsumerState<NotificationsInboxScreen> createState() =>
      _NotificationsInboxScreenState();
}

class _NotificationsInboxScreenState
    extends ConsumerState<NotificationsInboxScreen> {
  @override
  void initState() {
    super.initState();
    Future.microtask(
      () => ref.read(notificationsInboxProvider.notifier).refresh(),
    );
  }

  ({IconData icon, Color bg, Color fg}) _style(AppNotificationKind kind) =>
      switch (kind) {
        AppNotificationKind.live => (
          icon: Icons.bolt_rounded,
          bg: AppColors.successSoft,
          fg: AppColors.successLight,
        ),
        AppNotificationKind.announcement => (
          icon: Icons.campaign_rounded,
          bg: AppColors.softLavender,
          fg: AppColors.actionPurple,
        ),
        AppNotificationKind.festival => (
          icon: Icons.celebration_rounded,
          bg: AppColors.warningSoft,
          fg: AppColors.warningLight,
        ),
        AppNotificationKind.muhurat => (
          icon: Icons.schedule_rounded,
          bg: AppColors.infoSoft,
          fg: AppColors.infoLight,
        ),
      };

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(notificationsInboxProvider);

    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              child: Row(
                children: [
                  IconButton(
                    tooltip: 'Back',
                    onPressed: () => Navigator.maybePop(context),
                    icon: const Icon(
                      Icons.arrow_back_ios_new_rounded,
                      size: 18,
                      color: AppColors.primaryLightMode,
                    ),
                    style: IconButton.styleFrom(
                      backgroundColor: AppColors.surfaceLight,
                      side: const BorderSide(color: AppColors.borderLight),
                      minimumSize: const Size(44, 44),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Notifications',
                          style: GoogleFonts.playfairDisplay(
                            fontSize: 22,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primaryLightMode,
                          ),
                        ),
                        Text(
                          state.unreadCount > 0
                              ? '${state.unreadCount} new alert${state.unreadCount == 1 ? '' : 's'}'
                              : 'All caught up',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondaryLight,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (state.unreadCount > 0)
                    TextButton(
                      onPressed: () => ref
                          .read(notificationsInboxProvider.notifier)
                          .markAllRead(),
                      child: const Text(
                        'Mark all read',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  IconButton(
                    tooltip: 'Notification settings',
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => const AstroRemindersScreen(),
                      ),
                    ),
                    icon: const Icon(
                      Icons.settings_outlined,
                      color: AppColors.primaryLightMode,
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: state.loading
                  ? const Center(child: CircularProgressIndicator())
                  : RefreshIndicator(
                      onRefresh: () => ref
                          .read(notificationsInboxProvider.notifier)
                          .refresh(),
                      child: state.items.isEmpty
                          ? ListView(
                              children: const [
                                SizedBox(height: 120),
                                Center(
                                  child: Text(
                                    'No new notifications right now.',
                                    style: TextStyle(
                                      color: AppColors.textSecondaryLight,
                                    ),
                                  ),
                                ),
                              ],
                            )
                          : ListView.separated(
                              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                              itemCount: state.items.length,
                              separatorBuilder: (_, _) =>
                                  const SizedBox(height: 10),
                              itemBuilder: (_, i) {
                                final item = state.items[i];
                                final st = _style(item.kind);
                                return AstroCard(
                                  color: item.isUnread
                                      ? AppColors.highlightSurface
                                      : AppColors.surfaceLight,
                                  padding: const EdgeInsets.all(14),
                                  onTap: () => ref
                                      .read(notificationsInboxProvider.notifier)
                                      .markAsRead(item.id),
                                  child: Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.all(10),
                                        decoration: BoxDecoration(
                                          color: st.bg,
                                          shape: BoxShape.circle,
                                        ),
                                        child: Icon(
                                          st.icon,
                                          size: 20,
                                          color: st.fg,
                                        ),
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Expanded(
                                                  child: Text(
                                                    item.title,
                                                    style: TextStyle(
                                                      fontSize: 13.5,
                                                      fontWeight: item.isUnread
                                                          ? FontWeight.w800
                                                          : FontWeight.w600,
                                                      color: AppColors
                                                          .textPrimaryLight,
                                                    ),
                                                  ),
                                                ),
                                                if (item.isUnread)
                                                  Container(
                                                    width: 8,
                                                    height: 8,
                                                    margin:
                                                        const EdgeInsets.only(
                                                          left: 6,
                                                        ),
                                                    decoration:
                                                        const BoxDecoration(
                                                          color: Color(
                                                            0xFFE53935,
                                                          ),
                                                          shape:
                                                              BoxShape.circle,
                                                        ),
                                                  ),
                                              ],
                                            ),
                                            const SizedBox(height: 3),
                                            Text(
                                              item.body,
                                              style: const TextStyle(
                                                fontSize: 12.5,
                                                height: 1.4,
                                                color: AppColors
                                                    .textSecondaryLight,
                                              ),
                                            ),
                                            const SizedBox(height: 5),
                                            Text(
                                              item.timeLabel,
                                              style: const TextStyle(
                                                fontSize: 11,
                                                fontWeight: FontWeight.w600,
                                                color: AppColors.textMutedLight,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
