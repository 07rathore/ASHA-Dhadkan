/**
 * js/dictionary.js
 * Multilingual symptom dictionary (Hindi, Bhojpuri, Maithili, Hinglish),
 * Hindi/English spoken number word maps, confirmation phrases, and 5 sample patients.
 */
(function (root) {
  'use strict';

  /**
   * Canonical symptoms with local dialect synonyms.
   * Each entry maps rural Hindi, Bhojpuri, Maithili, and Hinglish phrases to a canonical key.
   */
  const SYMPTOM_DICTIONARY = [
    {
      id: 'chest_pain',
      labelHi: 'छाती में दर्द / भारीपन',
      labelEn: 'Chest pain or heaviness',
      isRedFlag: true,
      patterns: [
        'chhati mein dard',
        'chhati me dard',
        'chhati mein bharipan',
        'chhati me bharipan',
        'chhati bhari',
        'seene mein dard',
        'seene me dard',
        'seene mein bharipan',
        'seena bhari',
        'kareja mein dard',
        'kareja me dard',
        'chhaati dard',
        'chest pain',
        'chest heaviness',
        'छाती में दर्द',
        'छाती मे दर्द',
        'छाती में भारीपन',
        'छाती मे भारीपन',
        'छाती भारी',
        'सीने में दर्द',
        'सीने में भारीपन',
        'सीने में जलन',
        'सीना भारी',
        'करेजा में दर्द',
        'दिल में दर्द'
      ]
    },
    {
      id: 'breathlessness',
      labelHi: 'सांस फूलना',
      labelEn: 'Breathlessness',
      isRedFlag: true,
      patterns: [
        'saans phoolna',
        'saans phool rahi',
        'saans phul rahi',
        'saans phool',
        'sans phool',
        'saans lene mein dikkat',
        'saans lene me dikkat',
        'dam phoolna',
        'dam phool',
        'haafna',
        'breathless',
        'breathlessness',
        'shortness of breath',
        'सांस फूलना',
        'सांस फूल रही',
        'सांस फूल',
        'साँस फूलना',
        'साँस फूल रही',
        'साँस फूल',
        'सांस लेने में दिक्कत',
        'सांस लेने में तकलीफ',
        'दम फूलना',
        'दम फूल',
        'हांफना'
      ]
    },
    {
      id: 'dizziness',
      labelHi: 'चक्कर आना',
      labelEn: 'Dizziness',
      isRedFlag: false,
      patterns: [
        'chakkar',
        'chakar',
        'sir ghumna',
        'sir ghoom',
        'matha ghumna',
        'matha ghoom',
        'ghumni',
        'dizziness',
        'dizzy',
        'चक्कर',
        'चकर',
        'सिर घूमना',
        'सिर घूम',
        'माथा घूमना',
        'माथा घूम',
        'घूमनी'
      ]
    },
    {
      id: 'headache',
      labelHi: 'सिर दर्द',
      labelEn: 'Headache',
      isRedFlag: false,
      patterns: [
        'sir dard',
        'sar dard',
        'matha dard',
        'kapar dard',
        'kapar pirana',
        'headache',
        'सिर दर्द',
        'सर दर्द',
        'सिर में दर्द',
        'सर में दर्द',
        'माथा दर्द',
        'माथे में दर्द',
        'कपार दर्द',
        'कपार पीराना'
      ]
    },
    {
      id: 'blurred_vision',
      labelHi: 'आँखों में धुंधलापन',
      labelEn: 'Blurred vision',
      isRedFlag: false,
      patterns: [
        'aankh dhundhla',
        'ankh dhundhla',
        'dhundhla dikhna',
        'kam dikhna',
        'blurred vision',
        'आंख धुंधला',
        'आँख धुंधला',
        'धुंधला दिखना',
        'कम दिखना',
        'आँखों के आगे अंधेरा'
      ]
    },
    {
      id: 'swelling',
      labelHi: 'पैरों में सूजन',
      labelEn: 'Leg/feet swelling',
      isRedFlag: false,
      patterns: [
        'pair mein sujan',
        'pair me sujan',
        'pairo mein sujan',
        'sujan',
        'swelling',
        'पैर में सूजन',
        'पैरों में सूजन',
        'सूजन',
        'हाथ पैर फूलना'
      ]
    },
    {
      id: 'weakness',
      labelHi: 'कमज़ोरी / थकान',
      labelEn: 'Weakness / fatigue',
      isRedFlag: false,
      patterns: [
        'kamzori',
        'kamjori',
        'thakan',
        'weakness',
        'कमजोरी',
        'कमज़ोरी',
        'थकान'
      ]
    },
    {
      id: 'nausea',
      labelHi: 'उल्टी / जी मचलाना',
      labelEn: 'Nausea / vomiting',
      isRedFlag: false,
      patterns: [
        'ulti',
        'ji machlana',
        'vomiting',
        'nausea',
        'उल्टी',
        'जी मचलाना',
        'मिचली'
      ]
    },
    {
      id: 'sugar',
      labelHi: 'शुगर (मधुमेह)',
      labelEn: 'Blood sugar / diabetes mention',
      isRedFlag: false,
      patterns: [
        'sugar',
        'shugar',
        'madhumeh',
        'diabetes',
        'शुगर',
        'मधुमेह',
        'चीनी की बीमारी'
      ]
    },
    {
      id: 'newborn',
      labelHi: 'नवजात शिशु',
      labelEn: 'Newborn',
      isRedFlag: false,
      patterns: [
        'newborn', 'new born', 'navajat', 'navajaat', 'naya janma',
        'नवजात', 'नवजात शिशु', 'नया जन्मा बच्चा', 'नवजात बच्चा'
      ]
    },
    {
      id: 'fever',
      labelHi: 'बुखार',
      labelEn: 'Fever',
      isRedFlag: false,
      patterns: [
        'fever', 'bukhar', 'bukhār', 'jwar', 'ज्वर', 'बुखार', 'बुख़ार', 'ताप'
      ]
    },
    {
      id: 'not_feeding',
      labelHi: 'दूध / खाना नहीं पी रहा',
      labelEn: 'Not feeding',
      isRedFlag: false,
      patterns: [
        'not feeding', 'not taking feed', 'not drinking milk',
        'doodh nahi pee', 'dudh nahi pee', 'doodh na piye', 'dudh na piye',
        'doodh nahi pita', 'dudh nahi pita', 'feed nahi le',
        'दूध नहीं पी रहा', 'दूध नहीं पी रही', 'दूध नहीं पीता',
        'दूध नहीं पीती', 'दूध नहीं पीना', 'दूध नहीं पी पा रहा',
        'स्तनपान नहीं कर रहा', 'स्तनपान नहीं कर रही', 'दूध नहीं पी रहा है'
      ]
    },
    {
      id: 'bleeding',
      labelHi: 'खून बहना',
      labelEn: 'Bleeding',
      isRedFlag: true,
      patterns: [
        'bleeding', 'bleed ho', 'khoon aa raha', 'khun aa raha',
        'khoon beh', 'khun beh', 'blood loss',
        'खून बहना', 'खून बह रहा', 'खून आ रहा', 'खून आ रही',
        'रक्तस्राव', 'रक्त बहना', 'खून निकल रहा'
      ]
    },
    {
      id: 'seizure',
      labelHi: 'दौरा / झटका',
      labelEn: 'Seizure or convulsion',
      isRedFlag: true,
      patterns: [
        'seizure', 'convulsion', 'fits', 'fit aa', 'daura', 'dora', 'jhatka',
        'दौरा', 'दौरे', 'झटका', 'आक्षेप', 'मिर्गी का दौरा'
      ]
    },
    {
      id: 'unconscious',
      labelHi: 'बेहोशी',
      labelEn: 'Unconscious',
      isRedFlag: true,
      patterns: [
        'unconscious', 'behosh', 'hosh nahi', 'beshudh',
        'बेहोश', 'होश नहीं', 'बेसुध', 'होश में नहीं'
      ]
    },
    {
      id: 'pregnant',
      labelHi: 'गर्भवती (Pregnant)',
      labelEn: 'Pregnant',
      isRedFlag: false,
      patterns: [
        'pregnant',
        'garbhvati',
        'garbhavati',
        'hamila',
        'hamila hai',
        'pregnancy',
        'pet se',
        'प्रेग्नेंट',
        'गर्भ है',
        'गर्भवती',
        'गर्भवती है',
        'हमिला',
        'पेट से'
      ]
    }
  ];

  // Devanagari -> ASCII digits
  const DEVANAGARI_DIGITS = {
    '०': '0',
    '१': '1',
    '२': '2',
    '३': '3',
    '४': '4',
    '५': '5',
    '६': '6',
    '७': '7',
    '८': '8',
    '९': '9'
  };

  // Hindi number words 0-99 (Devanagari + Romanized variants)
  const HINDI_NUMBER_WORDS = {
    'शून्य': 0, 'shunya': 0, 'zero': 0,
    'एक': 1, 'ek': 1,
    'दो': 2, 'do': 2,
    'तीन': 3, 'teen': 3,
    'चार': 4, 'char': 4, 'chaar': 4,
    'पांच': 5, 'पाँच': 5, 'panch': 5, 'paanch': 5,
    'छह': 6, 'छः': 6, 'chhah': 6, 'chhe': 6, 'che': 6,
    'सात': 7, 'saat': 7, 'sat': 7,
    'आठ': 8, 'aath': 8, 'ath': 8,
    'नौ': 9, 'nau': 9,
    'दस': 10, 'das': 10,
    'ग्यारह': 11, 'gyarah': 11,
    'बारह': 12, 'barah': 12,
    'तेरह': 13, 'terah': 13,
    'चौदह': 14, 'chaudah': 14,
    'पंद्रह': 15, 'पन्द्रह': 15, 'pandrah': 15,
    'सोलह': 16, 'solah': 16,
    'सत्रह': 17, 'satrah': 17,
    'अठारह': 18, 'अट्ठारह': 18, 'atharah': 18,
    'उन्नीस': 19, 'unnis': 19, 'unees': 19,
    'बीस': 20, 'bees': 20, 'bis': 20,
    'इक्कीस': 21, 'ikkis': 21,
    'बाईस': 22, 'bais': 22, 'baees': 22,
    'तेईस': 23, 'teis': 23, 'teees': 23,
    'चौबीस': 24, 'chaubis': 24,
    'पच्चीस': 25, 'pachis': 25, 'pachchis': 25,
    'छब्बीस': 26, 'chhabbis': 26,
    'सत्ताईस': 27, 'sattais': 27,
    'अट्ठाईस': 28, 'atthais': 28,
    'उनतीस': 29, 'untis': 29,
    'तीस': 30, 'tees': 30, 'tis': 30,
    'इकतीस': 31, 'iktis': 31,
    'बत्तीस': 32, 'battis': 32,
    'तैंतीस': 33, 'taintis': 33,
    'चौंतीस': 34, 'chauntis': 34,
    'पैंतीस': 35, 'paintis': 35,
    'छत्तीस': 36, 'chhattis': 36,
    'सैंतीस': 37, 'saintis': 37,
    'अड़तीस': 38, 'adtis': 38,
    'उनतालीस': 39, 'untalis': 39,
    'चालीस': 40, 'chalis': 40, 'chaalis': 40,
    'इकतालीस': 41, 'iktalis': 41,
    'बयालीस': 42, 'bayalis': 42,
    'तैंतालीस': 43, 'taintalis': 43,
    'चवालीस': 44, 'chawalis': 44,
    'पैंतालीस': 45, 'paintalis': 45,
    'छियालीस': 46, 'chhiyalis': 46,
    'सैंतालीस': 47, 'saintalis': 47,
    'अड़तालीस': 48, 'adtalis': 48,
    'उनचास': 49, 'unchas': 49,
    'पचास': 50, 'pachas': 50, 'pachaas': 50,
    'इक्यावन': 51, 'ikyawan': 51,
    'बावन': 52, 'bawan': 52,
    'तिरेपन': 53, 'tirepan': 53, 'tirpan': 53,
    'चौवन': 54, 'chauwan': 54,
    'पचपन': 55, 'pachpan': 55,
    'छप्पन': 56, 'chhappan': 56,
    'सत्तावन': 57, 'sattawan': 57,
    'अट्ठावन': 58, 'atthawan': 58, 'athawan': 58,
    'उनसठ': 59, 'unsath': 59,
    'साठ': 60, 'saath': 60, 'sath': 60,
    'इकसठ': 61, 'iksath': 61,
    'बासठ': 62, 'basath': 62,
    'तिरसठ': 63, 'tirsath': 63,
    'चौंसठ': 64, 'chaunsath': 64,
    'पैंसठ': 65, 'painsath': 65,
    'छियासठ': 66, 'chhiyasath': 66,
    'सरसठ': 67, 'sarsath': 67,
    'अड़सठ': 68, 'adsath': 68,
    'उनहत्तर': 69, 'unhattar': 69,
    'सत्तर': 70, 'sattar': 70,
    'इकहत्तर': 71, 'ikhattar': 71,
    'बहत्तर': 72, 'bahattar': 72,
    'तिहत्तर': 73, 'tihattar': 73,
    'चौहत्तर': 74, 'chauhattar': 74,
    'पचहत्तर': 75, 'pachhattar': 75,
    'छिहत्तर': 76, 'chhihattar': 76,
    'सतहत्तर': 77, 'sathattar': 77,
    'अठहत्तर': 78, 'athhattar': 78,
    'उनासी': 79, 'unasi': 79,
    'अस्सी': 80, 'assi': 80, 'asee': 80,
    'इक्यासी': 81, 'ikyasi': 81,
    'बयासी': 82, 'bayasi': 82,
    'तिरासी': 83, 'tirasi': 83,
    'चौरासी': 84, 'chaurasi': 84,
    'पचासी': 85, 'pachasi': 85,
    'छियासी': 86, 'chhiyasi': 86,
    'सतासी': 87, 'satasi': 87,
    'अठासी': 88, 'athasi': 88,
    'नवासी': 89, 'nawasi': 89,
    'नब्बे': 90, 'nabbe': 90, 'nabve': 90,
    'इक्यानबे': 91, 'ikyanbe': 91,
    'बानवे': 92, 'banwe': 92, 'baanbe': 92,
    'तिरानबे': 93, 'tiranbe': 93,
    'चौरानबे': 94, 'chauranbe': 94,
    'पचानबे': 95, 'पचानवे': 95, 'pachanbe': 95, 'pachanwe': 95,
    'छियानबे': 96, 'chhiyanbe': 96,
    'सत्तानबे': 97, 'sattanbe': 97,
    'अट्ठानबे': 98, 'atthanbe': 98,
    'निन्यानबे': 99, 'ninyanbe': 99
  };

  const ENGLISH_SMALL = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
    sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19
  };

  const ENGLISH_TENS = {
    twenty: 20, thirty: 30, forty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90
  };

  const CONFIRM_PHRASES = [
    'haan', 'ha', 'han', 'haan ji', 'hanji', 'sahi hai', 'sahi',
    'theek hai', 'thik hai', 'yes', 'ok', 'confirm',
    'हाँ', 'हां', 'हाँ जी', 'सही है', 'सही', 'ठीक है', 'जी'
  ];

  const REJECT_PHRASES = [
    'nahi', 'nahin', 'na', 'galat', 'galat hai', 'dobara', 'phir se', 'no', 'cancel',
    'नहीं', 'ना', 'गलत', 'गलत है', 'दोबारा', 'फिर से', 'फिर बोलें'
  ];

  /**
   * Helper to compute ISO date string offset by N days from today.
   */
  function offsetDateISO(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  /**
   * 5 Pre-loaded sample patients for offline / mic-free demos.
   */
  function createSamplePatients() {
    return [
      {
        id: 'sample-1',
        name: 'कमला देवी (Kamla Devi)',
        age: 58,
        systolic: 160,
        diastolic: 100,
        symptoms: ['chest_pain', 'breathlessness'],
        riskLevel: 'high',
        riskMessage: 'खतरा ज़्यादा है। तुरंत PHC भेजें।',
        nextVisitDate: offsetDateISO(0), // Due today
        followupDone: false,
        synced: false, // Shows "ऑफ़लाइन सेव" badge
        createdAt: offsetDateISO(-1)
      },
      {
        id: 'sample-2',
        name: 'रामू यादव (Ramu Yadav)',
        age: 54,
        systolic: 146,
        diastolic: 92,
        symptoms: ['dizziness', 'headache'],
        riskLevel: 'medium',
        riskMessage: 'खतरा मध्यम है। 3 दिन में फिर जाँच करें।',
        nextVisitDate: offsetDateISO(-1), // Overdue by 1 day
        followupDone: false,
        synced: true,
        createdAt: offsetDateISO(-4)
      },
      {
        id: 'sample-3',
        name: 'सुनीता देवी (Sunita Devi)',
        age: 34,
        systolic: 120,
        diastolic: 80,
        symptoms: ['headache'],
        riskLevel: 'low',
        riskMessage: 'खतरा कम है। 7 दिन बाद दोबारा देखें।',
        nextVisitDate: offsetDateISO(5),
        followupDone: false,
        synced: true,
        createdAt: offsetDateISO(-2)
      },
      {
        id: 'sample-4',
        name: 'भूषण महतो (Bhushan Mahto)',
        age: 63,
        systolic: 174,
        diastolic: 106,
        symptoms: ['breathlessness', 'swelling'],
        riskLevel: 'high',
        riskMessage: 'खतरा ज़्यादा है। तुरंत PHC भेजें।',
        nextVisitDate: offsetDateISO(1),
        followupDone: false,
        synced: false,
        createdAt: offsetDateISO(0)
      },
      {
        id: 'sample-5',
        name: 'फूलवती कुमारी (Phoolwati Kumari)',
        age: 29,
        systolic: 142,
        diastolic: 92,
        symptoms: ['pregnant', 'dizziness'],
        riskLevel: 'high',
        riskMessage: 'खतरा ज़्यादा है। तुरंत PHC भेजें।',
        nextVisitDate: offsetDateISO(0), // Due today
        followupDone: false,
        synced: true,
        createdAt: offsetDateISO(-3)
      }
    ];
  }

  const api = {
    SYMPTOM_DICTIONARY,
    DEVANAGARI_DIGITS,
    HINDI_NUMBER_WORDS,
    ENGLISH_SMALL,
    ENGLISH_TENS,
    CONFIRM_PHRASES,
    REJECT_PHRASES,
    createSamplePatients,
    offsetDateISO
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.AshaDictionary = api;
})(typeof window !== 'undefined' ? window : globalThis);
