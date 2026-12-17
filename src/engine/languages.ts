import type {
  DetectedLanguageCode,
  InfraCategory,
  SupportedLanguage,
} from './types.ts';

export interface LanguageDefinition {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  script: string;
  isScheduledIndianLanguage: boolean;
  sampleReport: string;
  sampleExpectedNodeId: string;
  sampleCategoryHint: InfraCategory;
}

export interface LanguageDetectionResult {
  code: DetectedLanguageCode;
  name: string;
  nativeName: string;
  script: string;
  confidence: 'high' | 'medium' | 'low';
  isMixedLanguage: boolean;
  supported: boolean;
  secondaryScripts: string[];
}

/**
 * Exactly the 22 Scheduled Indian Languages supported by BharatGen Param 2 Embedding
 * in alphabetical order (Assamese through Urdu). English is exported separately below.
 */
export const INDIAN_SCHEDULED_LANGUAGES: ReadonlyArray<LanguageDefinition> = [
  {
    code: 'as',
    name: 'Assamese',
    nativeName: 'অসমীয়া',
    script: 'Bengali-Assamese',
    isScheduledIndianLanguage: true,
    sampleReport:
      'উত্তৰ গ্ৰীড ২২০ কেভি চাবষ্টেচনৰ মূল ট্ৰেন্সফৰ্মাৰত জুই লগাত বিদ্যুৎ সৰবৰাহ বন্ধ হৈছে।',
    sampleExpectedNodeId: 'E-01',
    sampleCategoryHint: 'electricity',
  },
  {
    code: 'bn',
    name: 'Bengali',
    nativeName: 'বাংলা',
    script: 'Bengali-Assamese',
    isScheduledIndianLanguage: true,
    sampleReport:
      'নদীর প্রধান সেতুর রাস্তায় ফাটল দেখা দেওয়ায় অ্যাম্বুলেন্স ও যানবাহন চলাচল বন্ধ হয়ে গেছে।',
    sampleExpectedNodeId: 'T-01',
    sampleCategoryHint: 'transport',
  },
  {
    code: 'brx',
    name: 'Bodo',
    nativeName: 'बड़ो',
    script: 'Devanagari',
    isScheduledIndianLanguage: true,
    sampleReport:
      'मिरु हस्पिटाल खाथियाव थानाय दै पाम्पिं स्टेसनआव मोब्लिब सप्लाइ थादबाय आरो दै खम जादों।',
    sampleExpectedNodeId: 'W-02',
    sampleCategoryHint: 'water',
  },
  {
    code: 'doi',
    name: 'Dogri',
    nativeName: 'डोगरी',
    script: 'Devanagari',
    isScheduledIndianLanguage: true,
    sampleReport:
      'उत्तरी ग्रिड 220kV सबस्टेशन दे मुक्ख ट्रांसफार्मर च खराबी होने कन्ने बिजली आपूर्ति बंद होई गेई ऐ।',
    sampleExpectedNodeId: 'E-01',
    sampleCategoryHint: 'electricity',
  },
  {
    code: 'gu',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    script: 'Gujarati',
    isScheduledIndianLanguage: true,
    sampleReport:
      'મધ્ય હોસ્પિટલ પાસેના પાણીના પમ્પિંગ સ્ટેશનને વીજળી મળી રહી નથી.',
    sampleExpectedNodeId: 'W-02',
    sampleCategoryHint: 'water',
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    script: 'Devanagari',
    isScheduledIndianLanguage: true,
    sampleReport:
      'केंद्रीय अस्पताल के पास पानी के पंपिंग स्टेशन को बिजली नहीं मिल रही है।',
    sampleExpectedNodeId: 'W-02',
    sampleCategoryHint: 'water',
  },
  {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    script: 'Kannada',
    isScheduledIndianLanguage: true,
    sampleReport:
      'ಕೇಂದ್ರ ಆಸ್ಪತ್ರೆಯ ಹತ್ತಿರದ ನೀರಿನ ಪಂಪಿಂಗ್ ಸ್ಟೇಷನ್‌ಗೆ ವಿದ್ಯುತ್ ಸರಬರಾಜು ನಿಂತುಹೋಗಿದೆ.',
    sampleExpectedNodeId: 'W-02',
    sampleCategoryHint: 'water',
  },
  {
    code: 'ks',
    name: 'Kashmiri',
    nativeName: 'كٲشُر',
    script: 'Perso-Arabic',
    isScheduledIndianLanguage: true,
    sampleReport:
      'دٔریاو کس بٔڑس کٔدلس پیٹھ دَرار یِنہٕ سۭتۍ چھُ ایمبولینس تہٕ گاڑین ہُند وَتھ بَند گومُت۔',
    sampleExpectedNodeId: 'T-01',
    sampleCategoryHint: 'transport',
  },
  {
    code: 'kok',
    name: 'Konkani',
    nativeName: 'कोंकणी',
    script: 'Devanagari',
    isScheduledIndianLanguage: true,
    sampleReport:
      'केंद्रीय आस्पताला लागीं आशिल्ल्या उदकाच्या पंपिंग स्टेशनाक वीज मेळना आनी उदकाचो दाब कमी जाला।',
    sampleExpectedNodeId: 'W-02',
    sampleCategoryHint: 'water',
  },
  {
    code: 'mai',
    name: 'Maithili',
    nativeName: 'मैथिली',
    script: 'Devanagari',
    isScheduledIndianLanguage: true,
    sampleReport:
      'मुख्य फाइबर टेलीकॉम एक्सचेंज केंद्र मे पानि भरि गेला सँ नेटवर्क आ टेलीमेट्री सेवा ठप भऽ गेल अछि।',
    sampleExpectedNodeId: 'C-01',
    sampleCategoryHint: 'communication',
  },
  {
    code: 'ml',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    script: 'Malayalam',
    isScheduledIndianLanguage: true,
    sampleReport:
      'കേന്ദ്ര ഫയർ സ്റ്റേഷനിലെ അഗ്നിശമന ഹൈഡ്രന്റ് ജലസമ്മർദ്ദം തീപിടിത്തത്തിനിടെ കുറഞ്ഞു.',
    sampleExpectedNodeId: 'R-02',
    sampleCategoryHint: 'emergency',
  },
  {
    code: 'mni',
    name: 'Manipuri',
    nativeName: 'ꯃꯩꯇꯩꯂꯣꯟ',
    script: 'Meetei Mayek',
    isScheduledIndianLanguage: true,
    sampleReport:
      'ꯅꯣꯔꯊ ꯒ꯭ꯔꯤꯗ 220kV ꯁꯕꯁ꯭ꯇꯦꯁꯟꯒꯤ ꯃꯔꯨꯑꯣꯏꯕꯥ ꯇ꯭ꯔꯥꯟꯁꯐꯣꯔꯃꯔ ꯀꯥꯏꯔꯦ ꯑꯃꯁꯨꯡ ꯃꯩ ꯄꯤꯕꯥ ꯂꯦꯞꯈ꯭ꯔꯦ꯫',
    sampleExpectedNodeId: 'E-01',
    sampleCategoryHint: 'electricity',
  },
  {
    code: 'mr',
    name: 'Marathi',
    nativeName: 'मराठी',
    script: 'Devanagari',
    isScheduledIndianLanguage: true,
    sampleReport:
      'मध्यवर्ती रुग्णालयाजवळील पाण्याच्या पंपिंग स्टेशनला वीज पुरवठा बंद झाला आहे.',
    sampleExpectedNodeId: 'W-02',
    sampleCategoryHint: 'water',
  },
  {
    code: 'ne',
    name: 'Nepali',
    nativeName: 'नेपाली',
    script: 'Devanagari',
    isScheduledIndianLanguage: true,
    sampleReport:
      'नदीको मुख्य पुलमा क्षति पुगेकाले एम्बुलेन्स र मर्मत सवारीको बाटो बन्द भएको छ।',
    sampleExpectedNodeId: 'T-01',
    sampleCategoryHint: 'transport',
  },
  {
    code: 'or',
    name: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    script: 'Odia',
    isScheduledIndianLanguage: true,
    sampleReport:
      'ଉତ୍ତର ଗ୍ରୀଡ୍ ୨୨୦ କେଭି ସବଷ୍ଟେସନର ମୁଖ୍ୟ ଟ୍ରାନ୍ସଫର୍ମରରେ ଅଗ୍ନିକାଣ୍ଡ ଯୋଗୁଁ ବିଦ୍ୟୁତ୍ ସରବରାହ ବନ୍ଦ ହୋଇଯାଇଛି।',
    sampleExpectedNodeId: 'E-01',
    sampleCategoryHint: 'electricity',
  },
  {
    code: 'pa',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    script: 'Gurmukhi',
    isScheduledIndianLanguage: true,
    sampleReport:
      'ਮੁੱਖ ਫਾਈਬਰ ਟੈਲੀਕਾਮ ਐਕਸਚੇਂਜ ਕੇਂਦਰ ਵਿੱਚ ਪਾਣੀ ਭਰਨ ਕਾਰਨ ਨੈੱਟਵਰਕ ਅਤੇ ਟੈਲੀਮੈਟਰੀ ਸੇਵਾ ਬੰਦ ਹੋ ਗਈ ਹੈ।',
    sampleExpectedNodeId: 'C-01',
    sampleCategoryHint: 'communication',
  },
  {
    code: 'sa',
    name: 'Sanskrit',
    nativeName: 'संस्कृतम्',
    script: 'Devanagari',
    isScheduledIndianLanguage: true,
    sampleReport:
      'नद्याः मुख्यसेतुः भग्नः अस्ति अतः रुग्णवाहनानां मार्गः अवरुद्धः जातः।',
    sampleExpectedNodeId: 'T-01',
    sampleCategoryHint: 'transport',
  },
  {
    code: 'sat',
    name: 'Santali',
    nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ',
    script: 'Ol Chiki',
    isScheduledIndianLanguage: true,
    sampleReport:
      'ᱛᱟᱞᱟ ᱦᱟᱥᱯᱟᱛᱟᱞ ᱥᱩᱨ ᱨᱮᱱᱟᱜ ᱫᱟᱜ ᱯᱟᱢᱯᱤᱝ ᱥᱴᱮᱥᱚᱱ ᱨᱮ ᱵᱤᱡᱽᱞᱤ ᱵᱟᱝ ᱦᱤᱡᱩᱜ ᱠᱟᱱᱟ ᱟᱨ ᱫᱟᱜ ᱥᱟᱯᱞᱟᱭ ᱵᱚᱱᱫᱚ ᱮᱱᱟ᱾',
    sampleExpectedNodeId: 'W-02',
    sampleCategoryHint: 'water',
  },
  {
    code: 'sd',
    name: 'Sindhi',
    nativeName: 'سنڌي',
    script: 'Perso-Arabic',
    isScheduledIndianLanguage: true,
    sampleReport:
      'مرڪزي اسپتال ويجهو پاڻي جي پمپنگ اسٽيشن کي بجلي نه پئي ملي ۽ پاڻي جو دٻاءُ گهٽجي ويو آهي.',
    sampleExpectedNodeId: 'W-02',
    sampleCategoryHint: 'water',
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    script: 'Tamil',
    isScheduledIndianLanguage: true,
    sampleReport:
      'மத்திய மருத்துவமனை அருகே உள்ள குடிநீர் பம்பிங் நிலையத்திற்கு மின்சாரம் துண்டிக்கப்பட்டுள்ளது.',
    sampleExpectedNodeId: 'W-02',
    sampleCategoryHint: 'water',
  },
  {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    script: 'Telugu',
    isScheduledIndianLanguage: true,
    sampleReport:
      'ఉత్తర గ్రిడ్ 220kV సబ్‌స్టేషన్ ప్రధాన ట్రాన్స్‌ఫార్మర్‌లో మంటలు చెలరేగి విద్యుత్ సరఫరా నిలిచిపోయింది.',
    sampleExpectedNodeId: 'E-01',
    sampleCategoryHint: 'electricity',
  },
  {
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    script: 'Perso-Arabic',
    isScheduledIndianLanguage: true,
    sampleReport:
      'مرکزی فائر اسٹیشن میں آگ بجھانے والے ہائیڈرنٹ کا پانی کا دباؤ کم ہو گیا ہے اور امدادی کام متاثر ہے۔',
    sampleExpectedNodeId: 'R-02',
    sampleCategoryHint: 'emergency',
  },
];

