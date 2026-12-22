import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/providers/gamification_provider.dart';
import '../../../../core/services/notification_service.dart';
import '../../../../core/services/review_service.dart';
import '../../../../core/services/telemetry_service.dart';
import '../../../../core/theme/app_colors.dart';

class MantraJapaCounterWidget extends ConsumerStatefulWidget {
  final String mantraTitle;
  final String mantraText;

  const MantraJapaCounterWidget({
    super.key,
    required this.mantraTitle,
    required this.mantraText,
  });

  @override
  ConsumerState<MantraJapaCounterWidget> createState() =>
      _MantraJapaCounterWidgetState();
}

class _MantraJapaCounterWidgetState
    extends ConsumerState<MantraJapaCounterWidget> {
  static const _countKey = 'japa_today_count_v1';
  static const _countDateKey = 'japa_today_date_v1';
  static const _streakKey = 'japa_streak_days_v1';
  static const _lastCompletedDateKey = 'japa_last_completed_date_v1';
  static const _totalMalasKey = 'japa_total_malas_v1';
  static const _eveningReminderKey = 'japa_evening_reminder_v1';
  static const _eveningReminderNotifId = 9055;

  int count = 0;
  int streakDays = 0;
  int totalMalas = 0;
  final int totalBeads = 108;
  bool _hapticGuidanceEnabled = true;
  bool _eveningReminderEnabled = false;

  String _dayStamp(DateTime d) =>
      '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  @override
  void initState() {
    super.initState();
    _loadProgress();
  }

  Future<void> _loadProgress() async {
    final prefs = await SharedPreferences.getInstance();
    final today = _dayStamp(DateTime.now());
    final savedDate = prefs.getString(_countDateKey) ?? '';
    final lastDone = prefs.getString(_lastCompletedDateKey) ?? '';
    final yesterday = _dayStamp(
      DateTime.now().subtract(const Duration(days: 1)),
    );
    final rawStreak = prefs.getInt(_streakKey) ?? 0;
    final activeStreak = (lastDone == today || lastDone == yesterday)
        ? rawStreak
        : 0;

    if (!mounted) return;
    setState(() {
      count = (savedDate == today) ? (prefs.getInt(_countKey) ?? 0) : 0;
      streakDays = activeStreak;
      totalMalas = prefs.getInt(_totalMalasKey) ?? 0;
      _eveningReminderEnabled = prefs.getBool(_eveningReminderKey) ?? false;
    });
  }

  Future<void> _persistCount() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(_countKey, count);
    await prefs.setString(_countDateKey, _dayStamp(DateTime.now()));
  }

  void _incrementCounter() {
    if (_hapticGuidanceEnabled) {
      HapticFeedback.lightImpact();
    }
    setState(() {
      if (count < totalBeads) {
        count++;
        if (count == totalBeads) {
          _onCompleteJapaCycle();
        }
      } else {
        count = 1; // start new loop
      }
    });
    _persistCount();
  }

  Future<void> _onCompleteJapaCycle() async {
    HapticFeedback.heavyImpact();
    ref.read(gamificationProvider.notifier).completeTask('japa108', 15);
    TelemetryService.instance.logEvent('japa_108_completed');

    final prefs = await SharedPreferences.getInstance();
    final today = _dayStamp(DateTime.now());
    final yesterday = _dayStamp(
      DateTime.now().subtract(const Duration(days: 1)),
    );
    final lastDone = prefs.getString(_lastCompletedDateKey) ?? '';
    int nextStreak = streakDays;
    if (lastDone != today) {
      nextStreak = (lastDone == yesterday) ? (streakDays + 1) : 1;
      await prefs.setString(_lastCompletedDateKey, today);
      await prefs.setInt(_streakKey, nextStreak);
    }
    final nextMalas = totalMalas + 1;
    await prefs.setInt(_totalMalasKey, nextMalas);

    if (mounted) {
      setState(() {
        streakDays = nextStreak;
        totalMalas = nextMalas;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Row(
            children: [
              const Text('📿', style: TextStyle(fontSize: 20)),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Sacred 108 Japa Complete! Streak: $nextStreak day${nextStreak == 1 ? '' : 's'} · +15 Karma XP',
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
              ),
            ],
          ),
          backgroundColor: AppColors.primary,
          behavior: SnackBarBehavior.floating,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          duration: const Duration(seconds: 4),
        ),
      );
    }
    if (nextStreak >= 3) {
      ReviewService.instance.recordPositiveMoment(source: 'japa_streak');
    }
  }

  Future<void> _toggleEveningReminder() async {
    final next = !_eveningReminderEnabled;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_eveningReminderKey, next);
    setState(() => _eveningReminderEnabled = next);
    if (next) {
      final now = DateTime.now();
      var scheduled = DateTime(now.year, now.month, now.day, 19, 30);
      if (scheduled.isBefore(now)) {
        scheduled = scheduled.add(const Duration(days: 1));
      }
      await NotificationService.instance.scheduleNotification(
        id: _eveningReminderNotifId,
        title: 'Evening Mantra Sankalp',
        body: 'Take 5 quiet minutes to complete your 108-bead Japa streak.',
        scheduledDate: scheduled,
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Evening Sankalp reminder set for 7:30 PM.'),
          ),
        );
      }
    } else {
      await NotificationService.instance.cancelNotification(
        _eveningReminderNotifId,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final isLight = Theme.of(context).brightness == Brightness.light;

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: isLight
            ? AppColors.surfaceLight
            : AppColors.surfaceHighlightDark.withValues(alpha: 0.4),
        borderRadius: BorderRadius.circular(32),
        border: Border.all(color: AppColors.getGlassBorder(context)),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.15),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.auto_awesome_rounded,
                  color: AppColors.primary,
                  size: 20,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      widget.mantraTitle,
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: AppColors.getTextPrimary(context),
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    Text(
                      'Interactive 108-Bead Haptic Mala',
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.getTextSecondary(context),
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
              Tooltip(
                message: _eveningReminderEnabled
                    ? '7:30 PM Sankalp Reminder ON'
                    : 'Set 7:30 PM Sankalp Reminder',
                child: IconButton(
                  onPressed: _toggleEveningReminder,
                  icon: Icon(
                    _eveningReminderEnabled
                        ? Icons.notifications_active_rounded
                        : Icons.notifications_none_rounded,
                    color: _eveningReminderEnabled
                        ? AppColors.primary
                        : AppColors.getTextSecondary(context),
                    size: 22,
                  ),
                ),
              ),
              Tooltip(
                message: _hapticGuidanceEnabled
                    ? 'Tactile Mala Rhythm Active'
                    : 'Haptic Vibration Muted',
                child: IconButton(
                  onPressed: () {
                    setState(() {
                      _hapticGuidanceEnabled = !_hapticGuidanceEnabled;
                    });
                    if (_hapticGuidanceEnabled) {
                      HapticFeedback.selectionClick();
                    }
                  },
                  icon: Icon(
                    _hapticGuidanceEnabled
                        ? Icons.vibration_rounded
                        : Icons.smartphone_rounded,
                    color: _hapticGuidanceEnabled
                        ? AppColors.primary
                        : AppColors.getTextSecondary(context),
                    size: 24,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          // Streak & total malas summary strip
          Row(
            children: [
              Expanded(
                child: _statChip(
                  context,
                  Icons.local_fire_department_rounded,
                  '$streakDays-day streak',
                  AppColors.warningLight,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _statChip(
                  context,
                  Icons.workspace_premium_rounded,
                  '$totalMalas mala${totalMalas == 1 ? '' : 's'} done',
                  AppColors.primaryLightMode,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: AppColors.getSurfaceSecondary(context),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Text(
              widget.mantraText,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 14,
                fontStyle: FontStyle.italic,
                color: AppColors.getPrimary(context),
                height: 1.4,
              ),
            ),
          ),
          const SizedBox(height: 24),

          // Interactive 108 Bead Ring
          GestureDetector(
            onTap: _incrementCounter,
            child: Stack(
              alignment: Alignment.center,
              children: [
                SizedBox(
                  width: 180,
                  height: 180,
                  child: CustomPaint(
                    painter: _BeadPainter(count: count, total: totalBeads),
                  ),
                ),
                Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '$count',
                      style: const TextStyle(
                        fontSize: 42,
                        fontWeight: FontWeight.bold,
                        color: AppColors.primary,
                      ),
                    ),
                    Text(
                      '/ $totalBeads Japa',
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.getTextSecondary(context),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'TAP BEAD',
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.2,
                        color: AppColors.getPrimary(context),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          TextButton.icon(
            onPressed: () {
              setState(() {
                count = 0;
              });
              _persistCount();
            },
            icon: Icon(
              Icons.refresh_rounded,
              size: 16,
              color: AppColors.getTextSecondary(context),
            ),
            label: Text(
              'Reset Count',
              style: TextStyle(
                color: AppColors.getTextSecondary(context),
                fontSize: 12,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _statChip(
    BuildContext context,
    IconData icon,
    String label,
    Color color,
  ) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, size: 15, color: color),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: AppColors.getTextPrimary(context),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _BeadPainter extends CustomPainter {
  final int count;
  final int total;

  _BeadPainter({required this.count, required this.total});

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2.3;

    final beadPaintInactive = Paint()
      ..color = AppColors.glassBorder
      ..style = PaintingStyle.fill;

    final beadPaintActive = Paint()
      ..color = AppColors.primary
      ..style = PaintingStyle.fill;

    final glowPaint = Paint()
      ..color = AppColors.goldGlow
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4.0);

    const int displayBeads = 36; // Render 36 visual nodes representing 108

    for (int i = 0; i < displayBeads; i++) {
      final angle = (i * 2 * pi / displayBeads) - (pi / 2);
      final x = center.dx + radius * cos(angle);
      final y = center.dy + radius * sin(angle);

      final isActive = (i / displayBeads) <= (count / total);

      if (isActive) {
        canvas.drawCircle(Offset(x, y), 5.5, glowPaint);
        canvas.drawCircle(Offset(x, y), 4.5, beadPaintActive);
      } else {
        canvas.drawCircle(Offset(x, y), 3.5, beadPaintInactive);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _BeadPainter oldDelegate) =>
      oldDelegate.count != count || oldDelegate.total != total;
}
