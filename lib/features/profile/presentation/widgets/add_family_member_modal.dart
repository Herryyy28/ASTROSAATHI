import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_decorations.dart';
import '../../../../core/widgets/gradient_button.dart';
import '../../../../core/providers/profile_provider.dart';
import '../../../../core/engine/models/astrology_validation.dart';
import '../../../../core/providers/subscription_provider.dart';
import '../../../../core/utils/zodiac_sign_utils.dart';
import '../../../../core/widgets/cosmic_notification.dart';
import '../../../../core/network/astro_api_client.dart';
import '../../../../demo/demo_locations.dart';
import '../../../auth/data/auth_repository.dart';

class AddFamilyMemberModal extends ConsumerStatefulWidget {
  const AddFamilyMemberModal({super.key});

  static void show(BuildContext context) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => const AddFamilyMemberModal(),
    );
  }

  @override
  ConsumerState<AddFamilyMemberModal> createState() =>
      _AddFamilyMemberModalState();
}

class _AddFamilyMemberModalState extends ConsumerState<AddFamilyMemberModal> {
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _dobController = TextEditingController();
  final TextEditingController _timeController = TextEditingController(
    text: '07:30',
  );
  final TextEditingController _placeController = TextEditingController();

  String _selectedAmPm = 'AM';
  String _selectedCity = 'New Delhi, India';
  String _selectedRelationship = 'Child';

  final List<String> _popularCities = [
    'New Delhi, India',
    'Mumbai, India',
    'Bengaluru, India',
    'Kolkata, India',
    'Chennai, India',
    'Ahmedabad, India',
    'Hyderabad, India',
    'Pune, India',
    'Jaipur, India',
    'Surat, India',
    'Lucknow, India',
    'London, UK',
    'New York, USA',
    'Dubai, UAE',
    'Singapore',
    'Custom Location',
  ];