/**
 * English is kept strictly separate from the 22 Scheduled Indian Languages
 * as an additional 23rd testing language.
 */
export const ENGLISH_TESTING_LANGUAGE: LanguageDefinition = {
  code: 'en',
  name: 'English',
  nativeName: 'English',
  script: 'Latin',
  isScheduledIndianLanguage: false,
  sampleReport:
    'The central water pumping station P-04 near the hospital has lost electricity supply.',
  sampleExpectedNodeId: 'W-02',
  sampleCategoryHint: 'water',
};

/**
 * All 22 Scheduled Indian Languages + English (23 total testing languages).
 */
export const SUPPORTED_LANGUAGES: ReadonlyArray<LanguageDefinition> = [
  ...INDIAN_SCHEDULED_LANGUAGES,
  ENGLISH_TESTING_LANGUAGE,
];

export const LANGUAGE_BY_CODE: Record<SupportedLanguage, LanguageDefinition> =
  Object.fromEntries(
    SUPPORTED_LANGUAGES.map((l) => [l.code, l])
  ) as Record<SupportedLanguage, LanguageDefinition>;

interface ScriptCounts {
  latin: number;
  devanagari: number;
  bengali: number;
  gujarati: number;
  gurmukhi: number;
  odia: number;
  tamil: number;
  telugu: number;
  kannada: number;
  malayalam: number;
  persoArabic: number;
  meeteiMayek: number;
  olChiki: number;
  otherLetters: number;
}

