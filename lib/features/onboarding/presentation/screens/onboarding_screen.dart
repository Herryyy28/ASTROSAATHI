import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/engine/models/astrology_validation.dart';
import '../../../../core/providers/locale_provider.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/design_tokens.dart';
import '../../../../core/utils/zodiac_sign_utils.dart';
import '../../../../core/widgets/astro_components.dart';
import '../../../../demo/demo_locations.dart';
import '../../../auth/data/auth_repository.dart';
import '../../../support/presentation/widgets/feedback_modal.dart';

/// Top-rated 4-step personal & birth details onboarding flow (no fake defaults):
/// 1. Name & Preferred Language (with Indic line-height safety)
/// 2. Date & Time of Birth (with live weekday/age feedback & unknown-time option)
/// 3. Birth Place (popular city quick-chips + 51 searchable Indian cities, IST)
/// 4. Review & Create Kundli (one-tap Edit on every section)
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  static const int _totalSteps = 4;

  final _pageController = PageController();
  final _nameController = TextEditingController();
  final _citySearchController = TextEditingController();

  int _step = 0;
  DateTime? _dob;
  TimeOfDay? _time;
  bool _unknownTime = false;
  String? _selectedCity;
  AppLanguage _language = AppLanguage.english;
  bool _saving = false;
  String? _nameError;

  static const _supportedLanguages = [
    AppLanguage.english,
    AppLanguage.hindi,
    AppLanguage.gujarati,
  ];

  static const _popularCityPrefixes = [
    'Ahmedabad',
    'Surat',
    'Mumbai',
    'Delhi',
    'Bengaluru',
    'Pune',
    'Jaipur',
    'Kolkata',
  ];

  @override
  void initState() {
    super.initState();
    _nameController.addListener(() {
      if (_nameError != null && _nameController.text.trim().length >= 2) {
        _nameError = null;
      }
      if (mounted) setState(() {});
    });
    _citySearchController.addListener(() {
      if (mounted) setState(() {});
    });

    final existing = ref.read(profilesListProvider);
    if (existing.isNotEmpty) {
      final p = ref.read(activeProfileProvider);
      _nameController.text = p.name;
      if (demoBirthLocations.containsKey(p.birthPlace)) {
        _selectedCity = p.birthPlace;
      }
      final parsed = DateTime.tryParse(p.dob);
      if (parsed != null) _dob = parsed;
      _unknownTime = p.birthTimeUnknown;
    } else {
      final session = ref.read(userSessionProvider);
      if (session.name != null && session.name!.isNotEmpty) {
        _nameController.text = session.name!;
      }
    }
  }

  @override
  void dispose() {
    _pageController.dispose();
    _nameController.dispose();
    _citySearchController.dispose();
    super.dispose();
  }

  bool get _canContinue {
    switch (_step) {
      case 0:
        return _nameController.text.trim().length >= 2;
      case 1:
        return _dob != null && (_unknownTime || _time != null);
      case 2:
        return _selectedCity != null;
      case 3:
        return _dob != null &&
            (_unknownTime || _time != null) &&
            _selectedCity != null &&
            _nameController.text.trim().length >= 2;
      default:
        return false;
    }
  }

  String _languageBadge(AppLanguage lang) {
    switch (lang) {
      case AppLanguage.hindi:
        return 'अ';
      case AppLanguage.gujarati:
        return 'અ';
      default:
        return 'EN';
    }
  }

  @override
  Widget build(BuildContext context) {
    final progress = (_step + 1) / _totalSteps;

    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            // ── Top Navigation + Smooth Progress Header ────────────────
            Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 680),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 10, 20, 8),
                  child: Row(
                    children: [
                      SizedBox(
                        width: AppControlHeight.minTapTarget,
                        height: AppControlHeight.minTapTarget,
                        child: IconButton(
                          tooltip: 'Back',
                          padding: EdgeInsets.zero,
                          onPressed: _step == 0
                              ? () => context.canPop()
                                    ? context.pop()
                                    : context.go('/auth')
                              : _back,
                          icon: Container(
                            width: 40,
                            height: 40,
                            decoration: BoxDecoration(
                              color: AppColors.surfaceLight,
                              shape: BoxShape.circle,
                              border: Border.all(color: AppColors.borderLight),
                            ),
                            child: const Icon(
                              Icons.chevron_left_rounded,
                              color: AppColors.primaryLightMode,
                              size: 24,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Semantics(
                          label: 'Step ${_step + 1} of $_totalSteps',
                          child: ClipRRect(
                            borderRadius: AppRadius.borderPill,
                            child: TweenAnimationBuilder<double>(
                              tween: Tween(end: progress),
                              duration: AppMotion.standard,
                              curve: Curves.easeOutCubic,
                              builder: (_, value, _) => LinearProgressIndicator(
                                value: value,
                                minHeight: 6,
                                color: AppColors.actionPurple,
                                backgroundColor: AppColors.softLavender,
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 9,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.softLavender,
                          borderRadius: AppRadius.borderPill,
                        ),
                        child: Text(
                          '${_step + 1} / $_totalSteps',
                          style: AppTypography.tabular(
                            GoogleFonts.inter(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryLightMode,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),

            // ── Step Pages ────────────────────────────────────────────
            Expanded(
              child: PageView(
                controller: _pageController,
                physics: const NeverScrollableScrollPhysics(),
                onPageChanged: (value) => setState(() => _step = value),
                children: [
                  _stepLanguageAndName(),
                  _stepBirthDateTime(),
                  _stepBirthPlace(),
                  _stepReview(),
                ],
              ),
            ),

            // ── Sticky Bottom CTA ─────────────────────────────────────
            AstroBottomCtaBar(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 640),
                  child: AstroPrimaryButton(
                    label: _step == _totalSteps - 1
                        ? 'Create my Kundli'
                        : 'Continue',
                    icon: _step == _totalSteps - 1
                        ? Icons.auto_awesome_rounded
                        : Icons.arrow_forward_rounded,
                    loading: _saving,
                    onPressed: _canContinue ? _next : null,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _stepShell({
    required String eyebrow,
    required String title,
    required String subtitle,
    required Widget child,
  }) {
    return SingleChildScrollView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      physics: const BouncingScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 14, 20, 28),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 640),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                eyebrow,
                style: GoogleFonts.inter(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 1.0,
                  color: AppColors.secondary,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                title,
                style: GoogleFonts.playfairDisplay(
                  fontSize: 28,
                  height: 1.16,
                  letterSpacing: -0.3,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primaryLightMode,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                subtitle,
                style: GoogleFonts.inter(
                  fontSize: 14,
                  height: 1.46,
                  color: AppColors.textSecondaryLight,
                ),
              ),
              const SizedBox(height: 24),
              child,
            ],
          ),
        ),
      ),
    );
  }

  // ── Step 1: Name & Language ─────────────────────────────────────────
  Widget _stepLanguageAndName() {
    final nameLen = _nameController.text.trim().length;
    return _stepShell(
      eyebrow: 'STEP 1 OF 4 · PERSONAL DETAILS',
      title: 'Tell us about you',
      subtitle:
          'We use your name on your Kundli report and match the app to your preferred language.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _fieldLabel('FULL NAME'),
          const SizedBox(height: 8),
          AstroInput(
            controller: _nameController,
            hintText: 'e.g. Aarav Patel',
            helperText: 'Enter the name shown on your birth chart.',
            errorText: _nameError,
            prefixIcon: Icons.person_outline_rounded,
            textCapitalization: TextCapitalization.words,
            textInputAction: TextInputAction.done,
            autofillHints: const [AutofillHints.name],
            suffixIcon: nameLen == 0
                ? null
                : IconButton(
                    tooltip: 'Clear name',
                    icon: const Icon(Icons.close_rounded, size: 18),
                    onPressed: () => _nameController.clear(),
                  ),
          ),
          const SizedBox(height: 26),
          _fieldLabel('PREFERRED LANGUAGE'),
          const SizedBox(height: 10),
          ..._supportedLanguages.map((lang) {
            final selected = _language == lang;
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: InkWell(
                borderRadius: BorderRadius.circular(20),
                onTap: () {
                  HapticFeedback.selectionClick();
                  setState(() => _language = lang);
                },
                child: AnimatedContainer(
                  duration: AppMotion.standard,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 14,
                  ),
                  decoration: BoxDecoration(
                    color: selected
                        ? AppColors.highlightSurface
                        : AppColors.surfaceLight,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(
                      color: selected
                          ? AppColors.primaryLightMode
                          : AppColors.borderLight,
                      width: selected ? 1.5 : 1.0,
                    ),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: selected
                              ? AppColors.primaryLightMode
                              : AppColors.secondaryBackground,
                          shape: BoxShape.circle,
                        ),
                        child: Text(
                          _languageBadge(lang),
                          style: GoogleFonts.inter(
                            fontSize: lang == AppLanguage.english ? 13 : 17,
                            fontWeight: FontWeight.w700,
                            color: selected
                                ? Colors.white
                                : AppColors.primaryLightMode,
                          ),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              lang.nativeName,
                              style: AppTypography.forLocale(
                                GoogleFonts.inter(
                                  fontSize: 15.5,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.textPrimaryLight,
                                ),
                                lang.code,
                              ),
                            ),
                            Text(
                              lang.englishName,
                              style: GoogleFonts.inter(
                                fontSize: 12.5,
                                color: AppColors.textSecondaryLight,
                              ),
                            ),
                          ],
                        ),
                      ),
                      AnimatedSwitcher(
                        duration: AppMotion.fast,
                        child: selected
                            ? const Icon(
                                Icons.check_circle_rounded,
                                key: ValueKey('on'),
                                color: AppColors.primaryLightMode,
                                size: 22,
                              )
                            : const Icon(
                                Icons.circle_outlined,
                                key: ValueKey('off'),
                                color: AppColors.highlightSurface,
                                size: 22,
                              ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }),
        ],
      ),
    );
  }

  // ── Step 2: Date & Time of Birth ────────────────────────────────────
  Widget _stepBirthDateTime() {
    final dobLabel = _dob == null
        ? 'Tap to pick your date of birth'
        : '${_dob!.day} ${_monthLong(_dob!.month)} ${_dob!.year}';
    final dobHint = _dob == null ? null : _ageAndWeekday(_dob!);
    final timeLabel = _unknownTime
        ? '12:00 PM fallback (approximate)'
        : _time == null
        ? 'Tap to pick your birth time'
        : _formatTime(_time!);

    return _stepShell(
      eyebrow: 'STEP 2 OF 4 · BIRTH DETAILS',
      title: 'When were you born?',
      subtitle:
          'Exact date and time unlock your accurate Lagna (Ascendant), houses, and Vimshottari dasha.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _pickerCard(
            icon: Icons.calendar_today_rounded,
            label: 'DATE OF BIRTH',
            value: dobLabel,
            helper: dobHint,
            isSelected: _dob != null,
            onTap: _pickDate,
          ),
          const SizedBox(height: 12),
          AnimatedOpacity(
            duration: AppMotion.fast,
            opacity: _unknownTime ? 0.58 : 1.0,
            child: _pickerCard(
              icon: Icons.schedule_rounded,
              label: 'TIME OF BIRTH',
              value: timeLabel,
              helper: _unknownTime
                  ? 'Uncheck below to enter exact time'
                  : (_time != null ? 'Local IST birth time' : null),
              isSelected: _unknownTime || _time != null,
              onTap: _unknownTime ? null : _pickTime,
            ),
          ),
          const SizedBox(height: 12),
          AstroCard(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            onTap: () {
              HapticFeedback.selectionClick();
              setState(() => _unknownTime = !_unknownTime);
            },
            child: Row(
              children: [
                Checkbox(
                  value: _unknownTime,
                  activeColor: AppColors.primaryLightMode,
                  onChanged: (v) {
                    HapticFeedback.selectionClick();
                    setState(() => _unknownTime = v ?? false);
                  },
                ),
                const SizedBox(width: 2),
                Expanded(
                  child: Text(
                    'I don’t know my exact birth time',
                    style: GoogleFonts.inter(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: AppColors.textPrimaryLight,
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (_unknownTime) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(13),
              decoration: BoxDecoration(
                color: AppColors.warningSoft,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                  color: AppColors.warningLight.withValues(alpha: 0.25),
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.info_outline_rounded,
                    size: 18,
                    color: AppColors.warningLight,
                  ),
                  const SizedBox(width: 9),
                  Expanded(
                    child: Text(
                      'Moon sign and planetary positions stay accurate; Lagna (Ascendant) and house cusps will be approximate.',
                      style: GoogleFonts.inter(
                        fontSize: 12.5,
                        height: 1.42,
                        color: AppColors.textPrimaryLight,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  // ── Step 3: Birth Place (51 Offline Cities + Popular Chips) ─────────
  Widget _stepBirthPlace() {
    final query = _citySearchController.text.trim().toLowerCase();
    final filteredCities = demoBirthLocations.keys.where((city) {
      if (query.isEmpty) return true;
      return city.toLowerCase().contains(query);
    }).toList();

    final popularCities = _popularCityPrefixes
        .map(
          (prefix) => demoBirthLocations.keys.firstWhere(
            (k) => k.toLowerCase().startsWith(prefix.toLowerCase()),
            orElse: () => '',
          ),
        )
        .where((c) => c.isNotEmpty)
        .toList();

    return _stepShell(
      eyebrow: 'STEP 3 OF 4 · BIRTH LOCATION',
      title: 'Where were you born?',
      subtitle:
          'Select your birth city so coordinates align precisely to your local horizon (IST · UTC+5:30).',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AstroInput(
            controller: _citySearchController,
            hintText: 'Search city or state…',
            prefixIcon: Icons.search_rounded,
            suffixIcon: query.isEmpty
                ? null
                : IconButton(
                    tooltip: 'Clear search',
                    icon: const Icon(Icons.close_rounded, size: 18),
                    onPressed: () => _citySearchController.clear(),
                  ),
          ),
          if (query.isEmpty) ...[
            const SizedBox(height: 14),
            _fieldLabel('POPULAR CITIES'),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: popularCities.map((city) {
                final shortName = city.split(',').first;
                final selected = _selectedCity == city;
                return ChoiceChip(
                  label: Text(shortName),
                  selected: selected,
                  onSelected: (_) {
                    HapticFeedback.selectionClick();
                    setState(() => _selectedCity = city);
                  },
                  selectedColor: AppColors.primaryLightMode,
                  backgroundColor: AppColors.surfaceLight,
                  side: BorderSide(
                    color: selected
                        ? AppColors.primaryLightMode
                        : AppColors.borderLight,
                  ),
                  labelStyle: GoogleFonts.inter(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: selected ? Colors.white : AppColors.textPrimaryLight,
                  ),
                  showCheckmark: false,
                );
              }).toList(),
            ),
          ],
          const SizedBox(height: 16),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _fieldLabel(query.isEmpty ? 'ALL CITIES' : 'MATCHING CITIES'),
              Text(
                '${filteredCities.length} found',
                style: AppTypography.tabular(
                  GoogleFonts.inter(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textSecondaryLight,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (filteredCities.isEmpty)
            Column(
              children: [
                const AstroEmptyState(
                  icon: Icons.location_off_outlined,
                  title: 'City not found',
                  subtitle:
                      'Try a nearby city in India or abroad (e.g., Dubai, London, New York).',
                ),
                const SizedBox(height: 12),
                AstroSecondaryButton(
                  label: 'Request this city',
                  icon: Icons.add_location_alt_outlined,
                  onPressed: () => FeedbackModal.show(
                    context,
                    initialCategory: 'CITY_REQUEST',
                  ),
                ),
              ],
            )
          else
            ...filteredCities.map(
              (city) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: AstroSelectCard(
                  title: city.split(',').first,
                  subtitle: city.contains(',')
                      ? city.substring(city.indexOf(',') + 1).trim()
                      : null,
                  icon: Icons.location_on_outlined,
                  selected: _selectedCity == city,
                  onTap: () => setState(() => _selectedCity = city),
                ),
              ),
            ),
        ],
      ),
    );
  }

  // ── Step 4: Review & Confirm (with One-Tap Edit) ────────────────────
  Widget _stepReview() {
    final name = ZodiacSignUtils.capitalizeName(_nameController.text.trim());
    final dobText = _dob == null
        ? 'Not selected'
        : '${_dob!.day} ${_monthLong(_dob!.month)} ${_dob!.year}';
    final timeText = _unknownTime
        ? 'Unknown (12:00 PM fallback)'
        : _time == null
        ? 'Not selected'
        : _formatTime(_time!);
    final cityText = _selectedCity ?? 'Not selected';

    return _stepShell(
      eyebrow: 'STEP 4 OF 4 · REVIEW & CONFIRM',
      title: 'Ready to cast your chart',
      subtitle:
          'Double-check your details below. You can tap Edit on any row before creating your Kundli.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AstroCard(
            color: AppColors.highlightSurface.withValues(alpha: 0.48),
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
            child: Column(
              children: [
                _reviewRow(
                  icon: Icons.person_outline_rounded,
                  label: 'Name',
                  value: name,
                  onEdit: () => _jumpToStep(0),
                ),
                const Divider(height: 1, color: AppColors.dividerLight),
                _reviewRow(
                  icon: Icons.language_rounded,
                  label: 'Language',
                  value: '${_language.nativeName} · ${_language.englishName}',
                  onEdit: () => _jumpToStep(0),
                ),
                const Divider(height: 1, color: AppColors.dividerLight),
                _reviewRow(
                  icon: Icons.calendar_today_rounded,
                  label: 'Birth Date',
                  value: dobText,
                  onEdit: () => _jumpToStep(1),
                ),
                const Divider(height: 1, color: AppColors.dividerLight),
                _reviewRow(
                  icon: Icons.schedule_rounded,
                  label: 'Birth Time',
                  value: timeText,
                  onEdit: () => _jumpToStep(1),
                ),
                const Divider(height: 1, color: AppColors.dividerLight),
                _reviewRow(
                  icon: Icons.location_on_outlined,
                  label: 'Birth Place',
                  value: cityText,
                  onEdit: () => _jumpToStep(2),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.successSoft,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Row(
              children: [
                const Icon(
                  Icons.verified_user_outlined,
                  size: 18,
                  color: AppColors.successLight,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Calculated with Lahiri Ayanamsa & Swiss-Ephemeris precision on your phone.',
                    style: GoogleFonts.inter(
                      fontSize: 12.5,
                      height: 1.38,
                      fontWeight: FontWeight.w500,
                      color: AppColors.textPrimaryLight,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _fieldLabel(String text) => Text(
    text,
    style: GoogleFonts.inter(
      fontSize: 11,
      fontWeight: FontWeight.w700,
      letterSpacing: 1.0,
      color: AppColors.secondary,
    ),
  );

  Widget _pickerCard({
    required IconData icon,
    required String label,
    required String value,
    required bool isSelected,
    required VoidCallback? onTap,
    String? helper,
  }) {
    return AstroCard(
      onTap: onTap,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: isSelected
                  ? AppColors.highlightSurface
                  : AppColors.secondaryBackground,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 21, color: AppColors.primaryLightMode),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: GoogleFonts.inter(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.7,
                    color: AppColors.textSecondaryLight,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  value,
                  style: AppTypography.tabular(
                    GoogleFonts.inter(
                      fontSize: 15.5,
                      fontWeight: FontWeight.w600,
                      color: isSelected
                          ? AppColors.textPrimaryLight
                          : AppColors.textMutedLight,
                    ),
                  ),
                ),
                if (helper != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    helper,
                    style: GoogleFonts.inter(
                      fontSize: 12,
                      color: AppColors.secondary,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const Icon(
            Icons.chevron_right_rounded,
            color: AppColors.textSecondaryLight,
          ),
        ],
      ),
    );
  }

  Widget _reviewRow({
    required IconData icon,
    required String label,
    required String value,
    required VoidCallback onEdit,
  }) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: const BoxDecoration(
              color: AppColors.surfaceLight,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 17, color: AppColors.primaryLightMode),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: GoogleFonts.inter(
                    fontSize: 11.5,
                    color: AppColors.textSecondaryOnTint,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  value,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTypography.tabular(
                    GoogleFonts.inter(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textPrimaryLight,
                    ),
                  ),
                ),
              ],
            ),
          ),
          TextButton(
            onPressed: onEdit,
            style: TextButton.styleFrom(
              minimumSize: const Size(0, 44),
              padding: const EdgeInsets.symmetric(horizontal: 8),
              foregroundColor: AppColors.primaryLightMode,
            ),
            child: const Text('Edit'),
          ),
        ],
      ),
    );
  }

  void _jumpToStep(int target) {
    HapticFeedback.selectionClick();
    _pageController.animateToPage(
      target,
      duration: AppMotion.standard,
      curve: Curves.easeOutCubic,
    );
  }

  void _back() {
    if (_step > 0) {
      _pageController.previousPage(
        duration: AppMotion.standard,
        curve: Curves.easeOutCubic,
      );
    }
  }

  Future<void> _next() async {
    FocusScope.of(context).unfocus();
    if (_step == 0 && _nameController.text.trim().length < 2) {
      setState(() => _nameError = 'Please enter at least 2 characters');
      return;
    }
    if (_step < _totalSteps - 1) {
      await _pageController.nextPage(
        duration: AppMotion.standard,
        curve: Curves.easeOutCubic,
      );
    } else {
      await _save();
    }
  }

  Future<void> _pickDate() async {
    final value = await showDatePicker(
      context: context,
      initialDate: _dob ?? DateTime(1998, 1, 1),
      firstDate: DateTime(1900),
      lastDate: DateTime.now(),
      builder: (_, child) => Theme(
        data: Theme.of(context).copyWith(
          colorScheme: const ColorScheme.light(
            primary: AppColors.primaryLightMode,
            surface: AppColors.surfaceLight,
          ),
        ),
        child: child!,
      ),
    );
    if (value != null) {
      HapticFeedback.selectionClick();
      setState(() => _dob = value);
    }
  }

  Future<void> _pickTime() async {
    final value = await showTimePicker(
      context: context,
      initialTime: _time ?? const TimeOfDay(hour: 9, minute: 0),
      builder: (_, child) => Theme(
        data: Theme.of(context).copyWith(
          colorScheme: const ColorScheme.light(
            primary: AppColors.primaryLightMode,
            surface: AppColors.surfaceLight,
          ),
        ),
        child: child!,
      ),
    );
    if (value != null) {
      HapticFeedback.selectionClick();
      setState(() => _time = value);
    }
  }

  Future<void> _save() async {
    if (!_canContinue) return;
    setState(() => _saving = true);

    final name = ZodiacSignUtils.capitalizeName(_nameController.text.trim());
    final dobDate = _dob!;
    final dob =
        '${dobDate.year}-${dobDate.month.toString().padLeft(2, '0')}-${dobDate.day.toString().padLeft(2, '0')}';
    final t = _unknownTime ? const TimeOfDay(hour: 12, minute: 0) : _time!;
    final time = _formatTime(t);

    try {
      AstrologyValidator.validateDate(dob);
      AstrologyValidator.validateTime(time);
    } on AstrologyValidationException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(e.message)));
      }
      setState(() => _saving = false);
      return;
    }

    final city = _selectedCity!;
    final coords = demoBirthLocations[city]!;
    final tzOffset = timeZoneForCity(city);
    const defaultFocus = ['Career', 'Love & Relationships', 'Spiritual Growth'];
    final weights = <String, double>{
      for (final area in defaultFocus) area: 1.0,
    };

    await ref
        .read(profilesListProvider.notifier)
        .upsertPrimaryProfile(
          name: name,
          dob: dob,
          birthTime: time,
          birthPlace: city,
          latitude: coords.latitude,
          longitude: coords.longitude,
          timezone: tzOffset,
          focusAreas: defaultFocus,
          gender: 'Prefer not to say',
          birthTimeUnknown: _unknownTime,
        );
    await ref.read(localeProvider.notifier).setLanguage(_language);

    try {
      await ref
          .read(authRepositoryProvider)
          .saveProfileData(
            name: name,
            dob: dob,
            time: time,
            place: city,
            latitude: coords.latitude,
            longitude: coords.longitude,
            timeZone: tzOffset,
            focusWeights: weights,
            gender: 'Prefer not to say',
            astrologyPreference: 'Vedic',
            language: _language.code,
          )
          .timeout(const Duration(seconds: 3));
    } catch (_) {}

    ref.invalidate(onboardingCompleteProvider);
    ref.invalidate(profilesListProvider);
    if (mounted) context.go('/');
  }

  String _ageAndWeekday(DateTime d) {
    final now = DateTime.now();
    var age = now.year - d.year;
    if (now.month < d.month || (now.month == d.month && now.day < d.day)) {
      age--;
    }
    const weekdays = [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ];
    final dayName = weekdays[d.weekday - 1];
    return '$age yrs · Born $dayName';
  }

  String _formatTime(TimeOfDay t) {
    final hour = t.hourOfPeriod == 0 ? 12 : t.hourOfPeriod;
    return '${hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')} ${t.period == DayPeriod.am ? 'AM' : 'PM'}';
  }

  String _monthLong(int m) => const [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ][m - 1];
}
