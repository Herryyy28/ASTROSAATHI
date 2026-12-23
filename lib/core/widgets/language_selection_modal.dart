import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import '../theme/app_colors.dart';
import '../theme/design_tokens.dart';
import '../providers/locale_provider.dart';
import '../providers/astrology_provider.dart';
import '../providers/profile_provider.dart';
import '../../features/ai/presentation/providers/astro_baba_provider.dart';
import '../../features/auth/data/auth_repository.dart';
import '../../l10n/app_localizations.dart';

class LanguageSelectionModal extends ConsumerWidget {
  const LanguageSelectionModal({super.key});

  static void show(BuildContext context) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const LanguageSelectionModal(),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentLang = ref.watch(localeProvider);
    final l10n = AppLocalizations.of(context, ref);

    // Show only languages with real translation files until others are complete.
    const languages = [
      AppLanguage.english,
      AppLanguage.hindi,
      AppLanguage.gujarati,
    ];

    return BackdropFilter(
      filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
      child: Container(
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
          color: AppColors.surfaceLight.withValues(alpha: 0.96),
          borderRadius: const BorderRadius.vertical(
            top: Radius.circular(AppRadius.modal),
          ),
          border: const Border(
            top: BorderSide(color: AppColors.borderLight, width: 1),
          ),
        ),
        child: SingleChildScrollView(
          physics: const BouncingScrollPhysics(),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Handle bar
              Center(
                child: Container(
                  width: 44,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.borderLight,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 20),

              // Header title
              Row(
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    decoration: const BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: AppColors.purpleGradient,
                    ),
                    child: const Icon(
                      Icons.language_rounded,
                      color: Colors.white,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          l10n.chooseLanguage,
                          style: GoogleFonts.inter(
                            fontSize: 19,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimaryLight,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                        Text(
                          l10n.chooseLanguageSub,
                          style: GoogleFonts.inter(
                            fontSize: 12.5,
                            color: AppColors.textSecondaryLight,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 22),

              // Language Cards
              ...languages.map((lang) {
                final isSelected = currentLang == lang;

                return Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Material(
                    color: isSelected
                        ? AppColors.highlightSurface
                        : AppColors.surfaceLight,
                    borderRadius: BorderRadius.circular(AppRadius.card),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(AppRadius.card),
                      onTap: () {
                        HapticFeedback.selectionClick();
                        ref.read(localeProvider.notifier).setLanguage(lang);
                        ref.invalidate(dailyGamePlanProvider);
                        ref.invalidate(panchangProvider);
                        ref.invalidate(birthChartProvider);
                        ref.invalidate(astroBabaProvider);
                        if (ref.read(hasBirthProfileProvider)) {
                          final profile = ref.read(activeProfileProvider);
                          final authRepo = ref.read(authRepositoryProvider);
                          if (profile.isPrimary) {
                            authRepo.saveProfileData(
                              name: profile.name,
                              dob: profile.dob,
                              time: profile.birthTime,
                              place: profile.birthPlace,
                              latitude: profile.latitude,
                              longitude: profile.longitude,
                              timeZone: profile.timezone,
                              focusWeights: {
                                for (final f in profile.focusAreas) f: 1.0,
                              },
                              gender: profile.gender,
                              language: lang.code,
                            );
                          }
                        }
                        Navigator.pop(context);
                      },
                      child: AnimatedContainer(
                        duration: AppMotion.standard,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 20,
                          vertical: 16,
                        ),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(AppRadius.card),
                          border: Border.all(
                            color: isSelected
                                ? AppColors.primaryLightMode
                                : AppColors.borderLight,
                            width: isSelected ? 1.5 : 1.0,
                          ),
                        ),
                        child: Row(
                          children: [
                            Text(
                              lang.flagEmoji,
                              style: const TextStyle(fontSize: 22),
                            ),
                            const SizedBox(width: 16),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    lang.nativeName,
                                    style: GoogleFonts.inter(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w700,
                                      color: isSelected
                                          ? AppColors.primaryLightMode
                                          : AppColors.textPrimaryLight,
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  Text(
                                    lang.englishName,
                                    style: GoogleFonts.inter(
                                      fontSize: 12.5,
                                      color: AppColors.textSecondaryLight,
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 12),
                            if (isSelected)
                              Container(
                                padding: const EdgeInsets.all(4),
                                decoration: const BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: AppColors.primaryLightMode,
                                ),
                                child: const Icon(
                                  Icons.check,
                                  color: Colors.white,
                                  size: 16,
                                ),
                              )
                            else
                              const Icon(
                                Icons.circle_outlined,
                                color: AppColors.borderLight,
                                size: 22,
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                );
              }),

              const SizedBox(height: 8),
            ],
          ),
        ),
      ),
    );
  }
}
