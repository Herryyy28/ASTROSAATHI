import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:intl/intl.dart';
import 'package:share_plus/share_plus.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/astro_components.dart';

/// Vedic Baby Naming (Namakaran) Finder — calculates approximate Nakshatra & Pada
/// syllables in English, Hindi (Devanagari), and Gujarati with WhatsApp share.
class NamakaranScreen extends StatefulWidget {
  const NamakaranScreen({super.key});

  @override
  State<NamakaranScreen> createState() => _NamakaranScreenState();
}

class _NamakaranScreenState extends State<NamakaranScreen> {
  DateTime _dob = DateTime.now();
  TimeOfDay _time = const TimeOfDay(hour: 9, minute: 30);

  static const _nakshatras = <(String name, List<String> en, List<String> hi, List<String> gu, List<String> ideas)>[
    ('Ashwini', ['Chu', 'Che', 'Cho', 'La'], ['चू', 'चे', 'चो', 'ला'], ['ચૂ', 'ચે', 'ચો', 'લા'], ['Chetan', 'Charvi', 'Laksh', 'Lavanya']),
    ('Bharani', ['Lee', 'Lu', 'Le', 'Lo'], ['ली', 'लू', 'ले', 'लो'], ['લી', 'લૂ', 'લે', 'લો'], ['Leela', 'Lohit', 'Lekha', 'Lubhav']),
    ('Krittika', ['A', 'Ee', 'U', 'E'], ['अ', 'ई', 'उ', 'ए'], ['અ', 'ઈ', 'ઉ', 'એ'], ['Aarav', 'Ishita', 'Umang', 'Ekta']),
    ('Rohini', ['O', 'Va', 'Vi', 'Vu'], ['ओ', 'वा', 'वी', 'वु'], ['ઓ', 'વા', 'વી', 'વુ'], ['Omkar', 'Vanya', 'Vihaan', 'Vansh']),
    ('Mrigashira', ['Ve', 'Vo', 'Ka', 'Ki'], ['वे', 'वो', 'का', 'की'], ['વે', 'વો', 'કા', 'કી'], ['Vedant', 'Kavya', 'Kiran', 'Keyur']),
    ('Ardra', ['Ku', 'Gha', 'Ng', 'Chha'], ['कु', 'घ', 'ङ', 'छ'], ['કુ', 'ઘ', 'ઙ', 'છ'], ['Kunal', 'Kushal', 'Chhaya', 'Ghan']),
    ('Punarvasu', ['Ke', 'Ko', 'Ha', 'Hi'], ['के', 'को', 'हा', 'ही'], ['કે', 'કો', 'હા', 'હી'], ['Keshav', 'Komal', 'Harsh', 'Hina']),
    ('Pushya', ['Hu', 'He', 'Ho', 'Da'], ['हु', 'हे', 'हो', 'डा'], ['હુ', 'હે', 'હો', 'ડા'], ['Hetvi', 'Hemant', 'Darsh', 'Divya']),
    ('Ashlesha', ['Di', 'Du', 'De', 'Do'], ['डी', 'डू', 'डे', 'डो'], ['ડી', 'ડૂ', 'ડે', 'ડો'], ['Disha', 'Dev', 'Devyani', 'Dhruv']),
    ('Magha', ['Ma', 'Mi', 'Mu', 'Me'], ['मा', 'मी', 'मू', 'मे'], ['મા', 'મી', 'મૂ', 'મે'], ['Manav', 'Meera', 'Misha', 'Mihir']),
    ('Purva Phalguni', ['Mo', 'Ta', 'Ti', 'Tu'], ['मो', 'टा', 'टी', 'टू'], ['મો', 'ટા', 'ટી', 'ટૂ'], ['Mohit', 'Tanvi', 'Tisha', 'Tushar']),
    ('Uttara Phalguni', ['Te', 'To', 'Pa', 'Pi'], ['टे', 'टो', 'पा', 'पी'], ['ટે', 'ટો', 'પા', 'પી'], ['Parth', 'Prisha', 'Piyush', 'Tejas']),
    ('Hasta', ['Pu', 'Sha', 'Na', 'Tha'], ['पू', 'ष', 'ण', 'ठ'], ['પૂ', 'ષ', 'ણ', 'ઠ'], ['Puja', 'Purav', 'Shakti', 'Naksh']),
    ('Chitra', ['Pe', 'Po', 'Ra', 'Ri'], ['पे', 'पो', 'रा', 'री'], ['પે', 'પો', 'રા', 'રી'], ['Raghav', 'Riya', 'Rishabh', 'Pranav']),
    ('Swati', ['Ru', 'Re', 'Ro', 'Ta'], ['रू', 'रे', 'रो', 'ता'], ['રૂ', 'રે', 'રો', 'તા'], ['Ruhan', 'Reyansh', 'Roshni', 'Tara']),
    ('Vishakha', ['Ti', 'Tu', 'Te', 'To'], ['ती', 'तू', 'ते', 'तो'], ['તી', 'તૂ', 'તે', 'તો'], ['Tirth', 'Tulasi', 'Tej', 'Tanish']),
    ('Anuradha', ['Na', 'Ni', 'Nu', 'Ne'], ['ना', 'नी', 'नू', 'ने'], ['ના', 'ની', 'નૂ', 'ને'], ['Naksh', 'Niva', 'Neha', 'Neev']),
    ('Jyeshtha', ['No', 'Ya', 'Yi', 'Yu'], ['नो', 'या', 'यी', 'यू'], ['નો', 'યા', 'યી', 'યૂ'], ['Yash', 'Yug', 'Yami', 'Yuvraj']),
    ('Mula', ['Ye', 'Yo', 'Bha', 'Bhi'], ['ये', 'यो', 'भा', 'भी'], ['યે', 'યો', 'ભા', 'ભી'], ['Bhavya', 'Bhakti', 'Yohan', 'Bhumi']),
    ('Purva Ashadha', ['Bhu', 'Dha', 'Pha', 'Dha'], ['भू', 'धा', 'फा', 'ढा'], ['ભૂ', 'ધા', 'ફા', 'ઢા'], ['Dhruv', 'Dhara', 'Bhumika', 'Dhanvi']),
    ('Uttara Ashadha', ['Bhe', 'Bho', 'Ja', 'Ji'], ['भे', 'भो', 'जा', 'जी'], ['ભે', 'ભો', 'જા', 'જી'], ['Jai', 'Jiya', 'Jigar', 'Janvi']),
    ('Shravana', ['Ju', 'Je', 'Jo', 'Gha'], ['जू', 'जे', 'जो', 'ख'], ['જૂ', 'જે', 'જો', 'ખ'], ['Juhi', 'Jeet', 'Khushi', 'Jash']),
    ('Dhanishta', ['Ga', 'Gi', 'Gu', 'Ge'], ['गा', 'गी', 'गू', 'गे'], ['ગા', 'ગી', 'ગૂ', 'ગે'], ['Gauri', 'Gautam', 'Geet', 'Garv']),
    ('Shatabhisha', ['Go', 'Sa', 'Si', 'Su'], ['गो', 'सा', 'सी', 'सू'], ['ગો', 'સા', 'સી', 'સૂ'], ['Saanvi', 'Siddharth', 'Suhani', 'Samar']),
    ('Purva Bhadrapada', ['Se', 'So', 'Da', 'Di'], ['से', 'सो', 'दा', 'दी'], ['સે', 'સો', 'દા', 'દી'], ['Soham', 'Diya', 'Daksh', 'Sera']),
    ('Uttara Bhadrapada', ['Du', 'Tha', 'Jha', 'Da'], ['दू', 'थ', 'झ', 'द'], ['દૂ', 'થ', 'ઝ', 'દ'], ['Devansh', 'Dhruvi', 'Jhanvi', 'Disha']),
    ('Revati', ['De', 'Do', 'Cha', 'Chi'], ['दे', 'दो', 'चा', 'ची'], ['દે', 'દો', 'ચા', 'ચી'], ['Devika', 'Charu', 'Chirag', 'Darsh']),
  ];