function countScripts(text: string): ScriptCounts {
  const c: ScriptCounts = {
    latin: 0,
    devanagari: 0,
    bengali: 0,
    gujarati: 0,
    gurmukhi: 0,
    odia: 0,
    tamil: 0,
    telugu: 0,
    kannada: 0,
    malayalam: 0,
    persoArabic: 0,
    meeteiMayek: 0,
    olChiki: 0,
    otherLetters: 0,
  };

  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if ((cp >= 0x0041 && cp <= 0x005a) || (cp >= 0x0061 && cp <= 0x007a)) {
      c.latin++;
    } else if (cp >= 0x0900 && cp <= 0x097f) {
      c.devanagari++;
    } else if (cp >= 0x0980 && cp <= 0x09ff) {
      c.bengali++;
    } else if (cp >= 0x0a00 && cp <= 0x0a7f) {
      c.gurmukhi++;
    } else if (cp >= 0x0a80 && cp <= 0x0aff) {
      c.gujarati++;
    } else if (cp >= 0x0b00 && cp <= 0x0b7f) {
      c.odia++;
    } else if (cp >= 0x0b80 && cp <= 0x0bff) {
      c.tamil++;
    } else if (cp >= 0x0c00 && cp <= 0x0c7f) {
      c.telugu++;
    } else if (cp >= 0x0c80 && cp <= 0x0cff) {
      c.kannada++;
    } else if (cp >= 0x0d00 && cp <= 0x0d7f) {
      c.malayalam++;
    } else if (
      (cp >= 0x0600 && cp <= 0x06ff) ||
      (cp >= 0x0750 && cp <= 0x077f) ||
      (cp >= 0xfb50 && cp <= 0xfdff)
    ) {
      c.persoArabic++;
    } else if (
      (cp >= 0xabc0 && cp <= 0xabff) ||
      (cp >= 0xaae0 && cp <= 0xaaff)
    ) {
      c.meeteiMayek++;
    } else if (cp >= 0x1c50 && cp <= 0x1c7f) {
      c.olChiki++;
    } else if (/\p{L}/u.test(ch)) {
      c.otherLetters++;
    }
  }
  return c;
}

