// Public Official School Portal Renderer & Interactive Controller
(function (global) {
  'use strict';

  const { escapeHtml, formatDate, getYouTubeEmbedUrl } = global.SchoolUtils;
  const { icon } = global.SchoolIcons;
  const { UI_STRINGS } = global.SchoolDefaults;
  const { translateSubject } = global.SchoolTranslator;
  const Storage = global.SchoolStorage;

  const PublicApp = {
    route: 'home',
    lang: 'uz',
    newsFilter: 'all',
    teacherSearch: '',
    teacherSubject: 'all',
    galleryAlbum: 'all',
    lightboxItems: [],
    lightboxIndex: 0,
    mobileOpen: false,

    async mount(rootEl) {
      this.root = rootEl;
      this.lang = Storage.getLang();
      await Storage.init();
      this.syncRouteFromHash();
      this.applyPostDeepLinkRoute();
      this.trackCurrentRoute(true);
      global.addEventListener('hashchange', () => {
        this.syncRouteFromHash();
        this.trackCurrentRoute(false);
        this.render();
      });
      Storage.subscribe(() => this.render());
      this.render();
    },

    applyPostDeepLinkRoute() {
      try {
        const params = new URLSearchParams(global.location.search || '');
        const postId = params.get('post');
        if (postId) this.route = 'news';
      } catch (_) {}
    },

    async trackCurrentRoute(isInitial) {
      try {
        const dayKey = Storage.getLocalDateKeys
          ? Storage.getLocalDateKeys().dayKey
          : new Date().toISOString().slice(0, 10);
        let isNewVisit = false;
        if (isInitial) {
          const prev = global.localStorage.getItem('rentgen6_visit_day');
          isNewVisit = prev !== dayKey;
          try { global.localStorage.setItem('rentgen6_visit_day', dayKey); } catch (_) {}
        }
        if (Storage.trackAnalytics) {
          await Storage.trackAnalytics(this.route || 'home', isNewVisit);
        }
      } catch (_) {
        // analytics must not break public site
      }
    },

    syncRouteFromHash() {
      const h = (global.location.hash || '').replace(/^#\/?/, '').trim();
      if (['home', 'news', 'teachers', 'gallery', 'contact'].includes(h)) {
        this.route = h;
      } else if (!h) {
        this.route = 'home';
      }
    },

    navigate(route) {
      this.route = route;
      this.mobileOpen = false;
      global.location.hash = route === 'home' ? '#home' : `#${route}`;
      this.render();
      global.scrollTo({ top: 0, behavior: 'smooth' });
    },

    setLang(lang) {
      this.lang = lang;
      Storage.setLang(lang);
      document.documentElement.lang = lang;
      this.render();
    },

    t(key) {
      const dict = UI_STRINGS[this.lang] || UI_STRINGS.uz;
      return dict[key] || UI_STRINGS.uz[key] || key;
    },

    txt(key) {
      const state = Storage.getState();
      const entry = state.texts && state.texts[key];
      if (!entry) return '';
      return entry[this.lang] || entry.de || entry.uz || entry.ru || entry.en || '';
    },

    localized(obj) {
      if (!obj) return '';
      if (typeof obj === 'string') return obj;
      return obj[this.lang] || obj.de || obj.uz || obj.ru || obj.en || '';
    },

    categoryLabel(cat, post = null) {
      if (post && post.categoryLabels) {
        const lbl = this.localized(post.categoryLabels);
        if (lbl) return lbl;
      }
      switch (cat) {
        case 'Kunlik tadbir': return this.t('catDaily');
        case 'Kelajak soati': return this.t('catFuture');
        case 'E’lon':
        case "E'lon": return this.t('catAnnouncement');
        case 'Yangilik': return this.t('catNews');
        case 'Xabar': return this.t('catMessage');
        default: return cat;
      }
    },

    categoryClass(cat) {
      if (cat === 'Kelajak soati') return 'future';
      if (cat === 'E’lon' || cat === "E'lon") return 'announcement';
      return '';
    },

    renderSocialPills(socials) {
      return socials
        .filter((s) => s.enabled !== false && s.url)
        .map(
          (s) => `
          <a class="social-pill" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(s.name)}">
            ${icon(s.id)}
            <span>${escapeHtml(s.name)}</span>
          </a>`
        )
        .join('');
    },

    renderHeader(state) {
      const navItems = [
        { id: 'home', label: this.t('navHome') },
        { id: 'news', label: this.t('navNews') },
        { id: 'teachers', label: this.t('navTeachers') },
        { id: 'gallery', label: this.t('navGallery') },
        { id: 'contact', label: this.t('navContact') }
      ];

      return `
        <div class="topbar">
          <div class="container topbar-inner">
            <div class="topbar-meta">
              <span class="topbar-meta-item">${icon('phone')} ${escapeHtml(this.txt('phone'))}</span>
              <span class="topbar-meta-item">${icon('mapPin')} ${escapeHtml(this.txt('address'))}</span>
            </div>
            <div class="topbar-socials">
              <span class="topbar-socials-label">${escapeHtml(this.t('officialChannels'))}</span>
              ${this.renderSocialPills(state.socials || [])}
            </div>
          </div>
        </div>
        <header class="site-header">
          <div class="container header-inner">
            <a href="#home" class="brand" data-nav="home">
              <img src="assets/images/school-logo.jpg" alt="6-maktab logotipi" class="brand-logo" />
              <div class="brand-text">
                <span class="brand-title">${escapeHtml(this.txt('schoolShortName'))}</span>
                <span class="brand-sub">${escapeHtml(this.txt('heroBadge'))}</span>
              </div>
            </a>

            <nav class="nav-links" aria-label="Main navigation">
              ${navItems
                .map(
                  (item) => `
                <a href="#${item.id}" class="nav-link ${this.route === item.id ? 'active' : ''}" data-nav="${item.id}">
                  ${escapeHtml(item.label)}
                </a>`
                )
                .join('')}
            </nav>

            <div class="header-actions">
              <div class="lang-switcher" role="group" aria-label="Language switcher">
                <button type="button" class="lang-btn ${this.lang === 'uz' ? 'active' : ''}" data-lang="uz">UZ</button>
                <button type="button" class="lang-btn ${this.lang === 'ru' ? 'active' : ''}" data-lang="ru">RU</button>
                <button type="button" class="lang-btn ${this.lang === 'en' ? 'active' : ''}" data-lang="en">EN</button>
                <button type="button" class="lang-btn ${this.lang === 'de' ? 'active' : ''}" data-lang="de">DE</button>
              </div>
              <button type="button" class="mobile-menu-btn" id="mobileMenuToggle" aria-label="Menu">
                ${icon(this.mobileOpen ? 'close' : 'menu')}
              </button>
            </div>
          </div>
          <div class="mobile-drawer ${this.mobileOpen ? 'open' : ''}">
            ${navItems
              .map(
                (item) => `
              <a href="#${item.id}" class="nav-link ${this.route === item.id ? 'active' : ''}" data-nav="${item.id}">
                ${escapeHtml(item.label)}
              </a>`
              )
              .join('')}
          </div>
        </header>
      `;
    },

    renderNewsCard(post) {
      const cover = (post.images && post.images[0]) || 'assets/images/hero-school.jpg';
      const imgCount = post.images ? post.images.length : 0;
      const hasVideo = Boolean(post.videoUrl || post.videoData);
      const title = this.localized(post.title);
      const content = this.localized(post.content);

      return `
        <article class="news-card" data-open-news="${escapeHtml(post.id)}">
          <div class="news-thumb">
            <img src="${escapeHtml(cover)}" alt="${escapeHtml(title)}" loading="lazy" />
            <div class="news-badges">
              <span class="cat-badge ${this.categoryClass(post.category)}">${escapeHtml(this.categoryLabel(post.category, post))}</span>
              <div style="display:flex;gap:6px;">
                ${imgCount > 1 ? `<span class="media-count-badge">${icon('image')} ${imgCount} ${escapeHtml(this.t('photosCount'))}</span>` : ''}
                ${hasVideo ? `<span class="media-count-badge">${icon('video')} ${escapeHtml(this.t('hasVideo'))}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="news-body">
            <div class="news-date">${icon('calendar')} ${escapeHtml(formatDate(post.date, this.lang))}</div>
            <h3 class="news-title">${escapeHtml(title)}</h3>
            <p class="news-excerpt">${escapeHtml(content)}</p>
            <div class="news-footer">
              <span>${escapeHtml(this.t('readMore'))}</span>
              ${icon('arrowRight')}
            </div>
          </div>
        </article>
      `;
    },

    renderHome(state) {
      const sortedNews = [...(state.news || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const latestNews = sortedNews.slice(0, 3);
      const heroBg = (state.settings && state.settings.heroBgImage) || 'assets/images/hero-school.jpg';
      const heroBgCss = String(heroBg).replace(/'/g, '%27');
      const aboutBg = (state.settings && state.settings.aboutBgImage) || 'assets/images/hero-school.jpg';
      const crestText = this.txt('aboutBadgeText') || this.txt('schoolFullName');

      return `
        <section class="hero">
          <div class="hero-bg" style="background-image: url('${escapeHtml(heroBgCss)}');"></div>
          <div class="hero-overlay"></div>
          <div class="container hero-content">
            <div class="hero-badge">${icon('graduation')} <span>${escapeHtml(this.txt('heroBadge'))}</span></div>
            <p class="hero-school-name">${escapeHtml(this.txt('schoolFullName'))}</p>
            <h1 class="hero-title">${escapeHtml(this.txt('heroTitle'))}</h1>
            <p class="hero-subtitle">${escapeHtml(this.txt('heroSubtitle'))}</p>
            <div class="hero-actions">
              <button type="button" class="btn btn-primary" data-nav="news">${icon('newspaper')} ${escapeHtml(this.t('heroBtnNews'))}</button>
              <button type="button" class="btn btn-glass" data-nav="teachers">${icon('users')} ${escapeHtml(this.t('heroBtnTeachers'))}</button>
              <button type="button" class="btn btn-glass" data-nav="contact">${icon('mapPin')} ${escapeHtml(this.t('heroBtnContact'))}</button>
            </div>
          </div>
        </section>

        <div class="container stats-strip-wrap">
          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-value">${escapeHtml(this.txt('stat1Value'))}</div>
              <div class="stat-label">${escapeHtml(this.txt('stat1Label'))}</div>
            </div>
            <div class="stat-card">
              <div class="stat-value">${escapeHtml(this.txt('stat2Value'))}</div>
              <div class="stat-label">${escapeHtml(this.txt('stat2Label'))}</div>
            </div>
            <div class="stat-card">
              <div class="stat-value">${escapeHtml(this.txt('stat3Value'))}</div>
              <div class="stat-label">${escapeHtml(this.txt('stat3Label'))}</div>
            </div>
            <div class="stat-card">
              <div class="stat-value">${escapeHtml(this.txt('stat4Value'))}</div>
              <div class="stat-label">${escapeHtml(this.txt('stat4Label'))}</div>
            </div>
          </div>
        </div>

        <section class="section" style="padding-top: 12px;">
          <div class="container about-grid">
            <div class="about-card">
              <h2 class="section-title">${escapeHtml(this.txt('aboutTitle'))}</h2>
              <p style="color: var(--slate-600); margin: 14px 0 0;">${escapeHtml(this.txt('aboutDesc'))}</p>
              <div class="motto-box">${escapeHtml(this.txt('motto'))}</div>
            </div>
            <div class="about-media">
              <img src="${escapeHtml(aboutBg)}" alt="School Building" />
              <div class="about-media-badge">
                <img src="assets/images/school-logo.jpg" alt="Crest" />
                <span>${escapeHtml(crestText)}</span>
              </div>
            </div>
          </div>
        </section>

        <section class="section" style="background: var(--white); border-top: 1px solid var(--slate-200); border-bottom: 1px solid var(--slate-200);">
          <div class="container">
            <div class="section-header">
              <div>
                <h2 class="section-title">${escapeHtml(this.t('latestNewsTitle'))}</h2>
                <p class="section-subtitle">${escapeHtml(this.t('latestNewsSub'))}</p>
              </div>
              <button type="button" class="btn btn-outline" data-nav="news">
                ${escapeHtml(this.t('viewAllNews'))} ${icon('arrowRight')}
              </button>
            </div>
            ${
              latestNews.length
                ? `<div class="news-grid">${latestNews.map((p) => this.renderNewsCard(p)).join('')}</div>`
                : `<div class="empty-state">${escapeHtml(this.t('noNewsFound'))}</div>`
            }
          </div>
        </section>
      `;
    },

    renderNewsPage(state) {
      const categories = [
        { id: 'all', label: this.t('allCategories') },
        { id: 'Kunlik tadbir', label: this.t('catDaily') },
        { id: 'Kelajak soati', label: this.t('catFuture') },
        { id: 'E’lon', label: this.t('catAnnouncement') },
        { id: 'Yangilik', label: this.t('catNews') },
        { id: 'Xabar', label: this.t('catMessage') }
      ];

      const knownIds = new Set(categories.map((c) => c.id).concat(["E'lon"]));
      (state.news || []).forEach((n) => {
        if (n.category && !knownIds.has(n.category)) {
          knownIds.add(n.category);
          categories.push({ id: n.category, label: this.categoryLabel(n.category, n) });
        }
      });

      const list = [...(state.news || [])]
        .filter((n) => this.newsFilter === 'all' || n.category === this.newsFilter || (this.newsFilter === 'E’lon' && n.category === "E'lon"))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      return `
        <section class="section">
          <div class="container">
            <div class="section-header">
              <div>
                <h1 class="section-title">${escapeHtml(this.t('navNews'))}</h1>
                <p class="section-subtitle">${escapeHtml(this.t('latestNewsSub'))}</p>
              </div>
            </div>

            <div class="toolbar">
              <div class="filter-pills">
                ${categories
                  .map(
                    (c) => `
                  <button type="button" class="filter-pill ${this.newsFilter === c.id ? 'active' : ''}" data-news-cat="${escapeHtml(c.id)}">
                    ${escapeHtml(c.label)}
                  </button>`
                  )
                  .join('')}
              </div>
            </div>

            ${
              list.length
                ? `<div class="news-grid">${list.map((p) => this.renderNewsCard(p)).join('')}</div>`
                : `<div class="empty-state">${escapeHtml(this.t('noNewsFound'))}</div>`
            }
          </div>
        </section>
      `;
    },

    renderTeachersPage(state) {
      const sectionVisible = !state.settings || state.settings.showTeachersSection !== false;
      const publicTeachers = Storage.getPublicTeachers(state);

      if (!sectionVisible) {
        return `
          <section class="section">
            <div class="container">
              <h1 class="section-title">${escapeHtml(this.t('navTeachers'))}</h1>
              <div class="empty-state" style="margin-top: 24px;">
                <p>${escapeHtml(this.t('teachersHiddenNotice'))}</p>
              </div>
            </div>
          </section>
        `;
      }

      const subjects = Array.from(new Set(publicTeachers.map((t) => t.subject).filter(Boolean)));
      const q = this.teacherSearch.trim().toLowerCase();

      const filtered = publicTeachers.filter((t) => {
        const subjMatch = this.teacherSubject === 'all' || t.subject === this.teacherSubject;
        const localizedSubj = translateSubject(t.subject, this.lang).toLowerCase();
        const textMatch =
          !q ||
          t.fullName.toLowerCase().includes(q) ||
          (t.subject || '').toLowerCase().includes(q) ||
          localizedSubj.includes(q);
        return subjMatch && textMatch;
      });

      const getInitials = (name) => {
        const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
        return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'U';
      };

      return `
        <section class="section">
          <div class="container">
            <div class="section-header">
              <div>
                <h1 class="section-title">${escapeHtml(this.t('navTeachers'))}</h1>
                <p class="section-subtitle">${filtered.length} ${escapeHtml(this.t('teachersCountLabel'))}</p>
              </div>
            </div>

            <div class="privacy-banner">
              ${icon('shield')}
              <span>${escapeHtml(this.t('teachersPrivacyNotice'))}</span>
            </div>

            <div class="toolbar">
              <div class="search-box">
                ${icon('search')}
                <input type="text" class="input-control" id="teacherSearchInput" value="${escapeHtml(this.teacherSearch)}" placeholder="${escapeHtml(this.t('teachersSearchPlaceholder'))}" />
              </div>
              <div style="min-width: 220px;">
                <select class="select-control" id="teacherSubjectFilter">
                  <option value="all">${escapeHtml(this.t('allSubjects'))}</option>
                  ${subjects
                    .map(
                      (s) => `
                    <option value="${escapeHtml(s)}" ${this.teacherSubject === s ? 'selected' : ''}>
                      ${escapeHtml(translateSubject(s, this.lang))}
                    </option>`
                    )
                    .join('')}
                </select>
              </div>
            </div>

            ${
              filtered.length
                ? `<div class="teachers-grid">
                    ${filtered
                      .map((t) => {
                        const subjDisplay = translateSubject(t.subject, this.lang);
                        return `
                          <div class="teacher-card">
                            ${
                              t.photo
                                ? `<img src="${escapeHtml(t.photo)}" alt="${escapeHtml(t.fullName)}" class="teacher-avatar" />`
                                : `<div class="teacher-avatar">${escapeHtml(getInitials(t.fullName))}</div>`
                            }
                            <h3 class="teacher-name">${escapeHtml(t.fullName)}</h3>
                            <span class="teacher-subject">${escapeHtml(subjDisplay)}</span>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>`
                : `<div class="empty-state">${escapeHtml(this.t('noTeachersFound'))}</div>`
            }
          </div>
        </section>
      `;
    },

    renderGalleryPage(state) {
      const items = state.gallery || [];
      const albums = Array.from(new Set(items.map((g) => g.album).filter(Boolean)));
      const filtered = items.filter((g) => this.galleryAlbum === 'all' || g.album === this.galleryAlbum);

      return `
        <section class="section">
          <div class="container">
            <div class="section-header">
              <div>
                <h1 class="section-title">${escapeHtml(this.t('navGallery'))}</h1>
                <p class="section-subtitle">${escapeHtml(this.txt('schoolShortName'))}</p>
              </div>
            </div>

            <div class="toolbar">
              <div class="filter-pills">
                <button type="button" class="filter-pill ${this.galleryAlbum === 'all' ? 'active' : ''}" data-gallery-album="all">
                  ${escapeHtml(this.t('galleryAllAlbums'))}
                </button>
                ${albums
                  .map(
                    (alb) => `
                  <button type="button" class="filter-pill ${this.galleryAlbum === alb ? 'active' : ''}" data-gallery-album="${escapeHtml(alb)}">
                    ${escapeHtml(alb)}
                  </button>`
                  )
                  .join('')}
              </div>
            </div>

            ${
              filtered.length
                ? `<div class="gallery-grid">
                    ${filtered
                      .map(
                        (g, idx) => `
                      <div class="gallery-card" data-open-lightbox="${idx}">
                        <img src="${escapeHtml(g.src)}" alt="${escapeHtml(this.localized(g.title))}" loading="lazy" />
                        <div class="gallery-caption">
                          <span class="gallery-album-tag">${escapeHtml(g.album || '')}</span>
                          <p class="gallery-title">${escapeHtml(this.localized(g.title))}</p>
                        </div>
                      </div>`
                      )
                      .join('')}
                  </div>`
                : `<div class="empty-state">${escapeHtml(this.t('galleryEmpty'))}</div>`
            }
          </div>
        </section>
      `;
    },

    renderContactPage(state) {
      const socials = (state.socials || []).filter((s) => s.enabled !== false && s.url);

      return `
        <section class="section">
          <div class="container">
            <div class="section-header">
              <div>
                <h1 class="section-title">${escapeHtml(this.t('contactTitle'))}</h1>
                <p class="section-subtitle">${escapeHtml(this.txt('schoolFullName'))}</p>
              </div>
            </div>

            <div class="contact-grid">
              <div class="contact-panel">
                <h2 style="margin:0; font-size:1.3rem;">${escapeHtml(this.t('contactInfoTitle'))}</h2>
                <div class="contact-list">
                  <div class="contact-item">
                    <div class="contact-icon">${icon('mapPin')}</div>
                    <div>
                      <div class="contact-item-label">${escapeHtml(this.t('addressLabel'))}</div>
                      <div class="contact-item-val">${escapeHtml(this.txt('address'))}</div>
                    </div>
                  </div>
                  <div class="contact-item">
                    <div class="contact-icon">${icon('phone')}</div>
                    <div>
                      <div class="contact-item-label">${escapeHtml(this.t('phoneLabel'))}</div>
                      <div class="contact-item-val"><a href="tel:${escapeHtml(this.txt('phone').replace(/[^+\d]/g, ''))}">${escapeHtml(this.txt('phone'))}</a></div>
                    </div>
                  </div>
                  <div class="contact-item">
                    <div class="contact-icon">${icon('mail')}</div>
                    <div>
                      <div class="contact-item-label">${escapeHtml(this.t('emailLabel'))}</div>
                      <div class="contact-item-val"><a href="mailto:${escapeHtml(this.txt('email'))}">${escapeHtml(this.txt('email'))}</a></div>
                    </div>
                  </div>
                  <div class="contact-item">
                    <div class="contact-icon">${icon('clock')}</div>
                    <div>
                      <div class="contact-item-label">${escapeHtml(this.t('hoursLabel'))}</div>
                      <div class="contact-item-val">${escapeHtml(this.txt('workHours'))}</div>
                    </div>
                  </div>
                </div>

                <hr style="border:none; border-top:1px solid var(--slate-200); margin:28px 0;" />
                <h3 style="margin:0 0 6px; font-size:1.15rem;">${escapeHtml(this.t('socialJoinTitle'))}</h3>
                <p style="margin:0; font-size:0.9rem; color:var(--slate-600);">${escapeHtml(this.t('socialJoinDesc'))}</p>
                <div class="social-cards-grid">
                  ${socials
                    .map(
                      (s) => `
                    <a class="social-card-btn ${escapeHtml(s.id)}" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">
                      ${icon(s.id)}
                      <span>${escapeHtml(s.name)}</span>
                    </a>`
                    )
                    .join('')}
                </div>
              </div>

              <div class="map-card">
                <iframe
                  class="map-frame"
                  title="Margilan School No. 6 Map"
                  loading="lazy"
                  referrerpolicy="no-referrer-when-downgrade"
                  src="https://www.openstreetmap.org/export/embed.html?bbox=71.7000%2C40.4580%2C71.7450%2C40.4860&amp;layer=mapnik&amp;marker=40.4722%2C71.7246">
                </iframe>
                <div class="map-card-footer">
                  <div>
                    <div style="font-weight:700;">${escapeHtml(this.t('mapCardTitle'))}</div>
                    <div style="font-size:0.86rem; color:var(--slate-500);">${escapeHtml(this.txt('address'))}</div>
                  </div>
                  <a href="https://maps.google.com/?q=Margilan+School+6+Uzbekistan" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="padding:10px 16px;">
                    ${icon('external')} ${escapeHtml(this.t('openMapBtn'))}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      `;
    },

    renderFooter(state) {
      return `
        <footer class="site-footer">
          <div class="container">
            <div class="footer-grid">
              <div>
                <div class="brand" style="margin-bottom:14px;">
                  <img src="assets/images/school-logo.jpg" alt="Logo" class="brand-logo" />
                  <div>
                    <div style="font-weight:800; color:var(--white);">${escapeHtml(this.txt('schoolShortName'))}</div>
                    <div style="font-size:0.78rem; color:#93c5fd;">Marğilon • V.K. Rentgen</div>
                  </div>
                </div>
                <p style="font-size:0.9rem; color:var(--slate-400); margin:0;">${escapeHtml(this.txt('footerDesc'))}</p>
              </div>

              <div>
                <h4 class="footer-title">${escapeHtml(this.t('navHome'))}</h4>
                <div class="footer-links">
                  <a href="#home" data-nav="home">${escapeHtml(this.t('navHome'))}</a>
                  <a href="#news" data-nav="news">${escapeHtml(this.t('navNews'))}</a>
                  <a href="#teachers" data-nav="teachers">${escapeHtml(this.t('navTeachers'))}</a>
                  <a href="#gallery" data-nav="gallery">${escapeHtml(this.t('navGallery'))}</a>
                  <a href="#contact" data-nav="contact">${escapeHtml(this.t('navContact'))}</a>
                </div>
              </div>

              <div>
                <h4 class="footer-title">${escapeHtml(this.t('socialJoinTitle'))}</h4>
                <div class="footer-socials" style="margin-bottom:18px;">
                  ${this.renderSocialPills(state.socials || [])}
                </div>
                <div style="font-size:0.86rem; color:var(--slate-400);">
                  <div>${escapeHtml(this.txt('address'))}</div>
                  <div style="margin-top:4px;">${escapeHtml(this.txt('phone'))}</div>
                </div>
              </div>
            </div>

            <div class="footer-bottom">
              <span>${escapeHtml(this.txt('footerCopyright'))}</span>
            </div>
          </div>
        </footer>
      `;
    },

    getPostShareUrl(postId) {
      const url = new URL(global.location.href);
      url.hash = '#news';
      url.searchParams.set('post', postId);
      return url.toString();
    },

    async copyPostLink(postId) {
      const url = this.getPostShareUrl(postId);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
        } else {
          const ta = document.createElement('textarea');
          ta.value = url;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        this.toast(this.t('linkCopied') || 'Havola nusxalandi');
      } catch (_) {
        this.toast(this.t('linkCopyFailed') || 'Nusxalab bo\'lmadi', true);
      }
    },

    async sharePost(postId) {
      const state = Storage.getState();
      const post = (state.news || []).find((p) => p.id === postId);
      if (!post) return;
      const url = this.getPostShareUrl(postId);
      const title = this.localized(post.title) || this.txt('schoolShortName');
      const text = (this.localized(post.content) || '').slice(0, 140);
      if (navigator.share) {
        try {
          await navigator.share({ title, text, url });
          return;
        } catch (_) {
          // fall through to copy
        }
      }
      await this.copyPostLink(postId);
    },

    toast(message, isError = false) {
      const existing = document.querySelector('.public-toast');
      if (existing) existing.remove();
      const el = document.createElement('div');
      el.className = 'public-toast';
      if (isError) el.style.background = '#be123c';
      el.innerHTML = `${icon(isError ? 'close' : 'check')} <span>${escapeHtml(message)}</span>`;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 2600);
    },

    openNewsModal(postId) {
      const state = Storage.getState();
      const post = (state.news || []).find((p) => p.id === postId);
      if (!post) return;

      const ytEmbed = getYouTubeEmbedUrl(post.videoUrl);
      let videoHtml = '';
      if (post.videoData) {
        videoHtml = `<div class="video-container"><video controls src="${escapeHtml(post.videoData)}"></video></div>`;
      } else if (ytEmbed) {
        videoHtml = `<div class="video-container"><iframe src="${escapeHtml(ytEmbed)}" allowfullscreen></iframe></div>`;
      } else if (post.videoUrl) {
        videoHtml = `<div class="video-container"><video controls src="${escapeHtml(post.videoUrl)}"></video></div>`;
      }

      const imagesHtml =
        post.images && post.images.length
          ? `<div class="modal-gallery">
              ${post.images.map((src, i) => `<img src="${escapeHtml(src)}" alt="Media ${i + 1}" data-news-img="${i}" />`).join('')}
            </div>`
          : '';

      const shareUrl = this.getPostShareUrl(post.id);
      const shareText = encodeURIComponent(this.localized(post.title) || this.txt('schoolShortName'));
      const shareFull = encodeURIComponent(shareUrl);
      const tgShare = `https://t.me/share/url?url=${shareFull}&text=${shareText}`;
      const fbShare = `https://www.facebook.com/sharer/sharer.php?u=${shareFull}`;

      const modal = document.createElement('div');
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="modal-dialog" role="dialog" aria-modal="true">
          <div class="modal-header">
            <div>
              <span class="cat-badge ${this.categoryClass(post.category)}">${escapeHtml(this.categoryLabel(post.category, post))}</span>
              <span style="margin-left:10px; font-size:0.85rem; color:var(--slate-500);">${escapeHtml(formatDate(post.date, this.lang))}</span>
            </div>
            <button type="button" class="modal-close" aria-label="${escapeHtml(this.t('closeModal'))}">${icon('close')}</button>
          </div>
          <div class="modal-body">
            <h2 style="margin:0 0 18px; font-size:1.55rem; line-height:1.28;">${escapeHtml(this.localized(post.title))}</h2>
            ${imagesHtml}
            ${videoHtml}
            <div style="white-space:pre-line; color:var(--anthracite-800); font-size:1.02rem; line-height:1.75;">${escapeHtml(this.localized(post.content))}</div>
            <div class="share-box">
              <div class="share-box-title">${icon('share')} <span>${escapeHtml(this.t('sharePost') || 'Ulashish')}</span></div>
              <div class="share-actions">
                <button type="button" class="btn btn-outline share-btn" data-copy-post="${escapeHtml(post.id)}">${icon('copy')} ${escapeHtml(this.t('copyLink') || 'Havolani nusxalash')}</button>
                <button type="button" class="btn btn-outline share-btn" data-share-post="${escapeHtml(post.id)}">${icon('share')} ${escapeHtml(this.t('shareBtn') || 'Ulashish')}</button>
                <a class="btn btn-outline share-btn" href="${escapeHtml(tgShare)}" target="_blank" rel="noopener noreferrer">${icon('telegram')} Telegram</a>
                <a class="btn btn-outline share-btn" href="${escapeHtml(fbShare)}" target="_blank" rel="noopener noreferrer">${icon('facebook')} Facebook</a>
              </div>
              <div class="share-url-row">
                <input type="text" class="input-control share-url-input" readonly value="${escapeHtml(shareUrl)}" />
              </div>
            </div>
          </div>
        </div>
      `;

      const close = () => modal.remove();
      modal.addEventListener('click', (e) => {
        if (e.target === modal || e.target.closest('.modal-close')) close();
        const imgBtn = e.target.closest('[data-news-img]');
        if (imgBtn) {
          const idx = Number(imgBtn.getAttribute('data-news-img')) || 0;
          this.openLightbox(
            post.images.map((src) => ({ src, title: this.localized(post.title) })),
            idx
          );
        }
        const copyBtn = e.target.closest('[data-copy-post]');
        if (copyBtn) this.copyPostLink(copyBtn.getAttribute('data-copy-post'));
        const shareBtn = e.target.closest('[data-share-post]');
        if (shareBtn) this.sharePost(shareBtn.getAttribute('data-share-post'));
      });
      document.body.appendChild(modal);
    },

    openLightbox(items, index) {
      if (!items || !items.length) return;
      this.lightboxItems = items;
      this.lightboxIndex = index;

      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';

      const renderInner = () => {
        const item = this.lightboxItems[this.lightboxIndex];
        backdrop.innerHTML = `
          <div class="lightbox-wrap">
            <img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.title || '')}" class="lightbox-img" />
            <div style="font-weight:600;">${escapeHtml(item.title || '')} (${this.lightboxIndex + 1} / ${this.lightboxItems.length})</div>
            <div class="lightbox-nav">
              <button type="button" class="btn btn-glass" data-lb-prev>${icon('chevronLeft')}</button>
              <button type="button" class="btn btn-glass" data-lb-close>${icon('close')} ${escapeHtml(this.t('closeModal'))}</button>
              <button type="button" class="btn btn-glass" data-lb-next>${icon('chevronRight')}</button>
            </div>
          </div>
        `;
      };

      renderInner();
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop || e.target.closest('[data-lb-close]')) {
          backdrop.remove();
        } else if (e.target.closest('[data-lb-prev]')) {
          this.lightboxIndex = (this.lightboxIndex - 1 + this.lightboxItems.length) % this.lightboxItems.length;
          renderInner();
        } else if (e.target.closest('[data-lb-next]')) {
          this.lightboxIndex = (this.lightboxIndex + 1) % this.lightboxItems.length;
          renderInner();
        }
      });
      document.body.appendChild(backdrop);
    },

    applyPendingNewsDeepLink() {
      try {
        const params = new URLSearchParams(global.location.search || '');
        const postId = params.get('post');
        if (!postId) return;
        // open once after render
        this.route = 'news';
        const state = Storage.getState();
        const post = (state.news || []).find((p) => p.id === postId);
        if (!post) return;
        params.delete('post');
        const next = global.location.pathname + (params.toString() ? '?' + params.toString() : '') + '#news';
        global.history.replaceState({}, '', next);
        this.openNewsModal(postId);
      } catch (_) {}
    },

    render() {
      if (!this.root) return;
      const state = Storage.getState();

      let mainHtml = '';
      if (this.route === 'news') mainHtml = this.renderNewsPage(state);
      else if (this.route === 'teachers') mainHtml = this.renderTeachersPage(state);
      else if (this.route === 'gallery') mainHtml = this.renderGalleryPage(state);
      else if (this.route === 'contact') mainHtml = this.renderContactPage(state);
      else mainHtml = this.renderHome(state);

      this.root.innerHTML = `
        ${this.renderHeader(state)}
        <main>${mainHtml}</main>
        ${this.renderFooter(state)}
      `;

      this.bindEvents(state);
    },

    bindEvents(state) {
      // Preserve focus on search input if typing
      const searchEl = this.root.querySelector('#teacherSearchInput');
      if (searchEl) {
        searchEl.addEventListener('input', (e) => {
          this.teacherSearch = e.target.value;
          const pos = e.target.selectionStart;
          this.render();
          const next = this.root.querySelector('#teacherSearchInput');
          if (next) {
            next.focus();
            next.setSelectionRange(pos, pos);
          }
        });
      }

      const subjEl = this.root.querySelector('#teacherSubjectFilter');
      if (subjEl) {
        subjEl.addEventListener('change', (e) => {
          this.teacherSubject = e.target.value;
          this.render();
        });
      }

      const toggleBtn = this.root.querySelector('#mobileMenuToggle');
      if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
          this.mobileOpen = !this.mobileOpen;
          this.render();
        });
      }

      this.root.querySelectorAll('[data-lang]').forEach((btn) => {
        btn.addEventListener('click', () => this.setLang(btn.getAttribute('data-lang')));
      });

      this.root.querySelectorAll('[data-nav]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.preventDefault();
          this.navigate(el.getAttribute('data-nav'));
        });
      });

      this.root.querySelectorAll('[data-news-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.newsFilter = btn.getAttribute('data-news-cat');
          this.render();
        });
      });

      this.root.querySelectorAll('[data-open-news]').forEach((card) => {
        card.addEventListener('click', () => {
          this.openNewsModal(card.getAttribute('data-open-news'));
        });
      });

      this.applyPendingNewsDeepLink();

      this.root.querySelectorAll('[data-gallery-album]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.galleryAlbum = btn.getAttribute('data-gallery-album');
          this.render();
        });
      });

      this.root.querySelectorAll('[data-open-lightbox]').forEach((card) => {
        card.addEventListener('click', () => {
          const idx = Number(card.getAttribute('data-open-lightbox')) || 0;
          const items = (state.gallery || [])
            .filter((g) => this.galleryAlbum === 'all' || g.album === this.galleryAlbum)
            .map((g) => ({ src: g.src, title: this.localized(g.title) }));
          this.openLightbox(items, idx);
        });
      });
    }
  };

  global.PublicApp = PublicApp;
})(window);
