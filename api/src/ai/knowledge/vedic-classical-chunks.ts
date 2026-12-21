export interface VedicClassicalChunkData {
  bookId: string;
  bookTitle: string;
  author: string;
  chapter: string;
  pageNumber: number;
  shloka?: string;
  translation: string;
  commentary?: string;
  keywords: string[];
  content: string;
  hash: string;
}

export const VEDIC_CLASSICAL_CHUNKS: VedicClassicalChunkData[] = [
  // --- Brihat Parashara Hora Shastra (BPHS) ---
  {
    bookId: 'bphs',
    bookTitle: 'Brihat Parashara Hora Shastra',
    author: 'Maharishi Parashara',
    chapter: 'Chapter 12: Effects of the Tenth House (Karma Bhava)',
    pageNumber: 142,
    shloka: 'दशमे भानुसंयुक्ते कीर्तिमान् राजपूजितः। महाधनी महाप्राज्ञः कुलदीपक एव च॥',
    translation: 'If the Sun occupies the 10th house from the Ascendant, the native attains widespread renown, royal patronage (government recognition), great wealth, profound intellect, and acts as the illuminator of their entire dynasty.',
    commentary: 'The Sun obtains highest Digbala (directional strength) in the 10th house (midheaven). Maharishi Parashara states that this creates natural leadership, state authority, and administrative capability, provided the Sun is not severely afflicted by Rahu or Saturn.',
    keywords: ['sun', 'surya', '10th house', 'career', 'job', 'profession', 'fame', 'leadership', 'digbala', 'government'],
    content: 'Brihat Parashara Hora Shastra Chapter 12: Effects of the Tenth House Page 142. If the Sun occupies the 10th house from the Ascendant, the native attains widespread renown, royal patronage, great wealth, profound intellect, and acts as the illuminator of their entire dynasty. The Sun achieves Digbala in the tenth house.',
    hash: 'bphs_ch12_p142_sun10'
  },
  {
    bookId: 'bphs',
    bookTitle: 'Brihat Parashara Hora Shastra',
    author: 'Maharishi Parashara',
    chapter: 'Chapter 14: Effects of the Seventh House (Kalatra Bhava)',
    pageNumber: 168,
    shloka: 'सप्तमे शुभसंयुक्ते भार्या रूपवती शुभा। सुशीला धर्मसंयुक्ता गृहकार्यप्रवीणिता॥',
    translation: 'When benefic planets (Jupiter, Venus, Mercury) occupy or aspect the 7th house, the spouse is beautiful, virtuous, righteous, and skilled in domestic harmony.',
    commentary: 'Venus is the natural Karaka of the 7th house, and Jupiter is the Karaka for marriage in female nativities. An unafflicted benefic in or aspecting the 7th protects marriage from disharmony.',
    keywords: ['7th house', 'marriage', 'spouse', 'relationship', 'love', 'venus', 'jupiter', 'kalatra'],
    content: 'Brihat Parashara Hora Shastra Chapter 14: Effects of the Seventh House Page 168. When benefic planets (Jupiter, Venus, Mercury) occupy or aspect the 7th house, the spouse is beautiful, virtuous, righteous, and skilled in domestic harmony.',
    hash: 'bphs_ch14_p168_benefic7'
  },
  {
    bookId: 'bphs',
    bookTitle: 'Brihat Parashara Hora Shastra',
    author: 'Maharishi Parashara',
    chapter: 'Chapter 34: Planetary Characteristics and Functional Dignities',
    pageNumber: 286,
    shloka: 'त्रिकोणपतयः सर्वे शुभाः स्युः केन्द्रपा यदि। सम्बन्धमात्रेणैव स्यातां योगकारको ग्रहौ॥',
    translation: 'Lords of the Trikonas (1st, 5th, and 9th houses) are uniformly benefic. When the lord of a Kendra (1st, 4th, 7th, 10th) forms a relationship with the lord of a Trikona, supreme Raja Yoga is generated.',
    commentary: 'Parashari foundational law: Kendra lords represent Vishnu (action/preservation) and Trikona lords represent Lakshmi (fortune/grace). Conjunction, mutual aspect, or parivartana (sign exchange) between Kendra and Trikona lords confers high status, prosperity, and authority.',
    keywords: ['raja yoga', 'kendra', 'trikona', 'lakshmi yoga', 'fortune', 'career', 'wealth', 'yogas'],
    content: 'Brihat Parashara Hora Shastra Chapter 34: Planetary Dignities Page 286. Lords of the Trikonas (1st, 5th, 9th) are benefic. When a Kendra lord associates with a Trikona lord by conjunction or mutual aspect, high Raja Yoga is formed conferring power and wealth.',
    hash: 'bphs_ch34_p286_rajayoga'
  },
  {
    bookId: 'bphs',
    bookTitle: 'Brihat Parashara Hora Shastra',
    author: 'Maharishi Parashara',
    chapter: 'Chapter 46: Judgement of Vimshottari Dasha',
    pageNumber: 374,
    shloka: 'दशेशस्याष्टमे रिःफे षष्ठे वा दुर्बले स्थिते। क्लेशो हानिर्मनस्तापो भवत्येव न संशयः॥',
    translation: 'If the lord of an ongoing Mahadasha is posited in the 6th, 8th, or 12th house (Dusthanas) from the Ascendant or is weak/combust, difficulties, loss of wealth, and mental distress will assuredly manifest.',
    commentary: 'During a dasha of a planet situated in Trik houses (6, 8, 12), the native experiences tests. However, if that planet is in its own or exalted sign, Viparita Raja Yoga can elevate the native through overcoming adversity.',
    keywords: ['vimshottari', 'dasha', 'mahadasha', 'trik houses', '6th house', '8th house', '12th house', 'obstacles', 'remedies'],
    content: 'Brihat Parashara Hora Shastra Chapter 46: Vimshottari Dasha Judgement Page 374. When the Mahadasha lord occupies the 6th, 8th, or 12th house in debility or weakness, mental anxiety and impediments occur during its operational period.',
    hash: 'bphs_ch46_p374_dashadusthana'
  },
  {
    bookId: 'bphs',
    bookTitle: 'Brihat Parashara Hora Shastra',
    author: 'Maharishi Parashara',
    chapter: 'Chapter 84: Remedies for Afflicted Planets',
    pageNumber: 512,
    shloka: 'जपहोमदानपूजाभिः शान्तिं कुर्याद् विचक्षणः। ग्रहाणां तुष्टये नित्यं सर्वबाधोपशान्तये॥',
    translation: 'The wise person should pacify afflicted planetary configurations through Japa (sacred mantra recitation), Homa (sacred fire offering), Dana (charity to the needy), and Devata Puja (worship of the presiding deity).',
    commentary: 'Parashara emphasizes that karmic afflictions are spiritual in origin and require spiritual alignment, ethical conduct, dana (giving based on planetary attributes), and focused japa meditation.',
    keywords: ['remedies', 'shanti', 'mantra', 'japa', 'charity', 'dana', 'puja', 'afflictions', 'karma'],
    content: 'Brihat Parashara Hora Shastra Chapter 84: Remedial Measures Page 512. The wise pacify afflicted planets through Japa, Homa, Dana (charitable giving of specific grains/items), and worship of the presiding devatas to remove afflictions.',
    hash: 'bphs_ch84_p512_remedies'
  },

  // --- Brihat Jataka (Varahamihira) ---
  {
    bookId: 'brihat-jataka',
    bookTitle: 'Brihat Jataka',
    author: 'Varahamihira',
    chapter: 'Chapter 10: Karma Jiva (Sources of Livelihood)',
    pageNumber: 156,
    shloka: 'आदित्यात् पितृवित्तं चन्द्रान्मार्गं कुजात् पराक्रमतः। बुधतः कलाकलापं गुरोः प्रतिष्ठां भृगोश्च कामम्॥',
    translation: 'Livelihood (Karma) is derived according to the strongest planet occupying or aspecting the 10th house from the Lagna, the Sun, or the Moon: Sun indicates fatherly heritage or state enterprise; Moon yields livelihood from public relations, shipping, or fluids; Mars through valor, surgery, or engineering; Mercury through intellect, commerce, and astrology; Jupiter through counsel, law, and education; Venus through arts and hospitality; Saturn through labor, mining, and service.',
    commentary: 'Varahamihira establishes the multi-referential rule: evaluate the 10th from the Ascendant, the Moon (Chandra Lagna), and the Sun (Surya Lagna) to determine the vocational direction.',
    keywords: ['career', 'livelihood', 'profession', 'job', '10th house', 'business', 'karma', 'varahamihira'],
    content: 'Brihat Jataka Chapter 10: Karma Jiva Page 156. Livelihood is judged from the strongest factor influencing the 10th house from Lagna, Moon, or Sun. Mercury grants intellect and commerce; Jupiter indicates law, counsel, and wisdom; Mars grants technical, engineering, or defense skill.',
    hash: 'bj_ch10_p156_karmajiva'
  },
  {
    bookId: 'brihat-jataka',
    bookTitle: 'Brihat Jataka',
    author: 'Varahamihira',
    chapter: 'Chapter 8: Raja Yogas (Royal Combinations)',
    pageNumber: 118,
    shloka: 'उच्चत्रयेण नृपतिः स्वकुलोद्भवोऽपि...',
    translation: 'A person born with three or more planets in exaltation, situated in Kendra houses while the Lagna is strong, attains supreme status and leadership even if born in humble circumstances.',
    commentary: 'Planetary exaltation in Kendras creates dominant cosmic strength, transforming ordinary birth into exceptional public achievement.',
    keywords: ['raja yoga', 'exaltation', 'uchha', 'kendra', 'success', 'leadership'],
    content: 'Brihat Jataka Chapter 8: Raja Yogas Page 118. When three or more planets occupy exaltation in Kendras with a strong Ascendant, the person rises to extraordinary prominence regardless of birth background.',
    hash: 'bj_ch8_p118_uchharaja'
  },

  // --- Phaladeepika (Mantreswara) ---
  {
    bookId: 'phaladeepika',
    bookTitle: 'Phaladeepika',
    author: 'Mantreswara',
    chapter: 'Chapter 6: Yogas (Planetary Combinations)',
    pageNumber: 82,
    shloka: 'केन्द्रे गुरौ शशाङ्काद्वा लग्नाद्वा शुभवीक्षिते। गजकेसरियोगः स्यात् तेजस्वी कीर्तिमान् सुधीः॥',
    translation: 'When Jupiter occupies a Kendra (1st, 4th, 7th, 10th) from the Moon or the Ascendant, and is free from combustion and malefic aspects, Gaja Kesari Yoga is produced. The native becomes brilliant, renowned, virtuous, and overcomes all adversaries like a lion over elephants.',
    commentary: 'Mantreswara highlights that Gaja Kesari yoga requires Jupiter and the Moon to be functionally clean. When aspected by benefics, it grants lifelong respect and intellect.',
    keywords: ['gaja kesari', 'jupiter', 'guru', 'moon', 'chandra', 'wisdom', 'fame', 'prosperity', 'yogas'],
    content: 'Phaladeepika Chapter 6: Yogas Page 82. Jupiter in Kendra from Moon produces Gaja Kesari Yoga. The native is endowed with royal honor, lasting reputation, deep wisdom, and steady prosperity.',
    hash: 'pd_ch6_p82_gajakesari'
  },
  {
    bookId: 'phaladeepika',
    bookTitle: 'Phaladeepika',
    author: 'Mantreswara',
    chapter: 'Chapter 6: Yogas (Pancha Mahapurusha Yogas)',
    pageNumber: 89,
    shloka: 'रुचकभद्रहंसमालव्यशशयोगैः...',
    translation: 'Mars, Mercury, Jupiter, Venus, and Saturn in Kendra in their own or exalted signs form Ruchaka, Bhadra, Hamsa, Malavya, and Shasha Mahapurusha Yogas respectively, conferring aristocratic dignity and mastery in their respective elements.',
    commentary: 'Mantreswara details the five cardinal archetype yogas: Malavya (Venus) gives artistic genius and luxury; Hamsa (Jupiter) gives spiritual reverence and scholarship; Ruchaka (Mars) gives military and executive command.',
    keywords: ['pancha mahapurusha', 'hamsa', 'malavya', 'ruchaka', 'bhadra', 'shasha', 'saturn', 'venus', 'mercury', 'mars', 'jupiter'],
    content: 'Phaladeepika Chapter 6: Pancha Mahapurusha Yogas Page 89. Five great yogas are formed when non-luminary planets occupy own or exaltation sign in a Kendra. Ruchaka (Mars), Bhadra (Mercury), Hamsa (Jupiter), Malavya (Venus), Shasha (Saturn).',
    hash: 'pd_ch6_p89_mahapurusha'
  },
  {
    bookId: 'phaladeepika',
    bookTitle: 'Phaladeepika',
    author: 'Mantreswara',
    chapter: 'Chapter 26: Transits (Gochara Phala)',
    pageNumber: 294,
    shloka: 'शनिर्गोचरे चन्द्रराशेर्द्वादशे जन्मनि द्वितीये च...',
    translation: 'When Saturn transits the 12th, 1st, and 2nd houses from the natal Moon sign (Rashi), the period known as Sade Sati (seven and a half years of Saturn) occurs, demanding disciplined duty, introspection, and patience.',
    commentary: 'Mantreswara explains that Sade Sati is a period of purification. Saturn slows down external superficial pursuits and forces internal structural growth, especially if running a compatible Dasha.',
    keywords: ['sade sati', 'saturn', 'shani', 'transit', 'gochara', 'moon sign', 'patience', 'discipline'],
    content: 'Phaladeepika Chapter 26: Gochara Phala Page 294. Saturn transiting the 12th, 1st, and 2nd from natal Moon constitutes Sade Sati. It tests patience, dissolves illusions, and enforces karmic restructuring.',
    hash: 'pd_ch26_p294_sadesati'
  },

  // --- Saravali (Kalyana Varma) ---
  {
    bookId: 'saravali',
    bookTitle: 'Saravali',
    author: 'Kalyana Varma',
    chapter: 'Chapter 34: Planets in the 10th House',
    pageNumber: 215,
    shloka: 'दशमे जीवसंयुक्ते धर्मात्मा राजवल्लभः। विख्यातो गुणसंपन्नः श्रेष्ठकर्मा भवेन्नरः॥',
    translation: 'With Jupiter positioned in the 10th house, the native is deeply principled (Dharmatma), cherished by sovereigns and leaders, internationally acclaimed, endowed with exceptional virtues, and engaged in noble, ethical enterprises.',
    commentary: 'Saravali affirms that Jupiter in the 10th produces ethical advisors, judges, professors, and spiritual teachers whose careers leave lasting societal contributions.',
    keywords: ['jupiter', 'guru', '10th house', 'career', 'ethics', 'dharma', 'reputation', 'advising'],
    content: 'Saravali Chapter 34: Planets in 10th House Page 215. Jupiter in the 10th house makes the native righteous, favored by leadership, and renowned for noble works. The career is centered on counsel, ethics, and wisdom.',
    hash: 'saravali_ch34_p215_guru10'
  },

  // --- Jaimini Sutras (Maharishi Jaimini) ---
  {
    bookId: 'jaimini-sutras',
    bookTitle: 'Jaimini Sutras',
    author: 'Maharishi Jaimini',
    chapter: 'Adhyaya 1, Pada 1: Karakatwas and Arudhas',
    pageNumber: 24,
    shloka: 'आत्माधिकः कलादिभिर्न भोगैः...',
    translation: 'The planet that holds the highest degree of longitude in any sign (excluding Rahu/Ketu in standard schema) becomes the Atmakaraka (soul significator), reflecting the core spiritual journey and inner purpose of the incarnation.',
    commentary: 'Jaimini’s foundational system: The Atmakaraka (AK) reveals the soul’s deepest karmic lesson and spiritual longing. The Amatyakaraka (AmK - second highest degree) signifies career and ministership.',
    keywords: ['jaimini', 'atmakaraka', 'amatyakaraka', 'soul purpose', 'chara karakas', 'spiritual purpose', 'destiny'],
    content: 'Jaimini Sutras Adhyaya 1, Pada 1 Page 24. The planet with highest degrees in a sign becomes the Atmakaraka, representing the soul’s primary lesson and spiritual evolution in this life.',
    hash: 'jaimini_ad1_p24_atmakaraka'
  },

  // --- Laghu Parashari ---
  {
    bookId: 'laghu-parashari',
    bookTitle: 'Laghu Parashari',
    author: 'Traditional',
    chapter: 'Chapter 1: Sangya Adhyaya (Fundamental Principles)',
    pageNumber: 18,
    shloka: 'केन्द्राधिपत्यदोषस्तु बलवान् गुरुशुक्रयोः। मारकत्वेऽपि च तयोर्विशेषेण विधीयते॥',
    translation: 'The blemish of Kendradhipatya Dosha (loss of beneficence through lordship of angular houses) falls powerfully on natural benefics Jupiter and Venus. If they also rule Maraka houses (2nd or 7th), their capacity to deliver pure benefic results during their dasha is subdued.',
    commentary: 'Laghu Parashari establishes the critical difference between natural nature (Naisargika) and functional disposition (Tatkalika). A natural benefic ruling two Kendras (like Jupiter for Gemini or Virgo Lagna) becomes neutral or fraught with Kendradhipatya Dosha.',
    keywords: ['kendradhipatya dosha', 'jupiter', 'venus', 'laghu parashari', 'functional benefic', 'maraka', 'vimshottari'],
    content: 'Laghu Parashari Chapter 1: Sangya Adhyaya Page 18. Natural benefics Jupiter and Venus suffer Kendradhipatya Dosha when ruling Kendra houses without owning a Trikona. Their lordship modifies their dasha results significantly.',
    hash: 'laghu_ch1_p18_kendradhipatya'
  },

  // --- Uttara Kalamrita (Kalidasa) ---
  {
    bookId: 'uttara-kalamrita',
    bookTitle: 'Uttara Kalamrita',
    author: 'Kalidasa',
    chapter: 'Kanda 2, Shloka 28: Rahu and Ketu Mechanics',
    pageNumber: 74,
    shloka: 'राहुकेतू यद्भावगौ यद्भावेशसंयुतौ वा...',
    translation: 'Rahu and Ketu predominantly reflect the nature, strength, and house signification of the lord of the sign they occupy (Dispositor) or the planet with which they are conjunct, acting with multiplied intensity.',
    commentary: 'Kalidasa reveals the chameleonic nature of the lunar nodes: in a Kendra or Trikona associating with a yoga lord, Rahu and Ketu produce sudden, meteoric rise (Chhatra Yoga).',
    keywords: ['rahu', 'ketu', 'nodes', 'uttara kalamrita', 'dispositor', 'sudden rise', 'chhatra yoga'],
    content: 'Uttara Kalamrita Kanda 2 Page 74. Rahu and Ketu magnify the traits of their dispositor and planets conjunct with them. In Kendra/Trikona with benefic connection, they trigger sudden material or spiritual ascendance.',
    hash: 'uk_kanda2_p74_rahuketu'
  },

  // --- Kalaprakasika / Muhurta Chintamani ---
  {
    bookId: 'kalaprakasika',
    bookTitle: 'Kalaprakasika',
    author: 'N. P. Subramania Iyer',
    chapter: 'Chapter 5: Auspicious Timing and Abhijit Muhurta',
    pageNumber: 42,
    shloka: 'अभिजिन्नाम मुहूर्तो मध्याह्ने सर्वकार्यसाधकः...',
    translation: 'The Abhijit Muhurta, which occurs at the exact astronomical mid-day (the 8th Muhurta of the daytime), is capable of nullifying thousands of minor doshas and is propitious for starting vital undertakings, journeys, and ventures.',
    commentary: 'Subramania Iyer explains that Lord Vishnu’s blessing protects Abhijit Muhurta, making it the supreme choice when an ideally auspicious day or Nakshatra is difficult to find.',
    keywords: ['muhurta', 'abhijit', 'auspicious timing', 'electional astrology', 'panchang', 'kalaprakasika'],
    content: 'Kalaprakasika Chapter 5: Auspicious Timing Page 42. Abhijit Muhurta around astronomical midday neutralizes common planetary blemishes and is recommended for commencement of crucial endeavors.',
    hash: 'kala_ch5_p42_abhijit'
  }
];