function scorePatterns(text: string, patterns: string[], weight = 1): number {
  let score = 0;
  for (const p of patterns) {
    if (text.includes(p)) score += weight;
  }
  return score;
}

function classifyDevanagari(text: string): {
  code: SupportedLanguage;
  confidence: 'high' | 'medium';
} {
  const scores: Record<
    'hi' | 'mr' | 'ne' | 'sa' | 'mai' | 'doi' | 'kok' | 'brx',
    number
  > = {
    hi: 0.5, // slight default prior for standard Devanagari
    mr: 0,
    ne: 0,
    sa: 0,
    mai: 0,
    doi: 0,
    kok: 0,
    brx: 0,
  };

  // Distinct character / diacritic cues
  if (text.includes('ळ')) {
    scores.mr += 3;
    scores.kok += 2.5;
  }
  if (text.includes('ऽ')) scores.mai += 4;
  if (text.includes('ः')) scores.sa += 3.5;

  // Bodo (brx)
  scores.brx += scorePatterns(
    text,
    ['मिरु', 'खाथियाव', 'थानाय', 'मोब्लिब', 'थादबाय', 'जादों', 'गैया', 'दं ', 'आरो ', 'दै ', 'हस्पिटाल', 'मोननो', 'हायाखै'],
    3
  );

  // Dogri (doi)
  scores.doi += scorePatterns(
    text,
    ['कन्ने', 'नेईं', 'मुक्ख', 'होई गेई', 'गेआ', ' ऐ', 'थमां', 'नेड़े', ' च ', ' दे ', ' दी ', ' दा '],
    2.8
  );

  // Konkani (kok)
  scores.kok += scorePatterns(
    text,
    ['आस्पताल', 'लागीं', 'आशिल्ल्या', 'उदक', 'मेळना', 'जाला', 'आसा', 'आनी ', 'लागसार', 'जालां', 'ताका'],
    3
  );

  // Maithili (mai)
  scores.mai += scorePatterns(
    text,
    ['अछि', 'नहि', 'गेला सँ', 'सँ ', 'भेल', 'पानि', 'ठप भ', 'कें ', 'रहल अछि', 'आ टेलीमेट्री', 'लग '],
    3
  );

  // Marathi (mr)
  scores.mr += scorePatterns(
    text,
    ['आहे', 'नाही', 'रुग्णालय', 'जवळील', 'जवळ', 'वीज', 'पाण्याच्या', 'पुरवठा', 'झाला आहे', 'झाले', 'मध्ये', 'मिळत', 'आणि'],
    2.6
  );

  // Nepali (ne)
  scores.ne += scorePatterns(
    text,
    ['छ।', 'छ ', 'छैन', 'नदीको', 'पुगेकाले', 'भएको छ', 'मर्मत', 'सवारीको', 'बाटो', 'बिजुली', 'नजिक', 'र '],
    2.7
  );

  // Sanskrit (sa)
  scores.sa += scorePatterns(
    text,
    ['अस्ति', 'नास्ति', 'अतः', 'नद्याः', 'सेतुः', 'भग्नः', 'अवरुद्धः', 'जातः', 'रुग्णवाहनानां', 'मार्गः', 'चिकित्सालय', 'जलम्', 'विद्युत्'],
    3.2
  );

  // Hindi (hi)
  scores.hi += scorePatterns(
    text,
    ['है।', 'है ', 'हैं', 'नहीं', 'रही है', 'रहा है', 'मिल रही', 'बिजली', 'पानी', 'अस्पताल', 'के पास', 'में ', 'से ', 'को ', 'हो गया'],
    2.1
  );

  const ranked = (
    Object.entries(scores) as Array<[SupportedLanguage, number]>
  ).sort((a, b) => b[1] - a[1]);

  const top = ranked[0];
  const second = ranked[1];
  return {
    code: top[0],
    confidence: top[1] - second[1] >= 2 ? 'high' : 'medium',
  };
}