  final List<String> _relationships = [
    'Partner',
    'Spouse',
    'Father',
    'Mother',
    'Brother',
    'Sister',
    'Child',
    'Friend',
    'Other',
  ];

  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    _placeController.text = _selectedCity;
  }

  @override
  void dispose() {
    _nameController.dispose();
    _dobController.dispose();
    _timeController.dispose();
    _placeController.dispose();
    super.dispose();
  }

  void _showError(String message) {
    if (!mounted) return;
    CosmicNotification.showError(
      context,
      title: 'Validation Notice',
      message: message,
    );
  }

  Future<void> _saveProfile() async {
    final name = _nameController.text.trim();
    final dob = _dobController.text.trim();
    final fullTime = '${_timeController.text.trim()} $_selectedAmPm';
    final place = _placeController.text.trim();

    if (name.isEmpty) {
      _showError('Please enter a name');
      return;
    }
    if (dob.isEmpty) {
      _showError('Please select date of birth');
      return;
    }
    if (_timeController.text.trim().isEmpty) {
      _showError('Please enter time of birth');
      return;
    }
    if (place.isEmpty) {
      _showError('Please enter place of birth');
      return;
    }

    try {
      AstrologyValidator.validateDate(dob);
      AstrologyValidator.validateTime(fullTime);
    } on AstrologyValidationException catch (e) {
      _showError(e.message);
      return;
    }

    setState(() => _isSaving = true);

    try {
      final isPremium = ref.read(subscriptionProvider).isPremium;
      final matchedKey = demoBirthLocations.keys.firstWhere(
        (k) => k.toLowerCase().startsWith(place.split(',').first.toLowerCase()),
        orElse: () => '',
      );
      final coords = matchedKey.isNotEmpty
          ? demoBirthLocations[matchedKey]
          : null;
      final tzOffset = matchedKey.isNotEmpty
          ? timeZoneForCity(matchedKey)
          : '5.5';

      final profile = BirthProfileData(
        id: DateTime.now().millisecondsSinceEpoch.toString(),
        name: name,
        relationship: _selectedRelationship,
        dob: dob,
        birthTime: fullTime,
        birthPlace: place,
        latitude: coords?.latitude ?? 28.6139,
        longitude: coords?.longitude ?? 77.2090,
        timezone: tzOffset,
        isPrimary: false,
      );

      final success = await ref
          .read(profilesListProvider.notifier)
          .addProfile(profile, isPremium: isPremium);

      if (!success) {
        _showError('Profile limit reached. Please upgrade to VIP.');
      } else {
        // Sync to Postgres birth_profiles and replace local temp ID with server UUID
        try {
          final token = await ref.read(authRepositoryProvider).getAuthToken();
          if (token != null && token.isNotEmpty) {
            final res = await AstroApiClient().createBirthProfile(
              authToken: token,
              profileData: {
                'name': name,
                'relationship': _selectedRelationship,
                'dob': dob,
                'birthTime': fullTime,
                'birthPlace': place,
                'latitude': profile.latitude,
                'longitude': profile.longitude,
                'timezone': tzOffset,
                'isPrimary': false,
              },
            );
            final serverId = res.dataOrNull?['data']?['id']?.toString();
            if (serverId != null && serverId.isNotEmpty) {
              await ref
                  .read(profilesListProvider.notifier)
                  .replaceProfileId(profile.id, serverId);
            }
          }
        } catch (_) {}
        if (mounted) Navigator.pop(context);
      }
    } catch (e) {
      _showError('Failed to save profile. Please try again.');
    } finally {
      if (mounted) {
        setState(() => _isSaving = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return ConstrainedBox(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * 0.85,
      ),
      child: Container(
        margin: const EdgeInsets.only(top: 20),
        decoration: BoxDecoration(
          color: AppColors.getBackground(context),
          borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
          border: Border(
            top: BorderSide(color: AppColors.getGlassBorder(context)),
          ),
        ),
        child: SafeArea(
          child: Padding(
            padding: EdgeInsets.fromLTRB(20, 16, 20, 24 + bottomInset),
            child: SingleChildScrollView(
              physics: const BouncingScrollPhysics(),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Drag handle
                  Center(
                    child: Container(
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(
                        color: AppColors.getSurfaceSecondary(context),
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  Text(
                    'Add Family Member',
                    style: GoogleFonts.inter(
                      fontSize: 24,
                      fontWeight: FontWeight.w700,
                      color: AppColors.getTextPrimary(context),
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Add birth details for instant kundlis',
                    style: GoogleFonts.inter(
                      fontSize: 14,
                      color: AppColors.getTextSecondary(context),
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 20),

                  // Name
                  TextField(
                    controller: _nameController,
                    onChanged: (_) => setState(() {}),
                    textCapitalization: TextCapitalization.words,
                    style: TextStyle(
                      color: AppColors.getTextPrimary(context),
                      fontSize: 16,
                    ),
                    decoration: AppDecorations.premiumInput(
                      hintText: 'Full Name',
                      prefixIcon: Icons.person_outline_rounded,
                      context: context,
                    ),
                  ),
                  if (_nameController.text.trim().isNotEmpty) ...[
                    Builder(
                      builder: (context) {
                        final rashi = ZodiacSignUtils.getZodiacFromName(
                          _nameController.text.trim(),
                        );
                        if (rashi == null) return const SizedBox.shrink();
                        return Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 6,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.getSurfaceSecondary(context),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: AppColors.getGlassBorder(context),
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  rashi.symbol,
                                  style: const TextStyle(fontSize: 16),
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  'Naam Rashi: ${rashi.englishName} (${rashi.hindiName} / ${rashi.gujaratiName})',
                                  style: GoogleFonts.inter(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                    color: AppColors.getTextPrimary(context),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ],
                  const SizedBox(height: 16),

                  // Relationship
                  Container(
                    height: 52,
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    decoration: BoxDecoration(
                      color: AppColors.getSurfaceSecondary(context),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: AppColors.getGlassBorder(context),
                      ),
                    ),
                    child: DropdownButtonHideUnderline(
                      child: DropdownButton<String>(
                        value: _selectedRelationship,
                        isExpanded: true,
                        dropdownColor: AppColors.getSurface(context),
                        style: TextStyle(
                          color: AppColors.getTextPrimary(context),
                          fontSize: 16,
                        ),
                        items: _relationships.map((rel) {
                          return DropdownMenuItem(value: rel, child: Text(rel));
                        }).toList(),
                        onChanged: (val) {
                          if (val != null) {
                            setState(() => _selectedRelationship = val);
                          }
                        },
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Date of Birth Field
                  TextField(
                    controller: _dobController,
                    readOnly: true,
                    onTap: () async {
                      final isLight =
                          Theme.of(context).brightness == Brightness.light;
                      final date = await showDatePicker(
                        context: context,
                        initialDate: DateTime(2000, 1, 1),
                        firstDate: DateTime(1900),
                        lastDate: DateTime.now(),
                        builder: (context, child) {
                          return Theme(
                            data: Theme.of(context).copyWith(
                              colorScheme: isLight
                                  ? const ColorScheme.light(
                                      primary: AppColors.primaryLightMode,
                                      onPrimary: Colors.white,
                                      surface: AppColors.surfaceLight,
                                      onSurface: AppColors.textPrimaryLight,
                                    )
                                  : const ColorScheme.dark(
                                      primary: AppColors.primary,
                                      onPrimary: Colors.black,
                                      surface: AppColors.surfaceDark,
                                      onSurface: Colors.white,
                                    ),
                            ),
                            child: child!,
                          );
                        },
                      );
                      if (date != null) {
                        setState(() {
                          _dobController.text =
                              '${date.year}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
                        });
                      }
                    },
                    style: TextStyle(
                      color: AppColors.getTextPrimary(context),
                      fontSize: 16,
                    ),
                    decoration: AppDecorations.premiumInput(
                      hintText: 'Date of Birth (YYYY-MM-DD)',
                      prefixIcon: Icons.calendar_today_rounded,
                      context: context,
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Time of Birth with AM/PM Dropdown
                  Row(
                    children: [
                      Expanded(
                        flex: 3,
                        child: TextField(
                          controller: _timeController,
                          readOnly: true,
                          onTap: () async {
                            final isLight =
                                Theme.of(context).brightness ==
                                Brightness.light;
                            final time = await showTimePicker(
                              context: context,
                              initialTime: const TimeOfDay(hour: 7, minute: 30),
                              builder: (context, child) {
                                return Theme(
                                  data: Theme.of(context).copyWith(
                                    colorScheme: isLight
                                        ? const ColorScheme.light(
                                            primary: AppColors.primaryLightMode,
                                            onPrimary: Colors.white,
                                            surface: AppColors.surfaceLight,
                                            onSurface:
                                                AppColors.textPrimaryLight,
                                          )
                                        : const ColorScheme.dark(
                                            primary: AppColors.primary,
                                            onPrimary: Colors.black,
                                            surface: AppColors.surfaceDark,
                                            onSurface: Colors.white,
                                          ),
                                  ),
                                  child: child!,
                                );
                              },
                            );
                            if (time != null) {
                              final hour = time.hourOfPeriod == 0
                                  ? 12
                                  : time.hourOfPeriod;
                              final minute = time.minute.toString().padLeft(
                                2,
                                '0',
                              );
                              final period = time.period == DayPeriod.am
                                  ? 'AM'
                                  : 'PM';
                              setState(() {
                                _timeController.text =
                                    '${hour.toString().padLeft(2, '0')}:$minute';
                                _selectedAmPm = period;
                              });
                            }
                          },
                          style: TextStyle(
                            color: AppColors.getTextPrimary(context),
                            fontSize: 16,
                          ),
                          decoration: AppDecorations.premiumInput(
                            hintText: 'Time (HH:MM)',
                            prefixIcon: Icons.access_time_rounded,
                            context: context,
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        flex: 2,
                        child: Container(
                          height: 52,
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          decoration: BoxDecoration(
                            color: AppColors.getSurfaceSecondary(context),
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                              color: AppColors.getGlassBorder(context),
                            ),
                          ),
                          child: DropdownButtonHideUnderline(
                            child: DropdownButton<String>(
                              value: _selectedAmPm,
                              dropdownColor: AppColors.getSurface(context),
                              alignment: Alignment.center,
                              style: GoogleFonts.inter(
                                color: AppColors.primary,
                                fontWeight: FontWeight.bold,
                                fontSize: 16,
                                height: 1.2,
                              ),
                              items: ['AM', 'PM']
                                  .map(
                                    (val) => DropdownMenuItem(
                                      value: val,
                                      child: Text(val),
                                    ),
                                  )
                                  .toList(),
                              onChanged: (val) {
                                if (val != null) {
                                  setState(() => _selectedAmPm = val);
                                }
                              },
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),

                  // City Location Dropdown / Input
                  Container(
                    height: 52,
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    decoration: BoxDecoration(
                      color: AppColors.getSurfaceSecondary(context),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: AppColors.getGlassBorder(context),
                      ),
                    ),
                    child: DropdownButtonHideUnderline(
                      child: DropdownButton<String>(
                        value: _popularCities.contains(_selectedCity)
                            ? _selectedCity
                            : 'Custom Location',
                        isExpanded: true,
                        dropdownColor: AppColors.getSurface(context),
                        alignment: Alignment.centerLeft,
                        style: TextStyle(
                          color: AppColors.getTextPrimary(context),
                          fontSize: 15,
                          height: 1.2,
                        ),
                        items: _popularCities
                            .map(
                              (city) => DropdownMenuItem(
                                value: city,
                                child: Text(
                                  city,
                                  style: TextStyle(
                                    color: city == 'Custom Location'
                                        ? AppColors.primary
                                        : AppColors.getTextPrimary(context),
                                    fontWeight: city == 'Custom Location'
                                        ? FontWeight.bold
                                        : FontWeight.normal,
                                    height: 1.2,
                                  ),
                                ),
                              ),
                            )
                            .toList(),
                        onChanged: (val) {
                          if (val != null) {
                            setState(() {
                              _selectedCity = val;
                              if (val != 'Custom Location') {
                                _placeController.text = val;
                              } else {
                                _placeController.clear();
                              }
                            });
                          }
                        },
                      ),
                    ),
                  ),
                  if (_selectedCity == 'Custom Location') ...[
                    const SizedBox(height: 8),
                    TextField(
                      controller: _placeController,
                      style: TextStyle(
                        color: AppColors.getTextPrimary(context),
                        fontSize: 16,
                      ),
                      decoration: AppDecorations.premiumInput(
                        hintText: 'Enter City, Country',
                        prefixIcon: Icons.location_on_outlined,
                        context: context,
                      ),
                    ),
                  ],
                  const SizedBox(height: 24),

                  GradientButton(
                    text: 'Save Family Member',
                    icon: Icons.save_rounded,
                    isLoading: _isSaving,
                    onPressed: _saveProfile,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