  @override
  Widget build(BuildContext context) {
    final dayOfYear = _dob.difference(DateTime(_dob.year, 1, 1)).inDays;
    final minutes = _time.hour * 60 + _time.minute;
    // Approximate sidereal Moon Nakshatra cycle (~27.32 days)
    final nakIdx = ((dayOfYear + (minutes / 1440.0)) % 27.32).floor() % 27;
    final padaIdx = (((minutes / 1440.0) * 4).floor()) % 4;
    final nak = _nakshatras[nakIdx];
    final recEn = nak.$2[padaIdx];
    final recHi = nak.$3[padaIdx];
    final recGu = nak.$4[padaIdx];

    return AstroDetailScaffold(
      title: 'Namakaran Finder',
      subtitle: 'Vedic baby naming syllables by Janma Nakshatra & Pada.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AstroCard(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.calendar_today_rounded, size: 16),
                    label: Text(DateFormat('dd MMM yyyy').format(_dob)),
                    onPressed: () async {
                      final picked = await showDatePicker(
                        context: context,
                        initialDate: _dob,
                        firstDate: DateTime(2000),
                        lastDate: DateTime(2035),
                      );
                      if (picked != null) setState(() => _dob = picked);
                    },
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton.icon(
                    icon: const Icon(Icons.schedule_rounded, size: 16),
                    label: Text(_time.format(context)),
                    onPressed: () async {
                      final picked = await showTimePicker(
                        context: context,
                        initialTime: _time,
                      );
                      if (picked != null) setState(() => _time = picked);
                    },
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          AstroCard(
            padding: const EdgeInsets.all(20),
            child: Column(
              children: [
                Text(
                  '${nak.$1} · Pada ${padaIdx + 1}',
                  style: GoogleFonts.playfairDisplay(
                    fontSize: 22,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryLightMode,
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Primary Auspicious Syllable',
                  style: TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondaryLight,
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    _syllableBox('English', recEn),
                    _syllableBox('हिंदी', recHi),
                    _syllableBox('ગુજરાતી', recGu),
                  ],
                ),
                const SizedBox(height: 16),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  alignment: WrapAlignment.center,
                  children: nak.$5
                      .map(
                        (idea) => Chip(
                          backgroundColor: AppColors.softLavender,
                          label: Text(
                            idea,
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              color: AppColors.primaryLightMode,
                            ),
                          ),
                        ),
                      )
                      .toList(),
                ),
                const SizedBox(height: 12),
                Text(
                  'All 4 Pada letters: ${nak.$2.join(', ')} (${nak.$3.join(', ')})',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondaryLight,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          AstroPrimaryButton(
            label: 'Share Namakaran Card',
            icon: Icons.share_rounded,
            onPressed: () {
              Share.share(
                'AstroSaathi Baby Naming (Namakaran)\n'
                'Birth: ${DateFormat('dd MMM yyyy').format(_dob)} at ${_time.format(context)}\n'
                'Nakshatra: ${nak.$1} (Pada ${padaIdx + 1})\n'
                'Auspicious Letter: $recEn | $recHi | $recGu\n'
                'Name Ideas: ${nak.$5.join(', ')}\n'
                'Check yours on AstroSaathi!',
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _syllableBox(String label, String syllable) => Container(
    width: 84,
    padding: const EdgeInsets.symmetric(vertical: 12),
    decoration: BoxDecoration(
      color: AppColors.highlightSurface,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: AppColors.borderLight),
    ),
    child: Column(
      children: [
        Text(
          syllable,
          style: const TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.w800,
            color: AppColors.primaryLightMode,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          style: const TextStyle(
            fontSize: 10.5,
            color: AppColors.textSecondaryLight,
          ),
        ),
      ],
    ),
  );
}