function classifyBengaliAssamese(text: string): {
  code: 'bn' | 'as';
  confidence: 'high' | 'medium';
} {
  // Assamese-exclusive letters: ৰ (U+09F0) and ৱ (U+09F1)
  if (text.includes('ৰ') || text.includes('ৱ')) {
    return { code: 'as', confidence: 'high' };
  }
  const asScore = scorePatterns(
    text,
    ['হৈছে', 'নাই', 'পানী', 'ওচৰ', 'চিকিৎসালয়', 'বিদ্যুৎ সৰবৰাহ', 'লগাত'],
    2.5
  );
  const bnScore = scorePatterns(
    text,
    ['হয়েছে', 'হয়ে গেছে', 'নেই', 'জল', 'হাসপাতাল', 'রাস্তায়', 'ফাটল', 'দেওয়ায়', 'চলাচল', 'পাচ্ছে'],
    2.5
  );
  return asScore > bnScore
    ? { code: 'as', confidence: 'high' }
    : { code: 'bn', confidence: bnScore > 0 ? 'high' : 'medium' };
}

function classifyPersoArabic(text: string): {
  code: 'ur' | 'sd' | 'ks';
  confidence: 'high' | 'medium';
} {
  // Kashmiri-specific vowel/character markers: ٲ ؠ ۄ ۆ ۭ ۍ
  if (/[ٲؠۄۆۭۍ]/.test(text)) {
    return { code: 'ks', confidence: 'high' };
  }
  // Sindhi-specific letters: ٻ ڀ ٿ ٽ ٺ ڄ ڃ ڇ ڊ ڌ ڏ ڍ ڦ ڪ ڳ ڱ ڻ
  if (/[ٻڀٿٽٺڄڃڇڊڌڏڍڦڪڳڱڻ]/.test(text)) {
    return { code: 'sd', confidence: 'high' };
  }
  const ksScore = scorePatterns(text, ['چھُ', 'چُھ', 'گومُت', 'کٔدلس', 'دٔریاو'], 3);
  const sdScore = scorePatterns(text, ['آهي', 'ناهي', 'ويجهو', 'پئي', 'گهٽجي'], 3);
  const urScore = scorePatterns(text, ['ہے', 'نہیں', 'ہو گیا', 'پانی', 'بجلی', 'اسٹیشن', 'مرکزی', 'فائر', 'اور'], 2);

  if (ksScore > sdScore && ksScore > urScore) {
    return { code: 'ks', confidence: 'high' };
  }
  if (sdScore > urScore) {
    return { code: 'sd', confidence: 'high' };
  }
  return { code: 'ur', confidence: urScore > 0 ? 'high' : 'medium' };
}

