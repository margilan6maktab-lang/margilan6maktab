// Default multilingual content, UI strings, social links, and seed records
// UZ uses the updated Uzbek Latin alphabet (O‘->Ö, G‘->Ğ, Sh->Ş, Ch->Ç per Law O‘RQ-1184)
(function (global) {
  'use strict';

  const DEFAULT_PASSWORD_HASH = global.SchoolUtils.sha256('rentgen2026');
  const DEFAULT_HERO_BG = 'assets/images/hero-school.jpg';
  const DEFAULT_ABOUT_BG = 'assets/images/hero-school.jpg';

  const UI_STRINGS = {
    uz: {
      langLabel: "Özbekça",
      navHome: "Boş sahifa",
      navNews: "Yangiliklar va Tadbirlar",
      navTeachers: "Öqituvçilar jamoasi",
      navGallery: "Fotogalereya",
      navContact: "Aloqa va Manzil",
      officialChannels: "Rasmiy sahifalarimiz:",
      heroBtnNews: "Yangiliklarni köriş",
      heroBtnTeachers: "Ustozlar jamoasi",
      heroBtnContact: "Maktab bilan aloqa",
      latestNewsTitle: "Sönggi yangiliklar va tadbirlar",
      latestNewsSub: "Maktabimiz hayotidagi muhim voqealar va “Kelajak soati” darslaridan lavhalar",
      viewAllNews: "Barça yangiliklar",
      readMore: "Batafsil",
      allCategories: "Barçasi",
      catDaily: "Kunlik tadbir",
      catFuture: "Kelajak soati",
      catAnnouncement: "E’lon",
      catNews: "Yangilik",
      catMessage: "Xabar",
      photosCount: "ta rasm",
      hasVideo: "Video lavha",
      noNewsFound: "Uşbu ruknda hozirça yangiliklar mavjud emas.",
      teachersSearchPlaceholder: "Öqituvçi ismi yoki fani böyiça qidiriş...",
      allSubjects: "Barça fanlar",
      teachersCountLabel: "ta ustoz",
      teachersPrivacyNotice: "Öqituvçilar haqida faqat oçiq kasbiy ma’lumotlar (F.I.Ş. va mutaxassislik fani) körsatiladi.",
      teachersHiddenNotice: "Öqituvçilar jamoasi röyxati hozirda ma’muriyat tomonidan vaqtinça yaşirilgan.",
      noTeachersFound: "Qidiruv böyiça öqituvçilar topilmadi.",
      galleryAllAlbums: "Barça albomlar",
      galleryEmpty: "Fotogalereyada hozirça rasmlar mavjud emas.",
      contactTitle: "Aloqa va Manzil",
      contactInfoTitle: "Boğlaniş ma’lumotlari",
      addressLabel: "Manzil",
      phoneLabel: "Telefon",
      emailLabel: "Elektron poçta",
      hoursLabel: "İş vaqti",
      socialJoinTitle: "Rasmiy ijtimoiy tarmoqlar",
      socialJoinDesc: "Maktab hayotidagi barça yangiliklar va e’lonlarni rasmiy sahifalarimizda kuzatib boring.",
      openMapBtn: "Xaritada oçiş",
      mapCardTitle: "Marğilon şahar, 6-maktab joylaşuvi",
      closeModal: "Yopiş",
      sharePost: "Ushbu postni ulashish",
      copyLink: "Havolani nusxalash",
      shareBtn: "Ulashish",
      linkCopied: "Havola nusxalandi",
      linkCopyFailed: "Nusxalab bo'lmadi",
      videoLabel: "Video lavha",
      adminLink: "Admin panel",
      aboutHighlightsTitle: "Nima uçun 6-maktab?"
    },
    ru: {
      langLabel: "Русский",
      navHome: "Главная",
      navNews: "Новости и события",
      navTeachers: "Педагогический состав",
      navGallery: "Фотогалерея",
      navContact: "Контакты и адрес",
      officialChannels: "Официальные страницы:",
      heroBtnNews: "Смотреть новости",
      heroBtnTeachers: "Наши учителя",
      heroBtnContact: "Связаться со школой",
      latestNewsTitle: "Последние новости и мероприятия",
      latestNewsSub: "Важные события из жизни школы и фоторепортажи с уроков «Час будущего»",
      viewAllNews: "Все новости",
      readMore: "Подробнее",
      allCategories: "Все",
      catDaily: "Мероприятие дня",
      catFuture: "Час будущего",
      catAnnouncement: "Объявление",
      catNews: "Новость",
      catMessage: "Сообщение",
      photosCount: "фото",
      hasVideo: "Видео",
      noNewsFound: "В данной рубрике пока нет публикаций.",
      teachersSearchPlaceholder: "Поиск по имени учителя или предмету...",
      allSubjects: "Все предметы",
      teachersCountLabel: "педагогов",
      teachersPrivacyNotice: "На сайте отображаются только открытые сведения о педагогах (Ф.И.О. и преподаваемый предмет).",
      teachersHiddenNotice: "Список педагогического состава временно скрыт администрацией.",
      noTeachersFound: "По вашему запросу учителя не найдены.",
      galleryAllAlbums: "Все альбомы",
      galleryEmpty: "В фотогалерее пока нет фотографий.",
      contactTitle: "Контакты и адрес",
      contactInfoTitle: "Контактная информация",
      addressLabel: "Адрес",
      phoneLabel: "Телефон",
      emailLabel: "Электронная почта",
      hoursLabel: "Режим работы",
      socialJoinTitle: "Официальные социальные сети",
      socialJoinDesc: "Следите за всеми новостями, мероприятиями и объявлениями школы на наших официальных каналах.",
      openMapBtn: "Открыть на карте",
      mapCardTitle: "Расположение школы № 6, г. Маргилан",
      closeModal: "Закрыть",
      sharePost: "?????????? ???? ???????????",
      copyLink: "??????????? ??????",
      shareBtn: "??????????",
      linkCopied: "?????? ???????????",
      linkCopyFailed: "?? ??????? ???????????",
      videoLabel: "Видеоматериал",
      adminLink: "Админ-панель",
      aboutHighlightsTitle: "Почему школа № 6?"
    },
    en: {
      langLabel: "English",
      navHome: "Home",
      navNews: "News & Events",
      navTeachers: "Teaching Staff",
      navGallery: "Photo Gallery",
      navContact: "Contact & Location",
      officialChannels: "Official Channels:",
      heroBtnNews: "Explore News",
      heroBtnTeachers: "Meet Our Teachers",
      heroBtnContact: "Contact Us",
      latestNewsTitle: "Latest News & School Events",
      latestNewsSub: "Highlights from daily school life and “Hour of the Future” open lessons",
      viewAllNews: "All News",
      readMore: "Read more",
      allCategories: "All",
      catDaily: "Daily Event",
      catFuture: "Hour of the Future",
      catAnnouncement: "Announcement",
      catNews: "News",
      catMessage: "Message",
      photosCount: "photos",
      hasVideo: "Video",
      noNewsFound: "There are no publications in this category yet.",
      teachersSearchPlaceholder: "Search by teacher name or subject...",
      allSubjects: "All subjects",
      teachersCountLabel: "teachers",
      teachersPrivacyNotice: "Only public professional details (Full Name and Subject) are displayed on this website.",
      teachersHiddenNotice: "The teaching staff directory is currently hidden by the administration.",
      noTeachersFound: "No teachers matched your search.",
      galleryAllAlbums: "All Albums",
      galleryEmpty: "There are no photos in the gallery yet.",
      contactTitle: "Contact & Location",
      contactInfoTitle: "Contact Information",
      addressLabel: "Address",
      phoneLabel: "Phone",
      emailLabel: "Email",
      hoursLabel: "Working Hours",
      socialJoinTitle: "Official Social Networks",
      socialJoinDesc: "Follow all school news, announcements, and events through our official social media pages.",
      openMapBtn: "Open in Maps",
      mapCardTitle: "Location of School No. 6, Margilan",
      closeModal: "Close",
      sharePost: "Share this post",
      copyLink: "Copy link",
      shareBtn: "Share",
      linkCopied: "Link copied",
      linkCopyFailed: "Could not copy link",
      videoLabel: "Video Clip",
      adminLink: "Admin Panel",
      aboutHighlightsTitle: "Why School No. 6?"
    },
    de: {
      langLabel: "Deutsch",
      navHome: "Startseite",
      navNews: "Neuigkeiten & Veranstaltungen",
      navTeachers: "Lehrerkollegium",
      navGallery: "Fotogalerie",
      navContact: "Kontakt & Lage",
      officialChannels: "Offizielle Kanäle:",
      heroBtnNews: "Neuigkeiten ansehen",
      heroBtnTeachers: "Unsere Lehrkräfte",
      heroBtnContact: "Schule kontaktieren",
      latestNewsTitle: "Aktuelle Neuigkeiten & Schulveranstaltungen",
      latestNewsSub: "Highlights aus dem Schulleben und offene „Stunde der Zukunft“-Unterrichte",
      viewAllNews: "Alle Neuigkeiten",
      readMore: "Weiterlesen",
      allCategories: "Alle",
      catDaily: "Tagesveranstaltung",
      catFuture: "Stunde der Zukunft",
      catAnnouncement: "Bekanntmachung",
      catNews: "Neuigkeit",
      catMessage: "Nachricht",
      photosCount: "Fotos",
      hasVideo: "Video",
      noNewsFound: "In dieser Rubrik gibt es noch keine Beiträge.",
      teachersSearchPlaceholder: "Nach Lehrername oder Fach suchen…",
      allSubjects: "Alle Fächer",
      teachersCountLabel: "Lehrkräfte",
      teachersPrivacyNotice: "Auf dieser Website werden nur öffentliche Berufsangaben (Name und Lehrfach) angezeigt.",
      teachersHiddenNotice: "Das Lehrerverzeichnis wurde von der Schulleitung vorübergehend ausgeblendet.",
      noTeachersFound: "Keine Lehrkräfte für Ihre Suche gefunden.",
      galleryAllAlbums: "Alle Alben",
      galleryEmpty: "In der Fotogalerie gibt es noch keine Bilder.",
      contactTitle: "Kontakt & Lage",
      contactInfoTitle: "Kontaktinformationen",
      addressLabel: "Adresse",
      phoneLabel: "Telefon",
      emailLabel: "E-Mail",
      hoursLabel: "Öffnungszeiten",
      socialJoinTitle: "Offizielle soziale Netzwerke",
      socialJoinDesc: "Verfolgen Sie alle Schulneuigkeiten, Ankündigungen und Veranstaltungen auf unseren offiziellen Social-Media-Seiten.",
      openMapBtn: "In Karten öffnen",
      mapCardTitle: "Lage der Schule Nr. 6, Margilan",
      closeModal: "Schließen",
      sharePost: "Diesen Beitrag teilen",
      copyLink: "Link kopieren",
      shareBtn: "Teilen",
      linkCopied: "Link kopiert",
      linkCopyFailed: "Link konnte nicht kopiert werden",
      videoLabel: "Videoclip",
      adminLink: "Administrationsbereich",
      aboutHighlightsTitle: "Warum Schule Nr. 6?"
    }
  };

  function createDefaultTexts() {
    return {
      schoolShortName: {
        uz: "6-maktab • V.K. Rentgen",
        ru: "Школа № 6 • В.К. Рентген",
        en: "School No. 6 • W.C. Röntgen",
        de: "Schule Nr. 6 • W.C. Röntgen"
      },
      schoolFullName: {
        uz: "Marğilon şahar nemis tiliga ixtisoslaşgan “Vilgelm Konrad Rentgen” nomidagi 6-davlat umumta’lim maktabi",
        ru: "Маргиланская государственная общеобразовательная школа № 6 имени Вильгельма Конрада Рентгена со специализацией по немецкому языку",
        en: "Margilan State General Secondary School No. 6 named after Wilhelm Conrad Röntgen (Specialized in German Language)",
        de: "Staatliche Allgemeinbildende Schule Nr. 6 Margilan, benannt nach Wilhelm Conrad Röntgen (Schwerpunkt Deutsche Sprache)"
      },
      heroBadge: {
        uz: "RASMIY VEB-SAHIFA • MARĞILON ŞAHAR",
        ru: "ОФИЦИАЛЬНЫЙ ВЕБ-САЙТ • ГОРОД МАРГИЛАН",
        en: "OFFICIAL WEBSITE • MARGILAN CITY",
        de: "OFFIZIELLE WEBSITE • STADT MARGILAN"
      },
      heroTitle: {
        uz: "Bilim, tarbiya va nemis tili mukammalligi maskani",
        ru: "Центр качественного образования, воспитания и углублённого изучения немецкого языка",
        en: "A Center of Excellence in Education, Values, and German Language Studies",
        de: "Ein Zentrum für exzellente Bildung, Werte und Deutschsprachstudien"
      },
      heroSubtitle: {
        uz: "“Vilgelm Konrad Rentgen” nomidagi 6-davlat umumta’lim maktabi — zamonaviy ta’lim standartlari, kuçli ustozlar jamoasi va kelajak yetakçilarini tarbiyalovçi ilm dargohi.",
        ru: "Государственная школа № 6 имени В. К. Рентгена — современные стандарты обучения, опытный педагогический коллектив и подготовка будущих лидеров.",
        en: "State School No. 6 named after W. C. Röntgen — modern educational standards, dedicated faculty, and nurturing future leaders.",
        de: "Staatliche Schule Nr. 6, benannt nach W. C. Röntgen — moderne Bildungsstandards, engagiertes Lehrpersonal und Förderung zukünftiger Führungspersönlichkeiten."
      },
      motto: {
        uz: "Ilm — taraqqiyot poydevori, til — dunyoga oçilgan eşik!",
        ru: "Знания — основа прогресса, язык — окно в мир!",
        en: "Knowledge is the foundation of progress; language is a window to the world!",
        de: "Wissen ist der Grundstein des Fortschritts; Sprache ist ein Fenster zur Welt!"
      },
      aboutTitle: {
        uz: "Maktabimiz haqida",
        ru: "О нашей школе",
        en: "About Our School",
        de: "Über unsere Schule"
      },
      aboutDesc: {
        uz: "Marğilon şahridagi nemis tiliga ixtisoslaşgan 6-davlat umumta’lim maktabi köp yillik boy tajriba va zamonaviy pedagogik yondaşuvlarni uyğunlaştiradi. Öquvçilarimiz nafaqat nemis va xorijiy tillarni çuqur özlaştirişadi, balki aniq fanlar, IT va ma’naviy-ma’rifiy yönalişlarda ham yuqori natijalarga erişib kelmoqdalar.",
        ru: "Государственная общеобразовательная школа № 6 города Маргилана со специализацией по немецкому языку сочетает богатые традиции и современные методики обучения. Наши ученики углублённо изучают немецкий язык, точные науки и достигают высоких результатов на олимпиадах.",
        en: "State Secondary School No. 6 in Margilan, specialized in the German language, combines rich academic traditions with modern teaching methods. Students gain strong proficiency in German, STEM disciplines, and achieve top results in regional and national olympiads.",
        de: "Die Staatliche Allgemeinbildende Schule Nr. 6 in Margilan, mit Schwerpunkt Deutsche Sprache, verbindet reiche Bildungstraditionen mit modernen Lehrmethoden. Schülerinnen und Schüler erlangen solide Deutschkenntnisse, exzellente MINT-Kompetenzen und erzielen Spitzenergebnisse bei Olympiaden."
      },
      aboutBadgeText: {
        uz: "Marğilon şahar nemis tiliga ixtisoslaşgan “Vilgelm Konrad Rentgen” nomidagi 6-davlat umumta’lim maktabi",
        ru: "Маргиланская государственная общеобразовательная школа № 6 имени Вильгельма Конрада Рентгена со специализацией по немецкому языку",
        en: "Margilan State General Secondary School No. 6 named after Wilhelm Conrad Röntgen (Specialized in German Language)",
        de: "Staatliche Allgemeinbildende Schule Nr. 6 Margilan, benannt nach Wilhelm Conrad Röntgen (Schwerpunkt Deutsche Sprache)"
      },
      stat1Value: { uz: "1 280+", ru: "1 280+", en: "1,280+", de: "1 280+" },
      stat1Label: { uz: "Bilimdon öquvçilar", ru: "Учеников в школе", en: "Active Students", de: "Aktive Schüler" },
      stat2Value: { uz: "75+", ru: "75+", en: "75+", de: "75+" },
      stat2Label: { uz: "Tajribali ustozlar", ru: "Опытных педагогов", en: "Qualified Teachers", de: "Qualifizierte Lehrkräfte" },
      stat3Value: { uz: "Nemis tili", ru: "Немецкий", en: "German", de: "Deutsch" },
      stat3Label: { uz: "Çuqurlaştirilgan fan", ru: "Профильный язык", en: "Specialized Track", de: "Schwerpunktfach" },
      stat4Value: { uz: "60+ yil", ru: "60+ лет", en: "60+ yrs", de: "60+ Jahre" },
      stat4Label: { uz: "Şonli ta’lim tarixi", ru: "Славная история", en: "Educational Heritage", de: "Bildungstradition" },
      address: {
        uz: "Farğona viloyati, Marğilon şahri, Markaziy köça, 6-maktab binosi",
        ru: "Ферганская область, г. Маргилан, здание школы № 6",
        en: "School No. 6 Building, Margilan City, Fergana Region, Uzbekistan",
        de: "Gebäude der Schule Nr. 6, Stadt Margilan, Region Fergana, Usbekistan"
      },
      phone: {
        uz: "+998 (73) 253-00-06",
        ru: "+998 (73) 253-00-06",
        en: "+998 (73) 253-00-06",
        de: "+998 (73) 253-00-06"
      },
      email: {
        uz: "info@margilon6maktab.uz",
        ru: "info@margilon6maktab.uz",
        en: "info@margilon6maktab.uz",
        de: "info@margilon6maktab.uz"
      },
      workHours: {
        uz: "Duşanba – Şanba: 08:00 – 17:30",
        ru: "Понедельник – Суббота: 08:00 – 17:30",
        en: "Monday – Saturday: 08:00 – 17:30",
        de: "Montag – Samstag: 08:00 – 17:30"
      },
      footerDesc: {
        uz: "Marğilon şahar nemis tiliga ixtisoslaşgan “Vilgelm Konrad Rentgen” nomidagi 6-davlat umumta’lim maktabining rasmiy veb-sahifasi.",
        ru: "Официальный веб-сайт Маргиланской государственной общеобразовательной школы № 6 имени В. К. Рентгена.",
        en: "Official website of Margilan State Secondary School No. 6 named after Wilhelm Conrad Röntgen.",
        de: "Offizielle Website der Staatlichen Allgemeinbildenden Schule Nr. 6 Margilan, benannt nach Wilhelm Conrad Röntgen."
      },
      footerCopyright: {
        uz: "© 2026 Marğilon şahar 6-davlat umumta’lim maktabi. Barça huquqlar himoyalangan.",
        ru: "© 2026 Школа № 6 г. Маргилан. Все права защищены.",
        en: "© 2026 Margilan State School No. 6. All rights reserved.",
        de: "© 2026 Staatliche Schule Nr. 6 Margilan. Alle Rechte vorbehalten."
      }
    };
  }

  function createDefaultSocials() {
    return [
      { id: 'telegram', name: 'Telegram', url: 'https://t.me/margilon6maktab', enabled: true },
      { id: 'instagram', name: 'Instagram', url: 'https://instagram.com/margilon6maktab', enabled: true },
      { id: 'youtube', name: 'YouTube', url: 'https://youtube.com/@margilon6maktab', enabled: true },
      { id: 'facebook', name: 'Facebook', url: 'https://facebook.com/margilon6maktab', enabled: true },
      { id: 'threads', name: 'Threads', url: 'https://threads.net/@margilon6maktab', enabled: true }
    ];
  }

  function createDefaultNews() {
    return [
      {
        id: 'news_kelajak_soati_1',
        category: 'Kelajak soati',
        date: '2026-11-27',
        createdAt: '2026-11-27T13:05:00.000Z',
        images: [
          'assets/images/gallery/3.jpg',
          'assets/images/gallery/4.jpg',
          'assets/images/gallery/5.jpg',
          'assets/images/gallery/6.jpg'
        ],
        videoUrl: '',
        videoData: '',
        title: {
          uz: '“Kelajak soati” darsi: Prezidentimizning nabirasiga maktubi asosida oçiq ma’naviyat soati',
          ru: 'Урок «Час будущего»: открытый урок духовности по письму Президента своей внучке',
          en: '“Hour of the Future” Lesson: Open Civic & Inspiration Session Based on the President’s Letter',
          de: '„Stunde der Zukunft“-Unterricht: Offene Bildungsstunde basierend auf dem Brief des Präsidenten an seine Enkelin'
        },
        content: {
          uz: '27-noyabr kuni maktabimizning boşlanğiç va yuqori sinflarida “Kelajak soati” loyihasi doirasida Özbekiston Respublikasi Prezidenti Ş.M. Mirziyoyevning nabirasiga yöllagan ibratli maktubi mazmun-mohiyatiga bağişlangan ma’naviy-ma’rifiy dars maşğulotlari yuqori saviyada taşkil etildi.\n\nDars davomida ustozlarimiz öquvçilarga Vatanga muhabbat, ilmga çanqoqlik, halollik va buyuk ajdodlarimizga munosib avlod böliş mas’uliyati haqida hayotiy misollar bilan sözlab berdilar. Öquvçilar öz orzulari va kelajak rejalari bilan örtoqlaşdilar.',
          ru: '27 ноября в рамках проекта «Час будущего» в нашей школе прошли содержательные открытые занятия, посвящённые вдохновляющему письму Президента Республики Узбекистан Ш. М. Мирзиёева своей внучке.\n\nВо время урока педагоги обсудили с учащимися важность любви к Родине, стремления к знаниям, честности и ответственности перед будущим. Школьники активно делились своими мечтами и целями в учёбе.',
          en: 'On November 27, as part of the “Hour of the Future” initiative, meaningful open lessons were held at our school dedicated to the inspiring letter from the President of the Republic of Uzbekistan, Sh. M. Mirziyoyev, to his granddaughter.\n\nDuring the session, teachers spoke with students about patriotism, dedication to learning, integrity, and striving for excellence. Students actively shared their aspirations and future academic goals.',
          de: 'Am 27. November fanden im Rahmen der Initiative „Stunde der Zukunft“ an unserer Schule inhaltsreiche offene Unterrichtsstunden statt, die dem inspirierenden Brief des Präsidenten der Republik Usbekistan, Sh. M. Mirziyoyev, an seine Enkelin gewidmet waren.\n\nWährend der Lerneinheit sprachen die Lehrkräfte mit den Schülerinnen und Schülern über Vaterlandsliebe, Wissbegierde, Rechtschaffenheit und das Streben nach Exzellenz. Die Lernenden tauschten aktiv ihre Träume und Zukunftspläne aus.'
        }
      },
      {
        id: 'news_german_week_2',
        category: 'Kunlik tadbir',
        date: '2026-11-24',
        createdAt: '2026-11-24T10:00:00.000Z',
        images: ['assets/images/hero-school.jpg', 'assets/images/gallery/1.jpg'],
        videoUrl: '',
        videoData: '',
        title: {
          uz: 'Nemis tili haftaligi: “Vilgelm Konrad Rentgen merosi va zamonaviy ilm-fan”',
          ru: 'Неделя немецкого языка: «Наследие Вильгельма Конрада Рентгена и современная наука»',
          en: 'German Language Week: “The Legacy of Wilhelm Conrad Röntgen and Modern Science”',
          de: 'Deutsche Sprachwoche: „Das Erbe von Wilhelm Conrad Röntgen und die moderne Wissenschaft“'
        },
        content: {
          uz: 'Maktabimizda an’anaviy tarzda ötkaziladigan Nemis tili fan haftaligi doirasida yuqori sinf öquvçilari örtasida nemis tilida ilmiy-ijodiy taqdimotlar tanlovi bölib ötdi.\n\nİştirokçilar buyuk nemis fizigi Vilgelm Konrad Rentgenning kaşfiyotlari, nemis adabiyoti va madaniyati böyiça öz bilimlarini namoyiş etdilar. Ğolib öquvçilar faxriy yorliqlar bilan taqdirlandilar.',
          ru: 'В рамках традиционной Недели немецкого языка в нашей школе состоялся конкурс научно-творческих презентаций на немецком языке среди старшеклассников.\n\nУчастники представили доклады об открытиях великого немецкого физика Вильгельма Конрада Рентгена, немецкой литературе и культуре. Победители были награждены почётными грамотами.',
          en: 'As part of our traditional German Language Week, senior students competed in a creative and scientific presentation contest delivered in German.\n\nParticipants showcased projects on the discoveries of great German physicist Wilhelm Conrad Röntgen, as well as German literature and culture. Winners received certificates of achievement.',
          de: 'Im Rahmen unserer traditionellen Deutschen Sprachwoche fand an unserer Schule ein Wettbewerb für wissenschaftlich-kreative Präsentationen in deutscher Sprache unter den Schülern der oberen Klassen statt.\n\nDie Teilnehmenden präsentierten ihr Wissen über die Entdeckungen des großen deutschen Physikers Wilhelm Conrad Röntgen sowie über deutsche Literatur und Kultur. Die Gewinner wurden mit Ehrenurkunden ausgezeichnet.'
        }
      },
      {
        id: 'news_admission_3',
        category: 'E’lon',
        date: '2026-11-20',
        createdAt: '2026-11-20T09:00:00.000Z',
        images: ['assets/images/gallery/2.jpg'],
        videoUrl: '',
        videoData: '',
        title: {
          uz: 'Ota-onalar va öquvçilar diqqatiga: Qişki fan olimpiadalariga tayyorgarlik tögaraklari',
          ru: 'Вниманию родителей и учащихся: кружки подготовки к зимним предметным олимпиадам',
          en: 'Announcement for Parents & Students: Winter Academic Olympiad Prep Clubs',
          de: 'Zur Aufmerksamkeit von Eltern und Schülern: Vorbereitungskurse für die Winter-Facholympiaden'
        },
        content: {
          uz: 'Maktabimizda nemis tili (A1–B2 daraja), matematika, fizika va ona tili fanlaridan qöşimça tayyorgarlik maşğulotlari jadvali yangilandi.\n\nBarça iqtidorli öquvçilar darsdan söng belgilangan kabinetlarda fan ustozlari rahbarligida bepul maşğulotlarga qatnaşişlari mumkin.',
          ru: 'В нашей школе обновлён график дополнительных занятий по немецкому языку (уровни A1–B2), математике, физике и родному языку.\n\nВсе заинтересованные учащиеся могут бесплатно посещать консультации под руководством опытных педагогов после основных уроков.',
          en: 'Our school has updated the schedule for extracurricular preparation clubs in German (A1–B2 levels), Mathematics, Physics, and Native Language.\n\nAll interested students are welcome to attend free afternoon mentoring sessions led by subject teachers.',
          de: 'An unserer Schule wurde der Stundenplan für zusätzliche Vorbereitungskurse in Deutsch (Stufen A1–B2), Mathematik, Physik und Muttersprache aktualisiert.\n\nAlle begabten Schülerinnen und Schüler können nach dem Unterricht unter Anleitung von Fachlehrern kostenlos an den Förderstunden in den ausgewiesenen Räumen teilnehmen.'
        }
      }
    ];
  }

  function createDefaultTeachers() {
    return [
      {
        id: 'tch_1',
        fullName: 'Karimova Dilfuza Muxtorovna',
        subject: 'Nemis tili',
        phone: '+998 90 123-45-01',
        address: 'Marğilon ş., Navoiy köçasi, 14-uy',
        photo: '',
        visible: true
      },
      {
        id: 'tch_2',
        fullName: 'Tojaliyev Şuxratillo Rahmatjon öğli',
        subject: 'Özbek (Davlat) tili',
        phone: '+998 90 123-45-02',
        address: 'Marğilon ş., Turkiston köçasi, 8-uy',
        photo: '',
        visible: true
      },
      {
        id: 'tch_3',
        fullName: 'Yevtuşkin Andrey Konstantinoviç',
        subject: 'Fizika va matematika',
        phone: '+998 90 123-45-03',
        address: 'Marğilon ş., Mustaqillik köçasi, 22-uy',
        photo: '',
        visible: true
      },
      {
        id: 'tch_4',
        fullName: 'Yunusova Vasilaxon Şaribjonovna',
        subject: 'Boşlanğiç ta’lim',
        phone: '+998 90 123-45-04',
        address: 'Marğilon ş., Al-Farğoniy köçasi, 5-uy',
        photo: '',
        visible: true
      },
      {
        id: 'tch_5',
        fullName: 'Azizov Elmurod Abdubannaboviç',
        subject: 'Informatika va AT',
        phone: '+998 90 123-45-05',
        address: 'Marğilon ş., Bobur köçasi, 19-uy',
        photo: '',
        visible: true
      },
      {
        id: 'tch_6',
        fullName: 'Akbarova Barnoxon Djafarxon qizi',
        subject: 'Nemis tili',
        phone: '+998 90 123-45-06',
        address: 'Marğilon ş., Yaşil boğ MFY, 31-uy',
        photo: '',
        visible: true
      }
    ];
  }

  function createDefaultGallery() {
    return [
      {
        id: 'gal_1',
        album: 'Maktab binosi',
        src: 'assets/images/hero-school.jpg',
        date: '2026-11-15',
        title: {
          uz: '6-maktabning asosiy kiriş qismi',
          ru: 'Главный вход школы № 6',
          en: 'Main entrance of School No. 6',
          de: 'Haupteingang der Schule Nr. 6'
        }
      },
      {
        id: 'gal_2',
        album: 'Kelajak soati',
        src: 'assets/images/gallery/3.jpg',
        date: '2026-11-27',
        title: {
          uz: 'Boşlanğiç sinfda “Kelajak soati” darsi',
          ru: 'Урок «Час будущего» в начальном классе',
          en: '“Hour of the Future” session in primary class',
          de: '„Stunde der Zukunft“-Unterricht in der Grundschulklasse'
        }
      },
      {
        id: 'gal_3',
        album: 'Kelajak soati',
        src: 'assets/images/gallery/1.jpg',
        date: '2026-11-27',
        title: {
          uz: 'Öquvçilarning ma’naviy-ma’rifiy çiqişi',
          ru: 'Выступление учащихся на открытом уроке',
          en: 'Student presentation during the open lesson',
          de: 'Auftritt der Schülerinnen und Schüler in der Bildungsstunde'
        }
      },
      {
        id: 'gal_4',
        album: 'Dars jarayoni',
        src: 'assets/images/gallery/5.jpg',
        date: '2026-11-27',
        title: {
          uz: 'Ustozlar va öquvçilar muloqoti',
          ru: 'Живое общение педагогов и учеников',
          en: 'Interactive discussion between teachers and pupils',
          de: 'Lebhafter Dialog zwischen Lehrkräften und Schülern'
        }
      },
      {
        id: 'gal_5',
        album: 'Dars jarayoni',
        src: 'assets/images/gallery/6.jpg',
        date: '2026-11-27',
        title: {
          uz: 'Faol va bilimga çanqoq öquvçilarimiz',
          ru: 'Наши активные и любознательные ученики',
          en: 'Our active and curious students in class',
          de: 'Unsere aktiven und wissbegierigen Schüler im Unterricht'
        }
      },
      {
        id: 'gal_6',
        album: 'Maktab hayoti',
        src: 'assets/images/gallery/2.jpg',
        date: '2026-11-27',
        title: {
          uz: 'Zamonaviy jihozlangan öquv xonasi',
          ru: 'Уютный и оснащённый учебный кабинет',
          en: 'Well-equipped classroom environment',
          de: 'Modern ausgestatteter Unterrichtsraum'
        }
      }
    ];
  }

  function createDefaultAnalytics() {
    return {
      daily: {},
      monthly: {},
      yearly: {},
      sections: {
        daily: {},
        monthly: {},
        yearly: {}
      }
    };
  }

  function createDefaultState() {
    return {
      version: 2,
      settings: {
        showTeachersSection: true,
        adminUsername: 'admin',
        adminPasswordHash: DEFAULT_PASSWORD_HASH,
        heroBgImage: DEFAULT_HERO_BG,
        aboutBgImage: DEFAULT_ABOUT_BG
      },
      texts: createDefaultTexts(),
      socials: createDefaultSocials(),
      news: createDefaultNews(),
      teachers: createDefaultTeachers(),
      gallery: createDefaultGallery(),
      analytics: createDefaultAnalytics()
    };
  }

  global.SchoolDefaults = {
    DEFAULT_HERO_BG,
    DEFAULT_ABOUT_BG,
    UI_STRINGS,
    createDefaultTexts,
    createDefaultSocials,
    createDefaultNews,
    createDefaultTeachers,
    createDefaultGallery,
    createDefaultAnalytics,
    createDefaultState
  };
})(window);
