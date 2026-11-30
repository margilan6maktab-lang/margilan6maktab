// Literary, culturally accurate Uzbek -> Russian & English translator
// Includes updated Uzbek alphabet support (Ö, Ğ, Ş, Ç), cultural/school pre-masking,
// case-aware Russian/English post-processing, and zero-tolerance terminology guardrails.
(function (global) {
  'use strict';

  function toStandardUzbekForTranslation(text) {
    if (!text) return '';
    return String(text)
      .replace(/Ö/g, 'O‘')
      .replace(/ö/g, 'o‘')
      .replace(/Ğ/g, 'G‘')
      .replace(/ğ/g, 'g‘')
      .replace(/Ş/g, 'Sh')
      .replace(/ş/g, 'sh')
      .replace(/Ç/g, 'Ch')
      .replace(/ç/g, 'ch');
  }

  function toNewUzbekAlphabet(text) {
    if (!text) return '';
    return String(text)
      .replace(/O[‘'ʼʻ]/g, 'Ö')
      .replace(/o[‘'ʼʻ]/g, 'ö')
      .replace(/G[‘'ʼʻ]/g, 'Ğ')
      .replace(/g[‘'ʼʻ]/g, 'ğ')
      .replace(/SH/g, 'Ş')
      .replace(/Sh/g, 'Ş')
      .replace(/sh/g, 'ş')
      .replace(/CH/g, 'Ç')
      .replace(/Ch/g, 'Ç')
      .replace(/ch/g, 'ç');
  }

  function normalizeUzbekApostrophes(text) {
    if (!text) return '';
    return toStandardUzbekForTranslation(text)
      .replace(/o['`ʼʻ]/gi, (m) => (m[0] === 'O' ? 'O‘' : 'o‘'))
      .replace(/g['`ʼʻ]/gi, (m) => (m[0] === 'G' ? 'G‘' : 'g‘'))
      .replace(/['`ʼ]/g, '’');
  }

  // Only mask proper names & culturally/ideologically sensitive Uzbek terms that translation engines
  // misinterpret via English pivot (e.g. adras -> address, do‘ppi -> cap, milliylik -> nationalism).
  // Do NOT mask city/school nouns so Google Translate can decline Russian grammatical cases naturally.
  const PRE_MASK_RULES = [
    {
      pattern: /Vilgelm Konrad Rentgen/gi,
      ru: 'Вильгельм Конрад Рентген',
      en: 'Wilhelm Conrad Röntgen',
      de: 'Wilhelm Conrad Röntgen'
    },
    {
      pattern: /Kelajak soati/gi,
      ru: 'Час будущего',
      en: 'Hour of the Future',
      de: 'Stunde der Zukunft'
    },
    {
      pattern: /milliylik\s+(?:shukuhi|ruhi)/gi,
      ru: 'дух национальных традиций',
      en: 'spirit of our national identity',
      de: 'Geist der nationalen Identität'
    },
    {
      pattern: /milliyligimiz|milliylik\w*/gi,
      ru: 'национальная самобытность',
      en: 'national identity',
      de: 'nationale Identität'
    },
    {
      pattern: /adras\s+va\s+atlas\s+matolarida/gi,
      ru: 'тканях адраса и атласа',
      en: 'adras and atlas fabrics',
      de: 'Adras- und Atlas-Stoffen'
    },
    {
      pattern: /\badras\b/gi,
      ru: 'адраса',
      en: 'adras',
      de: 'Adras'
    },
    {
      pattern: /\batlas(?=\s+(?:mato|va|libos|ko[‘'ʼ`]ylak|matolar))/gi,
      ru: 'атласа',
      en: 'atlas',
      de: 'Atlas'
    },
    {
      pattern: /do[‘'ʼ`]ppilarimizning/gi,
      ru: 'наших тюбетеек',
      en: 'of our traditional doppi',
      de: 'unserer traditionellen Doppi-Mützen'
    },
    {
      pattern: /do[‘'ʼ`]ppilar\w*/gi,
      ru: 'тюбетеек',
      en: 'traditional doppi',
      de: 'traditionelle Doppi-Mützen'
    },
    {
      pattern: /do[‘'ʼ`]ppi\w*/gi,
      ru: 'тюбетейки',
      en: 'traditional doppi',
      de: 'traditionelle Doppi-Mütze'
    },
    {
      pattern: /sinf\s+rahbarlari\w*/gi,
      ru: 'классные руководители',
      en: 'homeroom teachers',
      de: 'Klassenlehrer'
    },
    {
      pattern: /sinf\s+rahbari\w*/gi,
      ru: 'классный руководитель',
      en: 'homeroom teacher',
      de: 'Klassenlehrer'
    },
    {
      pattern: /maktab\s+maslahatchisi\w*/gi,
      ru: 'школьный консультант',
      en: 'school counselor',
      de: 'Schulberater'
    },
    {
      pattern: /ko[‘'ʼ`]tarinki\s+kayfiyat/gi,
      ru: 'приподнятое настроение',
      en: 'high spirits',
      de: 'gehobene Stimmung'
    }
  ];

  // Static school domain glossary for offline fallback
  const DOMAIN_GLOSSARY = [
    {
      uz: /Vilgelm Konrad Rentgen/gi,
      ru: 'Вильгельм Конрад Рентген',
      en: 'Wilhelm Conrad Röntgen',
      de: 'Wilhelm Conrad Röntgen'
    },
    {
      uz: /Kelajak soati/gi,
      ru: 'Час будущего',
      en: 'Hour of the Future',
      de: 'Stunde der Zukunft'
    },
    {
      uz: /Marg[‘'ʼ`]ilon shahar|Marg[‘'ʼ`]ilon shahri/gi,
      ru: 'города Маргилана',
      en: 'Margilan city',
      de: 'Stadt Margilan'
    },
    {
      uz: /6-davlat umumta[’'ʼ`]lim maktabi|6-umumta[’'ʼ`]lim maktabi|6-maktab/gi,
      ru: 'государственной общеобразовательной школе № 6',
      en: 'State General Secondary School No. 6',
      de: 'Staatliche Allgemeinbildende Schule Nr. 6'
    },
    {
      uz: /nemis tiliga ixtisoslashgan/gi,
      ru: 'со специализацией по немецкому языку',
      en: 'specialized in the German language',
      de: 'mit Spezialisierung auf die deutsche Sprache'
    }
  ];

  const SUBJECT_MAP = [
    { match: /nemis/i, ru: 'Немецкий язык', en: 'German Language', de: 'Deutsch' },
    { match: /ingliz/i, ru: 'Английский язык', en: 'English Language', de: 'Englisch' },
    { match: /rus tili|русский/i, ru: 'Русский язык и литература', en: 'Russian Language & Literature', de: 'Russische Sprache & Literatur' },
    { match: /[oö][‘'ʼ`]?zbek.*tili|davlat tili|ona tili/i, ru: 'Узбекский язык и литература', en: 'Uzbek Language & Literature', de: 'Usbekische Sprache & Literatur' },
    { match: /matematika/i, ru: 'Математика', en: 'Mathematics', de: 'Mathematik' },
    { match: /fizika/i, ru: 'Физика', en: 'Physics', de: 'Physik' },
    { match: /kimyo/i, ru: 'Химия', en: 'Chemistry', de: 'Chemie' },
    { match: /biologiya/i, ru: 'Биология', en: 'Biology', de: 'Biologie' },
    { match: /informatika|axborot/i, ru: 'Информатика и ИТ', en: 'Computer Science & IT', de: 'Informatik & IT' },
    { match: /tarix/i, ru: 'История', en: 'History', de: 'Geschichte' },
    { match: /geografiya/i, ru: 'География', en: 'Geography', de: 'Geographie' },
    { match: /bo[şs]h?lang[‘'ʼ`]?i[çc]/i, ru: 'Начальное образование', en: 'Primary Education', de: 'Grundschulbildung' },
    { match: /jismoniy/i, ru: 'Физическая культура', en: 'Physical Education', de: 'Sport' },
    { match: /tasviriy|[çc]h?izma[çc]h?ilik/i, ru: 'Изобразительное искусство', en: 'Fine Arts', de: 'Bildende Kunst' },
    { match: /musiqa/i, ru: 'Музыка', en: 'Music', de: 'Musik' },
    { match: /texnologiya|mehnat/i, ru: 'Технология', en: 'Technology & Crafts', de: 'Technologie & Werken' },
    { match: /tarbiya|huquq/i, ru: 'Воспитание и право', en: 'Civic Education & Law', de: 'Sozialkunde & Recht' },
    { match: /psixolog/i, ru: 'Школьный психолог', en: 'School Psychologist', de: 'Schulpsychologe' },
    { match: /maslahat[çc]h?i/i, ru: 'Школьный консультант', en: 'School Counselor', de: 'Schulberater' },
    { match: /direktor|rahbar/i, ru: 'Администрация школы', en: 'School Administration', de: 'Schulleitung' },
    { match: /kutubxona/i, ru: 'Библиотекарь', en: 'Librarian', de: 'Bibliothekar' }
  ];

  const OFFLINE_PHRASES = [
    ['kelajak soati', 'урок «Час будущего»', '“Hour of the Future” lesson', 'Unterricht „Stunde der Zukunft“'],
    ['kunlik tadbir', 'ежедневное мероприятие', 'daily event', 'Tagesveranstaltung'],
    ['ochiq dars', 'открытый урок', 'open lesson', 'offene Unterrichtsstunde'],
    ['bayram tadbiri', 'праздничное мероприятие', 'festive event', 'Festveranstaltung'],
    ['ma’naviy-ma’rifiy', 'духовно-просветительский', 'spiritual and educational', 'geistig-aufklärerisch'],
    ['nemis tili', 'немецкий язык', 'German language', 'deutsche Sprache'],
    ['milliy libos', 'национальный костюм', 'national attire', 'nationale Tracht'],
    ['milliy g‘urur', 'национальная гордость', 'national pride', 'Nationalstolz'],
    ['milliy qadriyatlar', 'национальные ценности', 'national values', 'nationale Werte'],
    ['milliylik shukuhi', 'дух национальных традиций', 'spirit of our national identity', 'Geist nationaler Traditionen'],
    ['sinf rahbarlari', 'классные руководители', 'homeroom teachers', 'Klassenlehrer'],
    ['maktab maslahatchisi', 'школьный консультант', 'school counselor', 'Schulberater'],
    ['ko‘tarinki kayfiyat', 'приподнятое настроение', 'high spirits', 'gehobene Stimmung'],
    ['o‘quvchilar', 'учащиеся', 'students', 'Schülerinnen und Schüler'],
    ['o‘quvchi', 'ученик', 'student', 'Schüler'],
    ['o‘qituvchilar', 'учителя', 'teachers', 'Lehrerinnen und Lehrer'],
    ['ustozlar', 'педагоги', 'teachers', 'Pädagogen'],
    ['ota-onalar', 'родители', 'parents', 'Eltern'],
    ['maktabimizda', 'в нашей школе', 'at our school', 'an unserer Schule'],
    ['maktabimiz', 'наша школа', 'our school', 'unsere Schule'],
    ['maktab', 'школа', 'school', 'Schule'],
    ['dars', 'урок', 'lesson', 'Unterricht'],
    ['mashg‘ulot', 'занятие', 'session', 'Lerneinheit'],
    ['tanlov', 'конкурс', 'competition', 'Wettbewerb'],
    ['olimpiada', 'олимпиада', 'olympiad', 'Olympiade'],
    ['g‘olib', 'победитель', 'winner', 'Gewinner'],
    ['faxriy yorliq', 'почётная грамота', 'certificate of honor', 'Ehrenurkunde'],
    ['taqdirlandilar', 'были награждены', 'were awarded', 'wurden ausgezeichnet'],
    ['bo‘lib o‘tdi', 'состоялся', 'took place', 'fand statt'],
    ['tashkil etildi', 'было организовано', 'was organized', 'wurde organisiert'],
    ['o‘tkazildi', 'было проведено', 'was held', 'wurde durchgeführt'],
    ['diqqatiga', 'вниманию', 'attention of', 'zur Aufmerksamkeit von'],
    ['e’lon', 'объявление', 'announcement', 'Bekanntmachung'],
    ['yangilik', 'новость', 'news', 'Neuigkeit'],
    ['xabar', 'сообщение', 'message', 'Mitteilung'],
    ['tadbir', 'мероприятие', 'event', 'Veranstaltung'],
    ['sinf', 'класс', 'grade', 'Klasse'],
    ['bilim', 'знания', 'knowledge', 'Wissen'],
    ['ta’lim', 'образование', 'education', 'Bildung'],
    ['tarbiya', 'воспитание', 'upbringing', 'Erziehung'],
    ['vatan', 'Родина', 'Homeland', 'Heimat'],
    ['bayram', 'праздник', 'holiday', 'Fest'],
    ['musobaqa', 'соревнование', 'contest', 'Wettkampf'],
    ['ko‘rik', 'смотр', 'showcase', 'Schau'],
    ['axborot', 'информация', 'information', 'Information'],
    ['bepul', 'бесплатно', 'free of charge', 'kostenlos'],
    ['to‘garak', 'кружок', 'club', 'Arbeitsgemeinschaft'],
    ['jadval', 'расписание', 'schedule', 'Stundenplan'],
    ['bugun', 'сегодня', 'today', 'heute'],
    ['kuni', 'дня', 'on', 'am Tag'],
    ['bilan', 'с', 'with', 'mit'],
    ['uchun', 'для', 'for', 'für'],
    ['va', 'и', 'and', 'und'],
    ['hamda', 'а также', 'as well as', 'sowie'],
    ['doirasida', 'в рамках', 'within the framework of', 'im Rahmen von'],
    ['mavzusida', 'на тему', 'on the topic of', 'zum Thema'],
    ['haqida', 'о', 'about', 'über']
  ];

  function applyPostProcess(text, targetLang, uzSource = '') {
    if (!text) return '';
    // Strip zero-width spaces and normalize whitespace
    let out = String(text).replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const srcLower = normalizeUzbekApostrophes(uzSource).toLowerCase();
    const hasAdras = /\badras\b/.test(srcLower);
    const hasAtlas = /\batlas\b/.test(srcLower);
    const hasDoppi = /do[‘'ʼ`]ppi/.test(srcLower);
    const hasMaslahatchi = /maslahatchi/.test(srcLower) && !/psixolog/.test(srcLower);

    if (targetLang === 'ru') {
      out = out
        .replace(/Вильгельм Конрад Рентген/gi, 'Вильгельм Конрад Рентген')
        .replace(/Час будущего|Будущий час/gi, 'Час будущего')
        // Zero-tolerance anti-nationalism guardrails
        .replace(/дух\s+национализма/gi, 'дух национальных традиций')
        .replace(/национализма/gi, 'национальной самобытности')
        .replace(/национализму/gi, 'национальной самобытности')
        .replace(/национализмом/gi, 'национальной самобытностью')
        .replace(/национализме/gi, 'национальной самобытности')
        .replace(/национализм/gi, 'национальная самобытность')
        .replace(/националист(?:ическ\w+|ов|ы|ами|ам|ах)?/gi, 'национальных традиций')
        // School role & grammar guardrails
        .replace(/руководители\s+классов/gi, 'классные руководители')
        .replace(/руководителей\s+классов/gi, 'классных руководителей')
        .replace(/руководителям\s+классов/gi, 'классным руководителям')
        .replace(/руководителями\s+классов/gi, 'классными руководителями')
        .replace(/в\s+город\s+Маргилан\s+государственная\s+общеобразовательная\s+школа\s*№\s*6/gi, 'в государственной общеобразовательной школе № 6 города Маргилана')
        .replace(/это\s+не\s+просто\s+платье/gi, 'это не просто одежда')
        .replace(/хорошее\s+настроение\s+и\s+радость/gi, 'приподнятое настроение и радость')
        .replace(/вошел\s+в\s+классы\s+и\s+особо\s+отметил/gi, 'вошли в классы и особо отметили')
        // Clean spacing around emojis and punctuation
        .replace(/([✨🌟👕👗🎓🏫📌]+)\s*([А-ЯЁA-Z])/g, '$1 $2')
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/"([^"]+)"/g, '«$1»');

      if (hasMaslahatchi) {
        out = out
          .replace(/школьный\s+психолог/gi, 'школьный консультант')
          .replace(/школьного\s+психолога/gi, 'школьного консультанта');
      }
      if (hasAdras) {
        out = out
          .replace(/в\s+каждом\s+(?:адресе|платье)/gi, 'в каждой ткани адраса')
          .replace(/\bадрес(?:а|у|ом|е)?\b/gi, 'адраса');
      }
      if (hasAtlas) {
        out = out.replace(/атласной\s+ткани/gi, 'ткани атласа');
      }
      if (hasDoppi) {
        out = out
          .replace(/наших\s+(?:кепок|головных\s+уборов)/gi, 'наших тюбетеек')
          .replace(/\bкеп(?:ок|ки|ках|ками|ку|ка)\b/gi, 'тюбетеек');
      }
      out = out
        .replace(/в\s+каждой\s+ткани\s+адраса\s+и\s+тканях\s+адраса\s+и\s+атласа/gi, 'в каждой ткани адраса и атласа')
        .replace(/тканях\s+адраса\s+и\s+атласа/gi, 'тканях адраса и атласа')
        .replace(/в\s+каждой\s+ткани\s+адраса\s+и\s+атласа/gi, 'в каждой ткани адраса и атласа')
        .replace(/в\s+каждом\s+тканях\s+адраса\s+и\s+атласа/gi, 'в каждой ткани адраса и атласа');
    } else if (targetLang === 'en') {
      out = out
        .replace(/Wilhelm Conrad Roentgen|Wilhelm Conrad Rentgen/gi, 'Wilhelm Conrad Röntgen')
        .replace(/Future Hour|Hour of Future/gi, 'Hour of the Future')
        // Zero-tolerance anti-nationalism guardrails
        .replace(/the\s+spirit\s+of\s+nationalism/gi, 'the true spirit of our national identity')
        .replace(/\bnationalism\b/gi, 'national identity')
        .replace(/\bnationalistic\b/gi, 'cultural')
        .replace(/\bnationalist\b/gi, 'patriotic')
        // Grammar & natural phrasing guardrails
        .replace(/\bshined\b/gi, 'shone')
        .replace(/\bclass\s+leaders\b/gi, 'homeroom teachers')
        .replace(/\bclass\s+leader\b/gi, 'homeroom teacher')
        .replace(/\bgood\s+mood\b/gi, 'high spirits')
        .replace(/National dress is not (?:just|merely) a dress/gi, 'National attire is not merely clothing')
        .replace(/\bnot just a dress\b/gi, 'not merely clothing')
        .replace(/\bZ\.X\./g, 'Z.Kh.')
        .replace(/\b([A-Z])\.X\./g, '$1.Kh.')
        .replace(/([✨🌟👕👗🎓🏫📌]+)\s*([A-Z])/g, '$1 $2')
        .replace(/\s+([,.;:!?])/g, '$1');

      if (hasMaslahatchi) {
        out = out.replace(/\bschool\s+psychologist\b/gi, 'school counselor');
      }
      if (hasAdras) {
        out = out
          .replace(/\bevery\s+(?:address|dress)\b/gi, 'every adras')
          .replace(/\baddress\s+and\b/gi, 'adras and');
      }
      if (hasAtlas) {
        out = out.replace(/\bsatin\s+fabric(s)?\b/gi, 'atlas fabric$1');
      }
      if (hasDoppi) {
        out = out
          .replace(/\bof\s+our\s+(?:caps|hats)\b/gi, 'of our traditional doppi')
          .replace(/\bour\s+(?:caps|hats)\b/gi, 'our traditional doppi');
      }
    } else if (targetLang === 'de') {
      out = out
        .replace(/Wilhelm Conrad Roentgen|Wilhelm Conrad Rentgen/gi, 'Wilhelm Conrad Röntgen')
        .replace(/Stunde der Zukunft|Zukunftsstunde/gi, 'Stunde der Zukunft')
        .replace(/\bNationalismus\b/gi, 'nationale Identität')
        .replace(/\bnationalistische[nrs]?\b/gi, 'kulturelle')
        .replace(/\bKlassenleiter\b/gi, 'Klassenlehrer')
        .replace(/([✨🌟👕👗🎓🏫📌]+)\s*([A-ZÄÖÜ])/g, '$1 $2')
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/"([^"]+)"/g, '„$1“');

      if (hasMaslahatchi) {
        out = out.replace(/Schulpsychologe/gi, 'Schulberater');
      }
      if (hasAdras) {
        out = out.replace(/\bAdresse\b/gi, 'Adras-Stoff');
      }
      if (hasDoppi) {
        out = out.replace(/unsere(?:r)?\s+(?:Kappen|Mützen)/gi, 'unserer traditionellen Doppi');
      }
    }

    if (out.length > 0 && /^[a-zа-яёäöü]/i.test(out[0])) {
      out = out.charAt(0).toUpperCase() + out.slice(1);
    }
    return out;
  }

  function offlineTranslate(text, targetLang) {
    let working = normalizeUzbekApostrophes(text);
    DOMAIN_GLOSSARY.forEach((item) => {
      working = working.replace(item.uz, item[targetLang]);
    });

    const sortedPhrases = [...OFFLINE_PHRASES].sort((a, b) => b[0].length - a[0].length);
    const idx = targetLang === 'ru' ? 1 : (targetLang === 'de' ? 3 : 2);
    sortedPhrases.forEach((pair) => {
      const escaped = pair[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[\\s«"(])${escaped}(?=$|[\\s.,;:!?»")])`, 'gi');
      working = working.replace(re, (_, prefix) => prefix + pair[idx]);
    });

    return applyPostProcess(working, targetLang, text);
  }

  async function translateViaGoogleGtx(text, targetLang) {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=uz&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!Array.isArray(data) || !Array.isArray(data[0])) {
        throw new Error('Unexpected response');
      }
      return data[0].map((part) => (part && part[0] ? part[0] : '')).join('');
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  async function translateViaMyMemory(text, targetLang) {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=uz|${encodeURIComponent(targetLang)}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const translated = data && data.responseData && data.responseData.translatedText;
      if (!translated) throw new Error('Empty translation');
      return translated;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  async function translateParagraph(paragraph, targetLang) {
    const clean = normalizeUzbekApostrophes(paragraph).trim();
    if (!clean) return '';

    const tokens = [];
    let prepared = clean;
    PRE_MASK_RULES.forEach((rule, idx) => {
      prepared = prepared.replace(rule.pattern, () => {
        const key = `[[T_${idx}_${tokens.length}]]`;
        tokens.push({ key, value: rule[targetLang] });
        return key;
      });
    });

    if (targetLang === 'en') {
      prepared = prepared.replace(/\b([A-Z])\.X\./g, '$1.Kh.');
    }

    let translated = '';
    try {
      translated = await translateViaGoogleGtx(prepared, targetLang);
    } catch (_) {
      try {
        translated = await translateViaMyMemory(prepared, targetLang);
      } catch (__) {
        return offlineTranslate(clean, targetLang);
      }
    }

    tokens.forEach((tk) => {
      const escaped = tk.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, 'gi');
      translated = translated.replace(re, tk.value);
    });

    return applyPostProcess(translated, targetLang, clean);
  }

  async function translateText(uzText, targetLang) {
    if (!uzText || !String(uzText).trim()) return '';
    if (targetLang === 'uz') return String(uzText).trim();

    const paragraphs = String(uzText).split(/\n+/);
    const out = [];
    for (const p of paragraphs) {
      if (!p.trim()) continue;
      out.push(await translateParagraph(p, targetLang));
    }
    return out.join('\n\n');
  }

  async function translateAll(uzText) {
    const [ru, en, de] = await Promise.all([
      translateText(uzText, 'ru'),
      translateText(uzText, 'en'),
      translateText(uzText, 'de')
    ]);
    return { uz: String(uzText || '').trim(), ru, en, de };
  }

  function translateSubject(subjectUz, lang) {
    if (!subjectUz) return '';
    if (lang === 'uz') return subjectUz;
    const found = SUBJECT_MAP.find((item) => item.match.test(subjectUz));
    if (found) return found[lang];
    return offlineTranslate(subjectUz, lang);
  }

  global.SchoolTranslator = {
    translateText,
    translateAll,
    translateSubject,
    offlineTranslate,
    toNewUzbekAlphabet,
    toStandardUzbekForTranslation
  };
})(window);