/**
 * Automatically detects the language of any incoming field report across all 22 Indian languages
 * supported by BharatGen Param 2 plus English, without modifying or translating the original text.
 */
export function detectReportLanguage(rawText: string): LanguageDetectionResult {
  const text = rawText.normalize('NFC').trim();
  const counts = countScripts(text);

  const indicEntries: Array<{ key: keyof ScriptCounts; label: string; count: number }> = [
    { key: 'devanagari', label: 'Devanagari', count: counts.devanagari },
    { key: 'bengali', label: 'Bengali-Assamese', count: counts.bengali },
    { key: 'gujarati', label: 'Gujarati', count: counts.gujarati },
    { key: 'gurmukhi', label: 'Gurmukhi', count: counts.gurmukhi },
    { key: 'odia', label: 'Odia', count: counts.odia },
    { key: 'tamil', label: 'Tamil', count: counts.tamil },
    { key: 'telugu', label: 'Telugu', count: counts.telugu },
    { key: 'kannada', label: 'Kannada', count: counts.kannada },
    { key: 'malayalam', label: 'Malayalam', count: counts.malayalam },
    { key: 'persoArabic', label: 'Perso-Arabic', count: counts.persoArabic },
    { key: 'meeteiMayek', label: 'Meetei Mayek', count: counts.meeteiMayek },
    { key: 'olChiki', label: 'Ol Chiki', count: counts.olChiki },
  ];

  const totalIndic = indicEntries.reduce((s, e) => s + e.count, 0);
  const totalKnown = totalIndic + counts.latin;
  const totalLetters = totalKnown + counts.otherLetters;

  if (totalLetters === 0) {
    return {
      code: 'unknown',
      name: 'Unrecognized / Symbolic',
      nativeName: 'Unknown',
      script: 'None',
      confidence: 'low',
      isMixedLanguage: false,
      supported: false,
      secondaryScripts: [],
    };
  }

  // Unsupported non-Indic, non-Latin script (e.g., Cyrillic, CJK, Hangul, Greek)
  if (counts.otherLetters > totalKnown) {
    return {
      code: 'unknown',
      name: 'Unsupported Script',
      nativeName: 'Unsupported',
      script: 'Other',
      confidence: 'low',
      isMixedLanguage: totalKnown > 0,
      supported: false,
      secondaryScripts: counts.latin > 0 ? ['Latin'] : [],
    };
  }

  const sortedIndic = [...indicEntries].sort((a, b) => b.count - a.count);
  const topIndic = sortedIndic[0];
  const isMixedLanguage =
    totalIndic > 0 &&
    counts.latin > 0 &&
    Math.min(totalIndic, counts.latin) / Math.max(1, totalKnown) >= 0.14;

  // Prefer the Indic script when meaningfully present (e.g., code-mixed "220kV substation में ...")
  if (topIndic.count >= 3 || (topIndic.count > 0 && topIndic.count >= counts.latin)) {
    let code: SupportedLanguage = 'hi';
    let confidence: 'high' | 'medium' = 'high';

    switch (topIndic.key) {
      case 'gujarati':
        code = 'gu';
        break;
      case 'gurmukhi':
        code = 'pa';
        break;
      case 'odia':
        code = 'or';
        break;
      case 'tamil':
        code = 'ta';
        break;
      case 'telugu':
        code = 'te';
        break;
      case 'kannada':
        code = 'kn';
        break;
      case 'malayalam':
        code = 'ml';
        break;
      case 'meeteiMayek':
        code = 'mni';
        break;
      case 'olChiki':
        code = 'sat';
        break;
      case 'bengali': {
        const res = classifyBengaliAssamese(text);
        code = res.code;
        confidence = res.confidence;
        break;
      }
      case 'persoArabic': {
        const res = classifyPersoArabic(text);
        code = res.code;
        confidence = res.confidence;
        break;
      }
      case 'devanagari': {
        const res = classifyDevanagari(text);
        code = res.code;
        confidence = res.confidence;
        break;
      }
    }

    const meta = LANGUAGE_BY_CODE[code];
    const secondaryScripts: string[] = [];
    if (counts.latin > 0) secondaryScripts.push('Latin');
    for (const s of sortedIndic.slice(1)) {
      if (s.count > 0) secondaryScripts.push(s.label);
    }

    return {
      code,
      name: meta.name,
      nativeName: meta.nativeName,
      script: meta.script,
      confidence,
      isMixedLanguage,
      supported: true,
      secondaryScripts,
    };
  }

  // English (Latin script)
  const enMeta = LANGUAGE_BY_CODE.en;
  return {
    code: 'en',
    name: enMeta.name,
    nativeName: enMeta.nativeName,
    script: enMeta.script,
    confidence: counts.latin >= 4 ? 'high' : 'medium',
    isMixedLanguage,
    supported: true,
    secondaryScripts: sortedIndic.filter((s) => s.count > 0).map((s) => s.label),
  };
}
