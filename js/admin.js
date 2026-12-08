// Protected Admin Panel Dashboard (/admin/#stat)
// Uses updated Uzbek Latin alphabet (O‘->Ö, G‘->Ğ, Sh->Ş, Ch->Ç per Law O‘RQ-1184)
(function (global) {
  'use strict';

  const {
    sha256,
    escapeHtml,
    uid,
    formatDate,
    compressImageFile,
    readFileAsDataUrl
  } = global.SchoolUtils;
  const { icon } = global.SchoolIcons;
  const {
    DEFAULT_HERO_BG,
    DEFAULT_ABOUT_BG,
    createDefaultTexts,
    createDefaultSocials
  } = global.SchoolDefaults;
  const { translateAll } = global.SchoolTranslator;
  const Storage = global.SchoolStorage;

  const PRESET_CATEGORIES = ['Kunlik tadbir', 'Kelajak soati', 'E’lon', 'Yangilik', 'Xabar'];

  const AdminApp = {
    tab: 'stat', // stat | news | teachers | gallery | texts | security
    sidebarOpen: false,
    loginError: '',
    teacherSearch: '',
    editingNewsId: null,
    newsFormLang: 'uz',
    newsDraft: null,
    isCustomCategory: false,
    customCategoryText: '',
    editingTeacherId: null,
    textFilter: '',
    heroBgDraft: null,
    aboutBgDraft: null,

    async mount(rootEl) {
      this.root = rootEl;
      document.body.classList.add('admin-body');
      await Storage.init();
      this.syncTabFromHash();
      global.addEventListener('hashchange', () => {
        this.syncTabFromHash();
        this.render();
      });
      Storage.subscribe(() => {
        if (!Storage.isAuthenticated()) {
          this.render();
        }
      });
      this.render();
    },

    syncTabFromHash() {
      const h = (global.location.hash || '').replace(/^#\/?/, '').trim();
      const valid = ['stat', 'news', 'teachers', 'gallery', 'texts', 'security'];
      if (valid.includes(h)) {
        this.tab = h;
      } else if (!h || h === 'admin') {
        this.tab = 'stat';
      }
    },

    setTab(tab) {
      this.tab = tab;
      this.sidebarOpen = false;
      this.editingNewsId = null;
      this.newsDraft = null;
      this.heroBgDraft = null;
      this.aboutBgDraft = null;
      global.location.hash = '#' + tab;
      this.render();
      if (tab === 'stat' && Storage.syncFromServer) {
        Storage.syncFromServer().then(() => {
          if (this.tab === 'stat') this.render();
        }).catch(() => {});
      }
    },

    async safeUpdateState(updater, successMsg) {
      try {
        await Storage.updateState(updater);
        const status = Storage.getStorageStatus ? Storage.getStorageStatus() : { persistent: true };
        if (status.checked && status.persistent === false) {
          this.toast((successMsg ? successMsg + ' — ' : '') + 'Diqqat: Markaziy saqlaş ulanmagan, özgarış faqat vaqtinça saqlandi!', true);
        } else if (successMsg) {
          this.toast(successMsg);
        }
        return true;
      } catch (err) {
        this.toast((err && err.message) || 'Ma’lumotlarni markaziy serverga saqlaşda xatolik!', true);
        return false;
      }
    },

    toast(message, isError = false) {
      const existing = document.querySelector('.toast');
      if (existing) existing.remove();
      const el = document.createElement('div');
      el.className = 'toast';
      if (isError) el.style.background = '#be123c';
      el.innerHTML = `${icon(isError ? 'close' : 'check')} <span>${escapeHtml(message)}</span>`;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 3400);
    },

    renderLogin() {
      this.root.innerHTML = `
        <div class="login-shell">
          <div class="login-card">
            <div class="login-brand">
              <img src="assets/images/school-logo.jpg" alt="6-maktab logotipi" />
              <div>
                <h1 class="login-title">Admin Panelga kiriş</h1>
                <p class="login-sub">Marğilon şahar 6-maktab (V.K. Rentgen)</p>
              </div>
            </div>

            ${this.loginError ? `<div class="alert-error">${escapeHtml(this.loginError)}</div>` : ''}

            <form id="adminLoginForm">
              <div class="form-group">
                <label class="form-label" for="loginUser">Login</label>
                <input type="text" id="loginUser" class="input-control" placeholder="Loginni kiriting" required autocomplete="username" />
              </div>
              <div class="form-group">
                <label class="form-label" for="loginPass">Parol</label>
                <input type="password" id="loginPass" class="input-control" placeholder="Parolni kiriting" required autocomplete="current-password" />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%; margin-top:6px;">
                ${icon('lock')} <span>Tizimga kiriş</span>
              </button>
            </form>

            <div style="margin-top:20px; text-align:center;">
              <a href="index.html" style="font-size:0.86rem; color:var(--blue-700); font-weight:600;">← Asosiy sahifaga qaytiş</a>
            </div>
          </div>
        </div>
      `;

      const form = this.root.querySelector('#adminLoginForm');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const user = this.root.querySelector('#loginUser').value.trim();
        const pass = this.root.querySelector('#loginPass').value;
        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        try {
          if (Storage.syncFromServer) await Storage.syncFromServer();
        } catch (_) {}
        const st = Storage.getState();
        const hash = sha256(pass);

        if (user === st.settings.adminUsername && hash === st.settings.adminPasswordHash) {
          this.loginError = '';
          Storage.setAuthenticated(true);
          this.render();
        } else {
          this.loginError = 'Login yoki parol notöğri!';
          this.renderLogin();
        }
      });
    },

    getAnalytics(state) {
      return (Storage.ensureAnalytics ? Storage.ensureAnalytics(state) : (state.analytics || { daily:{},monthly:{},yearly:{},sections:{daily:{},monthly:{},yearly:{}} }));
    },

    getSectionLabel(id) {
      const map = {
        home: 'Bosh sahifa',
        news: 'Yangiliklar',
        teachers: "O'qituvchilar",
        gallery: 'Galereya',
        contact: 'Aloqa'
      };
      return map[id] || id;
    },

    sortedKeysDesc(obj) {
      return Object.keys(obj || {}).sort((a, b) => b.localeCompare(a));
    },

    sumSectionMap(mapObj) {
      return Object.values(mapObj || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
    },

    renderSectionRows(sectionMap) {
      const entries = Object.entries(sectionMap || {}).sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
      if (!entries.length) return '<div style="color:var(--slate-500); font-size:0.9rem;">Hozircha ma\'lumot yo\'q.</div>';
      const max = Math.max(1, ...entries.map(([, v]) => Number(v) || 0));
      return entries.map(([key, val]) => `
        <div class="chart-bar-row">
          <div class="chart-bar-meta">
            <span>${escapeHtml(this.getSectionLabel(key))}</span>
            <span>${Number(val) || 0}</span>
          </div>
          <div class="chart-bar-track">
            <div class="chart-bar-fill" style="width:${Math.max(4, ((Number(val) || 0) / max) * 100)}%;"></div>
          </div>
        </div>`).join('');
    },

    renderPeriodTable(title, rows, keyLabel) {
      const body = rows.length
        ? rows.map((r) => `
            <tr>
              <td>${escapeHtml(r.key)}</td>
              <td style="font-weight:700;">${r.visits}</td>
              <td>${r.sectionViews}</td>
            </tr>`).join('')
        : '<tr><td colspan="3" style="color:var(--slate-500);">Ma\'lumot yo\'q</td></tr>';
      return `
        <div class="admin-card">
          <div class="admin-card-header">
            <h3 class="admin-card-title">${escapeHtml(title)}</h3>
          </div>
          <div class="table-wrap">
            <table class="admin-table">
              <thead><tr><th>${escapeHtml(keyLabel)}</th><th>Tashriflar</th><th>Bo'lim ko'rishlari (jami)</th></tr></thead>
              <tbody>${body}</tbody>
            </table>
          </div>
        </div>`;
    },

    downloadAnalyticsExcel() {
      const state = Storage.getState();
      const a = this.getAnalytics(state);
      if (!global.XLSX) { this.toast('Excel kutubxonasi yuklanmadi!', true); return; }

      const dailyKeys = Array.from(new Set([...Object.keys(a.daily || {}), ...Object.keys((a.sections && a.sections.daily) || {})])).sort((x,y)=>x.localeCompare(y));
      const monthlyKeys = Array.from(new Set([...Object.keys(a.monthly || {}), ...Object.keys((a.sections && a.sections.monthly) || {})])).sort((x,y)=>x.localeCompare(y));
      const yearlyKeys = Array.from(new Set([...Object.keys(a.yearly || {}), ...Object.keys((a.sections && a.sections.yearly) || {})])).sort((x,y)=>x.localeCompare(y));
      const sectionIds = ['home','news','teachers','gallery','contact'];

      const dailyRows = [['Sana', 'Tashriflar', ...sectionIds.map(id => this.getSectionLabel(id)), 'Jami bo\'lim ko\'rishlari']];
      dailyKeys.forEach((k) => {
        const sec = (a.sections.daily && a.sections.daily[k]) || {};
        const total = sectionIds.reduce((s,id)=>s + (Number(sec[id])||0), 0);
        dailyRows.push([k, Number(a.daily[k]) || 0, ...sectionIds.map(id => Number(sec[id]) || 0), total]);
      });

      const monthlyRows = [['Oy', 'Tashriflar', ...sectionIds.map(id => this.getSectionLabel(id)), 'Jami bo\'lim ko\'rishlari']];
      monthlyKeys.forEach((k) => {
        const sec = (a.sections.monthly && a.sections.monthly[k]) || {};
        const total = sectionIds.reduce((s,id)=>s + (Number(sec[id])||0), 0);
        monthlyRows.push([k, Number(a.monthly[k]) || 0, ...sectionIds.map(id => Number(sec[id]) || 0), total]);
      });

      const yearlyRows = [['Yil', 'Tashriflar', ...sectionIds.map(id => this.getSectionLabel(id)), 'Jami bo\'lim ko\'rishlari']];
      yearlyKeys.forEach((k) => {
        const sec = (a.sections.yearly && a.sections.yearly[k]) || {};
        const total = sectionIds.reduce((s,id)=>s + (Number(sec[id])||0), 0);
        yearlyRows.push([k, Number(a.yearly[k]) || 0, ...sectionIds.map(id => Number(sec[id]) || 0), total]);
      });

      const todayKey = Storage.getLocalDateKeys ? Storage.getLocalDateKeys().dayKey : new Date().toISOString().slice(0, 10);
      const summaryRows = [
        ['Ko\'rsatkich', 'Qiymat'],
        ['Jami kunlik yozuvlar', dailyKeys.length],
        ['Jami oylik yozuvlar', monthlyKeys.length],
        ['Jami yillik yozuvlar', yearlyKeys.length],
        ['Bugungi tashriflar', Number((a.daily || {})[todayKey]) || 0]
      ];

      const wb = global.XLSX.utils.book_new();
      global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.aoa_to_sheet(summaryRows), 'Umumiy');
      global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.aoa_to_sheet(dailyRows), 'Kunlik');
      global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.aoa_to_sheet(monthlyRows), 'Oylik');
      global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.aoa_to_sheet(yearlyRows), 'Yillik');
      global.XLSX.writeFile(wb, 'sayt-statistika.xlsx');
      this.toast('Statistika Excel fayl yuklandi');
    },

    renderStatTab(state) {
      const news = state.news || [];
      const teachers = state.teachers || [];
      const gallery = state.gallery || [];
      const visibleTeachers = teachers.filter((t) => t.visible !== false).length;
      const kelajakCount = news.filter((n) => n.category === 'Kelajak soati').length;

      const analytics = this.getAnalytics(state);
      const dateKeys = Storage.getLocalDateKeys
        ? Storage.getLocalDateKeys()
        : {
            dayKey: new Date().toISOString().slice(0, 10),
            monthKey: new Date().toISOString().slice(0, 7),
            yearKey: String(new Date().getFullYear())
          };
      const { dayKey, monthKey, yearKey } = dateKeys;

      const dailyVisits = Number(analytics.daily[dayKey]) || 0;
      const monthlyVisits = Number(analytics.monthly[monthKey]) || 0;
      const yearlyVisits = Number(analytics.yearly[yearKey]) || 0;
      const todaySections = (analytics.sections.daily && analytics.sections.daily[dayKey]) || {};
      const monthSections = (analytics.sections.monthly && analytics.sections.monthly[monthKey]) || {};
      const yearSections = (analytics.sections.yearly && analytics.sections.yearly[yearKey]) || {};

      const dailyRows = this.sortedKeysDesc({ ...(analytics.daily || {}), ...((analytics.sections.daily) || {}) }).slice(0, 14).map((k) => ({
        key: k,
        visits: Number((analytics.daily || {})[k]) || 0,
        sectionViews: this.sumSectionMap((analytics.sections.daily || {})[k])
      }));
      const monthlyRows = this.sortedKeysDesc({ ...(analytics.monthly || {}), ...((analytics.sections.monthly) || {}) }).slice(0, 12).map((k) => ({
        key: k,
        visits: Number((analytics.monthly || {})[k]) || 0,
        sectionViews: this.sumSectionMap((analytics.sections.monthly || {})[k])
      }));
      const yearlyRows = this.sortedKeysDesc({ ...(analytics.yearly || {}), ...((analytics.sections.yearly) || {}) }).slice(0, 8).map((k) => ({
        key: k,
        visits: Number((analytics.yearly || {})[k]) || 0,
        sectionViews: this.sumSectionMap((analytics.sections.yearly || {})[k])
      }));

      const catSet = new Set(PRESET_CATEGORIES);
      news.forEach((n) => {
        if (n.category && n.category !== "E'lon") catSet.add(n.category);
      });
      const catCounts = Array.from(catSet).map((c) => ({
        name: c,
        count: news.filter((n) => n.category === c || (c === 'E?lon' && n.category === "E'lon")).length
      }));
      const maxCat = Math.max(1, ...catCounts.map((c) => c.count));

      const subjMap = {};
      teachers.forEach((t) => {
        const s = (t.subject || 'Boshqa').trim();
        subjMap[s] = (subjMap[s] || 0) + 1;
      });
      const topSubjects = Object.entries(subjMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6);
      const maxSubj = Math.max(1, ...topSubjects.map((s) => s[1]));

      const recentNews = [...news].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 5);

      return `
        <div class="admin-card" style="margin-bottom:18px;">
          <div class="admin-card-header">
            <div>
              <h3 class="admin-card-title">Sayt tashriflari statistikasi</h3>
              <div style="font-size:0.84rem; color:var(--slate-500); margin-top:4px;">Kunlik, oylik va yillik tashriflar hamda bo'limlar bo'yicha ko'rishlar</div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="btnDownloadAnalyticsExcel">${icon('download')} Excel yuklab olish</button>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div>
              <div class="kpi-label">Bugungi tashriflar</div>
              <div class="kpi-num">${dailyVisits}</div>
              <div class="kpi-sub">Sana: ${escapeHtml(dayKey)}</div>
            </div>
            <div class="kpi-icon">${icon('chart')}</div>
          </div>

          <div class="kpi-card">
            <div>
              <div class="kpi-label">Oylik tashriflar</div>
              <div class="kpi-num">${monthlyVisits}</div>
              <div class="kpi-sub">Oy: ${escapeHtml(monthKey)}</div>
            </div>
            <div class="kpi-icon green">${icon('users')}</div>
          </div>

          <div class="kpi-card">
            <div>
              <div class="kpi-label">Yillik tashriflar</div>
              <div class="kpi-num">${yearlyVisits}</div>
              <div class="kpi-sub">Yil: ${escapeHtml(yearKey)}</div>
            </div>
            <div class="kpi-icon amber">${icon('globe')}</div>
          </div>

          <div class="kpi-card">
            <div>
              <div class="kpi-label">Kontent (jami)</div>
              <div class="kpi-num">${news.length}</div>
              <div class="kpi-sub">Yangiliklar: ${news.length} | O'qituvchilar: ${teachers.length}</div>
            </div>
            <div class="kpi-icon dark">${icon('newspaper')}</div>
          </div>
        </div>

        <div class="panel-grid-2">
          <div class="admin-card" style="margin-bottom:0;">
            <div class="admin-card-header">
              <h3 class="admin-card-title">Bo'limlar bo'yicha ko'rishlar (bugun)</h3>
            </div>
            ${this.renderSectionRows(todaySections)}
          </div>

          <div class="admin-card" style="margin-bottom:0;">
            <div class="admin-card-header">
              <h3 class="admin-card-title">Bo'limlar bo'yicha ko'rishlar (shu oy)</h3>
            </div>
            ${this.renderSectionRows(monthSections)}
          </div>
        </div>

        <div class="admin-card" style="margin-top:22px;">
          <div class="admin-card-header">
            <h3 class="admin-card-title">Bo'limlar bo'yicha ko'rishlar (shu yil)</h3>
          </div>
          ${this.renderSectionRows(yearSections)}
        </div>

        ${this.renderPeriodTable('Kunlik tashriflar (oxirgi yozuvlar)', dailyRows, 'Sana')}
        ${this.renderPeriodTable('Oylik tashriflar', monthlyRows, 'Oy')}
        ${this.renderPeriodTable('Yillik tashriflar', yearlyRows, 'Yil')}

        <div class="panel-grid-2">
          <div class="admin-card" style="margin-bottom:0;">
            <div class="admin-card-header">
              <h3 class="admin-card-title">Ruknlar bo'yicha nashrlar</h3>
            </div>
            ${catCounts
              .map(
                (c) => `
              <div class="chart-bar-row">
                <div class="chart-bar-meta">
                  <span>${escapeHtml(c.name)}</span>
                  <span>${c.count}</span>
                </div>
                <div class="chart-bar-track">
                  <div class="chart-bar-fill" style="width:${Math.max(4, (c.count / maxCat) * 100)}%;"></div>
                </div>
              </div>`
              )
              .join('')}
          </div>

          <div class="admin-card" style="margin-bottom:0;">
            <div class="admin-card-header">
              <h3 class="admin-card-title">Fanlar bo'yicha o'qituvchilar (Top 6)</h3>
            </div>
            ${
              topSubjects.length
                ? topSubjects
                    .map(
                      ([name, count]) => `
                <div class="chart-bar-row">
                  <div class="chart-bar-meta">
                    <span>${escapeHtml(name)}</span>
                    <span>${count}</span>
                  </div>
                  <div class="chart-bar-track">
                    <div class="chart-bar-fill" style="width:${Math.max(8, (count / maxSubj) * 100)}%; background: linear-gradient(90deg,#059669,#10b981);"></div>
                  </div>
                </div>`
                    )
                    .join('')
                : '<div style="color:var(--slate-500); font-size:0.9rem;">Hozircha o\'qituvchilar ma\'lumoti yo\'q.</div>'
            }
          </div>
        </div>

        <div class="admin-card" style="margin-top: 22px;">
          <div class="admin-card-header">
            <h3 class="admin-card-title">S?nggi qo'shilgan yangiliklar</h3>
            <button type="button" class="btn btn-outline btn-sm" data-goto-tab="news">Barchasini ko'rish</button>
          </div>
          <div class="table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>Rukn</th>
                  <th>Sarlavha (UZ)</th>
                  <th>Media</th>
                </tr>
              </thead>
              <tbody>
                ${
                  recentNews.length
                    ? recentNews
                        .map(
                          (n) => `
                    <tr>
                      <td style="white-space:nowrap;">${escapeHtml(formatDate(n.date, 'uz'))}</td>
                      <td><span class="pill-badge">${escapeHtml(n.category || '')}</span></td>
                      <td style="font-weight:600; color:var(--anthracite-900);">${escapeHtml((n.title && n.title.uz) || '(Sarlavhasiz)')}</td>
                      <td style="color:var(--slate-500);">${(n.images || []).length} ta rasm${n.videoUrl || n.videoData ? ', video bor' : ''}</td>
                    </tr>`
                        )
                        .join('')
                    : '<tr><td colspan="4" style="color:var(--slate-500);">Hozircha yangiliklar yo\'q.</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    initNewsDraft(post = null) {
      const today = new Date().toISOString().slice(0, 10);
      this.newsFormLang = 'uz';
      if (post) {
        const category = post.category || 'Kunlik tadbir';
        const isCustom = Boolean(post.category && !PRESET_CATEGORIES.includes(post.category));
        this.editingNewsId = post.id;
        this.isCustomCategory = isCustom;
        this.customCategoryText = isCustom ? category : '';
        this.newsDraft = {
          ...post,
          id: post.id || uid('news'),
          category,
          date: post.date || today,
          createdAt: post.createdAt || new Date().toISOString(),
          images: Array.isArray(post.images) ? [...post.images] : [],
          videoUrl: post.videoUrl || '',
          videoData: post.videoData || '',
          title: {
            uz: (post.title && post.title.uz) || '',
            ru: (post.title && post.title.ru) || '',
            en: (post.title && post.title.en) || '',
            de: (post.title && post.title.de) || ''
          },
          content: {
            uz: (post.content && post.content.uz) || '',
            ru: (post.content && post.content.ru) || '',
            en: (post.content && post.content.en) || '',
            de: (post.content && post.content.de) || ''
          }
        };
        if (isCustom && post.categoryLabels) {
          this.newsDraft.categoryLabels = { ...post.categoryLabels };
        } else {
          delete this.newsDraft.categoryLabels;
        }
      } else {
        this.editingNewsId = 'new';
        this.isCustomCategory = false;
        this.customCategoryText = '';
        this.newsDraft = {
          id: uid('news'),
          category: 'Kunlik tadbir',
          date: today,
          createdAt: new Date().toISOString(),
          images: [],
          videoUrl: '',
          videoData: '',
          title: { uz: '', ru: '', en: '', de: '' },
          content: { uz: '', ru: '', en: '', de: '' }
        };
      }
    },

    renderNewsTab(state) {
      if (this.newsDraft) {
        const d = this.newsDraft;
        const cat = d.category || 'Kunlik tadbir'; const selectedVal = this.isCustomCategory ? '__custom__' : cat;

        return `
          <div class="admin-card">
            <div class="admin-card-header">
              <h3 class="admin-card-title">${this.editingNewsId === 'new' ? 'Yangi post / tadbir qöşiş' : 'Postni tahrirlaş'}</h3>
              <button type="button" class="btn btn-outline btn-sm" id="cancelNewsEdit">← Röyxatga qaytiş</button>
            </div>

            <form id="newsEditorForm">
              <div class="panel-grid-2" style="margin-bottom:14px;">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Rukn (Kategoriya)</label>
                  <select class="select-control" id="newsCategorySelect">
                    <option value="Kunlik tadbir" ${selectedVal === 'Kunlik tadbir' ? 'selected' : ''}>Kunlik tadbir</option>
                    <option value="Kelajak soati" ${selectedVal === 'Kelajak soati' ? 'selected' : ''}>Kelajak soati</option>
                    <option value="E’lon" ${selectedVal === 'E’lon' ? 'selected' : ''}>E’lon</option>
                    <option value="Yangilik" ${selectedVal === 'Yangilik' ? 'selected' : ''}>Yangilik</option>
                    <option value="Xabar" ${selectedVal === 'Xabar' ? 'selected' : ''}>Xabar</option>
                    <option value="__custom__" ${selectedVal === '__custom__' ? 'selected' : ''}>Boşqa (qölda yoziş)...</option>
                  </select>
                  <div id="customCategoryWrap" class="${this.isCustomCategory ? '' : 'hidden'}" style="margin-top:8px;">
                    <input
                      type="text"
                      class="input-control"
                      id="newsCustomCategory"
                      value="${escapeHtml(this.customCategoryText)}"
                      placeholder="Rukn nomini qölda yozing (masalan: Olimpiada, Sport)..."
                    />
                  </div>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Sana</label>
                  <input type="date" class="input-control" id="newsDate" value="${escapeHtml(d.date)}" required />
                </div>
              </div>

              <div class="admin-card" style="background:var(--blue-50); border-color:var(--blue-100); padding:14px 16px; margin-bottom:16px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
                  <div style="font-size:0.88rem; color:var(--blue-800); font-weight:600;">
                    Özbek tilida yozing — tizim avtomatik tarzda Rus, Ingliz va Nemis tillariga adabiy va xatosiz tarjima qiladi!
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" id="btnAutoTranslateNews">
                    ${icon('sparkles')} <span>RU, EN va DE ga avtomatik tarjima</span>
                  </button>
                </div>
                <label style="display:inline-flex; align-items:center; gap:8px; margin-top:10px; font-size:0.84rem; font-weight:600; cursor:pointer;">
                  <input type="checkbox" id="autoTranslateOnSave" checked />
                  Saqlaş vaqtida böş qolgan RU / EN / DE maydonlarni avtomatik tarjima qiliş
                </label>
              </div>

              <div class="lang-tabs">
                <button type="button" class="lang-tab-btn ${this.newsFormLang === 'uz' ? 'active' : ''}" data-news-lang="uz">Özbekça (Asosiy)</button>
                <button type="button" class="lang-tab-btn ${this.newsFormLang === 'ru' ? 'active' : ''}" data-news-lang="ru">Русский (Tarjima)</button>
                <button type="button" class="lang-tab-btn ${this.newsFormLang === 'en' ? 'active' : ''}" data-news-lang="en">English (Tarjima)</button>
                <button type="button" class="lang-tab-btn ${this.newsFormLang === 'de' ? 'active' : ''}" data-news-lang="de">Deutsch (Tarjima)</button>
              </div>

              <div class="form-group">
                <label class="form-label">Sarlavha (${this.newsFormLang.toUpperCase()})</label>
                <input type="text" class="input-control" id="newsTitleInput" value="${escapeHtml(d.title[this.newsFormLang] || '')}" placeholder="Sarlavhani kiriting..." />
              </div>

              <div class="form-group">
                <label class="form-label">Asosiy matn (${this.newsFormLang.toUpperCase()})</label>
                <textarea class="input-control" id="newsContentInput" rows="7" placeholder="Tadbir yoki dars tafsilotlarini kiriting...">${escapeHtml(d.content[this.newsFormLang] || '')}</textarea>
              </div>

              <div class="panel-grid-2">
                <div class="form-group">
                  <label class="form-label">Rasmlar yuklaş (bir neçta tanlaş mumkin)</label>
                  <label class="dropzone" style="display:block;">
                    ${icon('upload')}
                    <div style="font-weight:600;">Rasmlarni tanlang yoki bu yerga taşlang</div>
                    <div style="font-size:0.78rem; color:var(--slate-500);">JPG, PNG, WebP</div>
                    <input type="file" id="newsImagesInput" accept="image/*" multiple class="hidden" />
                  </label>
                  ${
                    d.images.length
                      ? `<div class="thumb-preview-grid">
                          ${d.images
                            .map(
                              (src, idx) => `
                            <div class="thumb-preview-item">
                              <img src="${escapeHtml(src)}" alt="Preview" />
                              <button type="button" class="thumb-remove" data-rm-news-img="${idx}">${icon('close')}</button>
                            </div>`
                            )
                            .join('')}
                        </div>`
                      : ''
                  }
                </div>

                <div>
                  <div class="form-group">
                    <label class="form-label">YouTube yoki taşqi video havola (ixtiyoriy)</label>
                    <input type="url" class="input-control" id="newsVideoUrl" value="${escapeHtml(d.videoUrl || '')}" placeholder="https://www.youtube.com/watch?v=..." />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Yoki kompyuterdan video fayl yuklaş (.mp4 / .mov / .webm)</label>
                    <input type="file" id="newsVideoFile" accept="video/*" class="input-control" />
                    ${
                      d.videoData
                        ? `<div style="margin-top:8px; display:flex; align-items:center; justify-content:space-between; background:var(--emerald-50); padding:8px 12px; border-radius:8px; font-size:0.84rem;">
                            <span>Video fayl biriktirildi</span>
                            <button type="button" class="btn btn-danger btn-sm" id="clearNewsVideoFile">Öçiriş</button>
                          </div>`
                        : ''
                    }
                  </div>
                </div>
              </div>

              <div style="display:flex; gap:12px; justify-content:flex-end; margin-top:18px;">
                <button type="button" class="btn btn-outline" id="cancelNewsEdit2">Bekor qiliş</button>
                <button type="submit" class="btn btn-primary">${icon('check')} <span>Saqlaş va naşr etiş</span></button>
              </div>
            </form>
          </div>
        `;
      }

      const sorted = [...(state.news || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      return `
        <div class="admin-card">
          <div class="admin-card-header">
            <div>
              <h3 class="admin-card-title">Yangiliklar, Tadbirlar, Xabarlar va “Kelajak soati”</h3>
              <div style="font-size:0.84rem; color:var(--slate-500);">Jami ${sorted.length} ta naşr</div>
            </div>
            <button type="button" class="btn btn-primary" id="btnAddNews">${icon('plus')} Yangi post qöşiş</button>
          </div>

          <div class="table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>Rasm</th>
                  <th>Sana</th>
                  <th>Rukn</th>
                  <th>Sarlavha (UZ / RU / EN / DE)</th>
                  <th>Amallar</th>
                </tr>
              </thead>
              <tbody>
                ${sorted
                  .map((n) => {
                    const thumb = (n.images && n.images[0]) || 'assets/images/hero-school.jpg';
                    return `
                      <tr>
                        <td><img src="${escapeHtml(thumb)}" alt="" style="width:64px; height:44px; object-fit:cover; border-radius:8px;" /></td>
                        <td style="white-space:nowrap;">${escapeHtml(n.date || '')}</td>
                        <td><span class="cat-badge">${escapeHtml(n.category)}</span></td>
                        <td>
                          <div style="font-weight:700;">${escapeHtml((n.title && n.title.uz) || '')}</div>
                          <div style="font-size:0.78rem; color:var(--slate-500);">RU: ${escapeHtml((n.title && n.title.ru) || '—')}</div>
                          <div style="font-size:0.78rem; color:var(--slate-500);">EN: ${escapeHtml((n.title && n.title.en) || '—')}</div>
                        </td>
                        <td style="white-space:nowrap;">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-news="${escapeHtml(n.id)}">${icon('edit')} Tahrirlaş</button>
                          <button type="button" class="btn btn-danger btn-sm" data-del-news="${escapeHtml(n.id)}">${icon('trash')}</button>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    renderTeachersTab(state) {
      const teachers = state.teachers || [];
      const showSection = !state.settings || state.settings.showTeachersSection !== false;
      const q = this.teacherSearch.trim().toLowerCase();
      const filtered = teachers.filter(
        (t) =>
          !q ||
          (t.fullName || '').toLowerCase().includes(q) ||
          (t.subject || '').toLowerCase().includes(q) ||
          (t.phone || '').toLowerCase().includes(q) ||
          (t.address || '').toLowerCase().includes(q)
      );

      return `
        <div class="admin-card">
          <div class="admin-card-header">
            <div>
              <h3 class="admin-card-title">Excel fayldan Öqituvçilar bazasini yuklaş</h3>
              <div style="font-size:0.84rem; color:var(--slate-500);">.xlsx, .xls, .csv formatlari qöllab-quvvatlanadi. Telefon va uy manzili faqat Admin panelda körinadi!</div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btnDownloadSampleExcel">${icon('download')} Namuna Excel yuklaş</button>
              <button type="button" class="btn btn-primary btn-sm" id="btnAddTeacherModal">${icon('plus')} Yakka ustoz qöşiş</button>
            </div>
          </div>

          <label class="dropzone" id="excelDropzone" style="display:block;">
            ${icon('fileSpreadsheet')}
            <div style="font-weight:700; font-size:1rem;">Tayyor Excel faylni (.xlsx, .xls, .csv) tanlang yoki bu yerga taşlang</div>
            <div style="font-size:0.82rem; color:var(--slate-500); margin-top:4px;">Ustunlar avtomatik aniqlanadi: F.I.Ş., Fan, Telefon raqami, Yaşaş manzili</div>
            <input type="file" id="excelFileInput" accept=".xlsx,.xls,.csv" class="hidden" />
          </label>
        </div>

        <div class="admin-card">
          <div class="admin-card-header">
            <div>
              <h3 class="admin-card-title">Öqituvçilar jadvali (${teachers.length} ta)</h3>
              <div style="font-size:0.82rem; color:var(--slate-500);">Sahifada körinadiganlar: ${teachers.filter((t) => t.visible !== false).length} ta</div>
            </div>
            <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
              <label style="display:inline-flex; align-items:center; gap:10px; background:var(--slate-50); padding:8px 14px; border-radius:10px; border:1px solid var(--slate-200); font-size:0.85rem; font-weight:700;">
                <span>Umumiy bölimni sahifada körsatiş:</span>
                <span class="switch">
                  <input type="checkbox" id="toggleGlobalTeachers" ${showSection ? 'checked' : ''} />
                  <span class="slider"></span>
                </span>
              </label>
              <button type="button" class="btn btn-outline btn-sm" id="btnShowAllTeachers">${icon('eye')} Hammasini körsatiş</button>
              <button type="button" class="btn btn-outline btn-sm" id="btnHideAllTeachers">${icon('eyeOff')} Hammasini yaşiriş</button>
            </div>
          </div>

          <div class="toolbar" style="margin-bottom:16px;">
            <div class="search-box">
              ${icon('search')}
              <input type="text" class="input-control" id="adminTeacherSearch" value="${escapeHtml(this.teacherSearch)}" placeholder="F.I.Ş., fan, telefon yoki manzil böyiça qidiriş..." />
            </div>
          </div>

          <div class="table-wrap">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>F.I.Ş.</th>
                  <th>Dars beradigan fani</th>
                  <th>Telefon (Faqat Admin)</th>
                  <th>Yaşaş manzili (Faqat Admin)</th>
                  <th>Sahifada körsatiş</th>
                  <th>Amallar</th>
                </tr>
              </thead>
              <tbody>
                ${
                  filtered.length
                    ? filtered
                        .map(
                          (t, idx) => `
                      <tr>
                        <td>${idx + 1}</td>
                        <td style="font-weight:700;">
                          <div style="display:flex; align-items:center; gap:10px;">
                            ${t.photo ? `<img src="${escapeHtml(t.photo)}" alt="" style="width:34px; height:34px; border-radius:50%; object-fit:cover;" />` : ''}
                            <span>${escapeHtml(t.fullName)}</span>
                          </div>
                        </td>
                        <td><span class="teacher-subject">${escapeHtml(t.subject || '—')}</span></td>
                        <td>${escapeHtml(t.phone || '—')}</td>
                        <td style="max-width:220px; font-size:0.83rem; color:var(--slate-600);">${escapeHtml(t.address || '—')}</td>
                        <td>
                          <label class="switch" title="Sahifada körsatiş / Yaşiriş">
                            <input type="checkbox" data-toggle-teacher="${escapeHtml(t.id)}" ${t.visible !== false ? 'checked' : ''} />
                            <span class="slider"></span>
                          </label>
                        </td>
                        <td style="white-space:nowrap;">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-teacher="${escapeHtml(t.id)}">${icon('edit')}</button>
                          <button type="button" class="btn btn-danger btn-sm" data-del-teacher="${escapeHtml(t.id)}">${icon('trash')}</button>
                        </td>
                      </tr>`
                        )
                        .join('')
                    : '<tr><td colspan="7" style="text-align:center; padding:30px; color:var(--slate-500);">Ma’lumot topilmadi.</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      `;
    },

    renderGalleryTab(state) {
      const items = state.gallery || [];
      return `
        <div class="admin-card">
          <div class="admin-card-header">
            <h3 class="admin-card-title">Fotogalereyaga yangi rasmlar qöşiş</h3>
          </div>
          <form id="galleryUploadForm">
            <div class="panel-grid-2" style="margin-bottom:14px;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">Albom nomi</label>
                <input type="text" id="galAlbum" class="input-control" value="Maktab hayoti" placeholder="Masalan: Maktab hayoti, Kelajak soati..." required />
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">Sarlavha (Özbekça — RU, EN va DE ga avtomatik tarjima qilinadi)</label>
                <input type="text" id="galTitleUz" class="input-control" placeholder="Rasm sarlavhasi..." required />
              </div>
            </div>
            <label class="dropzone" style="display:block;">
              ${icon('upload')}
              <div style="font-weight:700;">Bir neçta rasmlarni tanlang (avtomatik albomga qöşiladi)</div>
              <input type="file" id="galFilesInput" accept="image/*" multiple class="hidden" />
            </label>
          </form>
        </div>

        <div class="admin-card">
          <div class="admin-card-header">
            <h3 class="admin-card-title">Mavjud rasmlar (${items.length} ta)</h3>
          </div>
          <div class="gallery-grid">
            ${items
              .map(
                (g) => `
              <div style="background:var(--slate-50); border:1px solid var(--slate-200); border-radius:12px; overflow:hidden;">
                <img src="${escapeHtml(g.src)}" alt="" style="width:100%; height:190px; object-fit:cover;" />
                <div style="padding:12px;">
                  <div style="font-size:0.74rem; font-weight:700; color:var(--blue-700); text-transform:uppercase;">${escapeHtml(g.album || '')}</div>
                  <div style="font-weight:700; font-size:0.9rem; margin:4px 0 10px;">${escapeHtml((g.title && g.title.uz) || '')}</div>
                  <button type="button" class="btn btn-danger btn-sm" style="width:100%;" data-del-gallery="${escapeHtml(g.id)}">${icon('trash')} Öçiriş</button>
                </div>
              </div>`
              )
              .join('')}
          </div>
        </div>
      `;
    },

    renderTextsTab(state) {
      const socials = state.socials || [];
      const texts = state.texts || {};

      const fieldLabels = {
        schoolShortName: 'Qisqa maktab nomi (Header / Footer)',
        schoolFullName: 'Töliq rasmiy maktab nomi',
        heroBadge: 'Hero yorliği (Yuqori nişon)',
        heroTitle: 'Boş sahifa asosiy sarlavhasi',
        heroSubtitle: 'Boş sahifa ostki matni',
        motto: 'Maktab şiori',
        aboutTitle: '“Maktab haqida” sarlavhasi',
        aboutDesc: '“Maktab haqida” asosiy matni',
        aboutBadgeText: '“Crest” bloki yozuvi (Maktab nomi/matni)',
        stat1Value: '1-körsatkiç raqami',
        stat1Label: '1-körsatkiç nomi',
        stat2Value: '2-körsatkiç raqami',
        stat2Label: '2-körsatkiç nomi',
        stat3Value: '3-körsatkiç raqami',
        stat3Label: '3-körsatkiç nomi',
        stat4Value: '4-körsatkiç raqami',
        stat4Label: '4-körsatkiç nomi',
        address: 'Maktab manzili',
        phone: 'Telefon raqami',
        email: 'Elektron poçta',
        workHours: 'İş vaqti',
        footerDesc: 'Footer qisqa tavsifi',
        footerCopyright: 'Footer mualliflik yozuvi'
      };

      const keys = Object.keys(fieldLabels).filter(
        (k) => !this.textFilter || fieldLabels[k].toLowerCase().includes(this.textFilter.toLowerCase()) || k.toLowerCase().includes(this.textFilter.toLowerCase())
      );

      const settings = state.settings || {};
      const heroBgVal = this.heroBgDraft !== null ? this.heroBgDraft : (settings.heroBgImage || DEFAULT_HERO_BG);
      const aboutBgVal = this.aboutBgDraft !== null ? this.aboutBgDraft : (settings.aboutBgImage || DEFAULT_ABOUT_BG);

      return `
        <form id="textsAndSocialsForm">
          <div class="admin-card">
            <div class="admin-card-header">
              <div>
                <h3 class="admin-card-title">Boş sahifa (Hero) va “Crest” bloki orqa fon rasmlari</h3>
                <div style="font-size:0.84rem; color:var(--slate-500);">Asosiy qism va “Crest” bloki orqa fon rasmlarini fayl yuklaş yoki URL orqali almaştiriş.</div>
              </div>
              <button type="submit" class="btn btn-primary btn-sm">${icon('check')} Rasmlarni saqlaş</button>
            </div>

            <div class="panel-grid-2" style="margin-bottom:0;">
              <div class="text-editor-row" style="margin-bottom:0;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
                  <strong style="font-size:0.92rem;">Asosiy (Hero) orqa fon rasmi</strong>
                  <button type="button" class="btn btn-outline btn-sm" id="btnResetHeroBg">Asl rasmga qaytarış</button>
                </div>
                <img id="heroBgPreview" src="${escapeHtml(heroBgVal || DEFAULT_HERO_BG)}" alt="Hero fon rasmi" style="width:100%; height:170px; object-fit:cover; border-radius:10px; border:1px solid var(--slate-200); margin-bottom:12px;" />
                <label class="dropzone" style="display:block; padding:14px 12px; margin-bottom:10px;">
                  ${icon('upload')}
                  <div style="font-weight:600; font-size:0.86rem;">Kompyuterdan rasm yuklaş</div>
                  <div style="font-size:0.75rem; color:var(--slate-500);">JPG, PNG, WebP</div>
                  <input type="file" id="heroBgFile" accept="image/*" class="hidden" />
                </label>
                <label class="form-label" for="heroBgUrl">Yoki rasm URL manzili</label>
                <input type="text" class="input-control" id="heroBgUrl" value="${escapeHtml(heroBgVal)}" placeholder="${escapeHtml(DEFAULT_HERO_BG)} yoki https://..." />
              </div>

              <div class="text-editor-row" style="margin-bottom:0;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
                  <strong style="font-size:0.92rem;">“Crest” bloki orqa fon rasmi</strong>
                  <button type="button" class="btn btn-outline btn-sm" id="btnResetAboutBg">Asl rasmga qaytarış</button>
                </div>
                <img id="aboutBgPreview" src="${escapeHtml(aboutBgVal || DEFAULT_ABOUT_BG)}" alt="Crest bloki fon rasmi" style="width:100%; height:170px; object-fit:cover; border-radius:10px; border:1px solid var(--slate-200); margin-bottom:12px;" />
                <label class="dropzone" style="display:block; padding:14px 12px; margin-bottom:10px;">
                  ${icon('upload')}
                  <div style="font-weight:600; font-size:0.86rem;">Kompyuterdan rasm yuklaş</div>
                  <div style="font-size:0.75rem; color:var(--slate-500);">JPG, PNG, WebP</div>
                  <input type="file" id="aboutBgFile" accept="image/*" class="hidden" />
                </label>
                <label class="form-label" for="aboutBgUrl">Yoki rasm URL manzili</label>
                <input type="text" class="input-control" id="aboutBgUrl" value="${escapeHtml(aboutBgVal)}" placeholder="${escapeHtml(DEFAULT_ABOUT_BG)} yoki https://..." />
              </div>
            </div>
          </div>

          <div class="admin-card">
            <div class="admin-card-header">
              <div>
                <h3 class="admin-card-title">Rasmiy ijtimoiy tarmoq havolalarini boşqariş</h3>
                <div style="font-size:0.84rem; color:var(--slate-500);">Veb-sahifaning Header, Aloqa va Footer qismlarida darhol yangilanadi.</div>
              </div>
              <button type="submit" class="btn btn-primary">${icon('check')} Barçasini saqlaş</button>
            </div>

            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:14px;">
              ${socials
                .map(
                  (s) => `
                <div class="text-editor-row" style="margin-bottom:0;">
                  <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
                    <span style="display:inline-flex; align-items:center; gap:8px; font-weight:700;">
                      <span style="width:18px; height:18px; display:inline-flex;">${icon(s.id)}</span>
                      ${escapeHtml(s.name)}
                    </span>
                    <label class="switch">
                      <input type="checkbox" data-social-enabled="${escapeHtml(s.id)}" ${s.enabled !== false ? 'checked' : ''} />
                      <span class="slider"></span>
                    </label>
                  </div>
                  <input type="url" class="input-control" data-social-url="${escapeHtml(s.id)}" value="${escapeHtml(s.url || '')}" placeholder="https://..." />
                </div>`
                )
                .join('')}
            </div>
          </div>

          <div class="admin-card">
            <div class="admin-card-header">
              <div>
                <h3 class="admin-card-title">Sahifadagi barça matnlarni tahrirlaş (4 tilda: UZ / RU / EN / DE)</h3>
                <div style="font-size:0.84rem; color:var(--slate-500);">Kodga tegmasdan istalgan matnni tahrirlang va saqlang.</div>
              </div>
              <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <button type="button" class="btn btn-outline btn-sm" id="btnResetTexts">Asl matnlarga qaytarış</button>
                <button type="submit" class="btn btn-primary btn-sm">${icon('check')} Saqlaş</button>
              </div>
            </div>

            <div class="search-box" style="margin-bottom:18px;">
              ${icon('search')}
              <input type="text" class="input-control" id="textFieldSearch" value="${escapeHtml(this.textFilter)}" placeholder="Matn maydonini qidiriş..." />
            </div>

            ${keys
              .map((k) => {
                const val = texts[k] || { uz: '', ru: '', en: '', de: '' };
                const isLong = k === 'aboutDesc' || k === 'heroSubtitle' || k === 'footerDesc' || k === 'aboutBadgeText';
                return `
                  <div class="text-editor-row">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
                      <strong style="font-size:0.92rem;">${escapeHtml(fieldLabels[k])}</strong>
                      <button type="button" class="btn btn-outline btn-sm" data-auto-tr-key="${escapeHtml(k)}">${icon('sparkles')} UZ → RU/EN/DE tarjima</button>
                    </div>
                    <div class="text-editor-cols">
                      <div>
                        <label class="form-label">Özbekça (UZ)</label>
                        ${
                          isLong
                            ? `<textarea class="input-control" rows="3" data-text-key="${escapeHtml(k)}" data-text-lang="uz">${escapeHtml(val.uz || '')}</textarea>`
                            : `<input type="text" class="input-control" data-text-key="${escapeHtml(k)}" data-text-lang="uz" value="${escapeHtml(val.uz || '')}" />`
                        }
                      </div>
                      <div>
                        <label class="form-label">Русский (RU)</label>
                        ${
                          isLong
                            ? `<textarea class="input-control" rows="3" data-text-key="${escapeHtml(k)}" data-text-lang="ru">${escapeHtml(val.ru || '')}</textarea>`
                            : `<input type="text" class="input-control" data-text-key="${escapeHtml(k)}" data-text-lang="ru" value="${escapeHtml(val.ru || '')}" />`
                        }
                      </div>
                      <div>
                        <label class="form-label">English (EN)</label>
                        ${
                          isLong
                            ? `<textarea class="input-control" rows="3" data-text-key="${escapeHtml(k)}" data-text-lang="en">${escapeHtml(val.en || '')}</textarea>`
                            : `<input type="text" class="input-control" data-text-key="${escapeHtml(k)}" data-text-lang="en" value="${escapeHtml(val.en || '')}" />`
                        }
                      </div>
                      <div>
                        <label class="form-label">Deutsch (DE)</label>
                        ${
                          isLong
                            ? `<textarea class="input-control" rows="3" data-text-key="${escapeHtml(k)}" data-text-lang="de">${escapeHtml(val.de || '')}</textarea>`
                            : `<input type="text" class="input-control" data-text-key="${escapeHtml(k)}" data-text-lang="de" value="${escapeHtml(val.de || '')}" />`
                        }
                      </div>
                    </div>
                  </div>
                `;
              })
              .join('')}

            <div style="display:flex; justify-content:flex-end; margin-top:16px;">
              <button type="submit" class="btn btn-primary">${icon('check')} Barça matnlarni saqlaş</button>
            </div>
          </div>
        </form>
      `;
    },

    renderSecurityTab(state) {
      return `
        <div class="admin-card" style="max-width:560px;">
          <div class="admin-card-header">
            <div>
              <h3 class="admin-card-title">Sozlamalar (Xavfsizlik)</h3>
              <div style="font-size:0.84rem; color:var(--slate-500);">Admin panelga kiriş uçun Login va Parolni özgartiriş</div>
            </div>
          </div>

          <form id="securityForm">
            <div class="form-group">
              <label class="form-label">Joriy Login</label>
              <input type="text" class="input-control" id="secNewUser" value="${escapeHtml(state.settings.adminUsername)}" required />
            </div>
            <div class="form-group">
              <label class="form-label">Joriy Parol (tasdiqlaş uçun)</label>
              <input type="password" class="input-control" id="secCurrentPass" placeholder="Hozirgi parolni kiriting" required />
            </div>
            <div class="form-group">
              <label class="form-label">Yangi Parol</label>
              <input type="password" class="input-control" id="secNewPass" placeholder="Kamida 6 ta belgi" minlength="6" required />
            </div>
            <div class="form-group">
              <label class="form-label">Yangi Parolni tasdiqlang</label>
              <input type="password" class="input-control" id="secConfirmPass" placeholder="Yangi parolni qayta kiriting" minlength="6" required />
            </div>
            <button type="submit" class="btn btn-primary">${icon('shield')} Login va Parolni yangilaş</button>
          </form>
        </div>
      `;
    },

    openTeacherModal(teacher = null) {
      const isNew = !teacher;
      const t = teacher
        ? { ...teacher }
        : { id: uid('tch'), fullName: '', subject: '', phone: '', address: '', photo: '', visible: true };

      const modal = document.createElement('div');
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="modal-dialog" style="max-width:560px;">
          <div class="modal-header">
            <h3 style="margin:0;">${isNew ? 'Yangi öqituvçi qöşiş' : 'Öqituvçi ma’lumotlarini tahrirlaş'}</h3>
            <button type="button" class="modal-close">${icon('close')}</button>
          </div>
          <div class="modal-body">
            <form id="singleTeacherForm">
              <div class="form-group">
                <label class="form-label">F.I.Ş. *</label>
                <input type="text" class="input-control" id="tFullName" value="${escapeHtml(t.fullName)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">Dars beradigan fani *</label>
                <input type="text" class="input-control" id="tSubject" value="${escapeHtml(t.subject)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">Telefon raqami (Faqat Admin köradi)</label>
                <input type="text" class="input-control" id="tPhone" value="${escapeHtml(t.phone)}" placeholder="+998 90 ..." />
              </div>
              <div class="form-group">
                <label class="form-label">Yaşaş manzili (Faqat Admin köradi)</label>
                <input type="text" class="input-control" id="tAddress" value="${escapeHtml(t.address)}" placeholder="Marğilon şahar..." />
              </div>
              <div class="form-group">
                <label class="form-label">Surat (ixtiyoriy)</label>
                <input type="file" class="input-control" id="tPhotoFile" accept="image/*" />
              </div>
              <div class="form-group">
                <label style="display:inline-flex; align-items:center; gap:10px; font-weight:600; cursor:pointer;">
                  <input type="checkbox" id="tVisible" ${t.visible !== false ? 'checked' : ''} />
                  Sahifada körsatiş
                </label>
              </div>
              <div style="display:flex; gap:10px; justify-content:flex-end;">
                <button type="button" class="btn btn-outline modal-close-btn">Bekor qiliş</button>
                <button type="submit" class="btn btn-primary">${icon('check')} Saqlaş</button>
              </div>
            </form>
          </div>
        </div>
      `;

      let uploadedPhoto = t.photo || '';
      modal.querySelector('#tPhotoFile').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const compressed = await compressImageFile(file, 500, 0.85);
          if (Storage.uploadMedia) {
            const res = await Storage.uploadMedia(compressed, 'teachers', file.name || 'teacher.jpg');
            uploadedPhoto = res && res.url ? res.url : compressed;
          } else {
            uploadedPhoto = compressed;
          }
          this.toast('Öqituvçi surati tayyor');
        } catch (err) {
          this.toast((err && err.message) || 'Surat yuklaşda xatolik', true);
        }
      });

      modal.addEventListener('click', (e) => {
        if (e.target === modal || e.target.closest('.modal-close') || e.target.closest('.modal-close-btn')) {
          modal.remove();
        }
      });

      modal.querySelector('#singleTeacherForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const updatedTeacher = {
          id: t.id,
          fullName: modal.querySelector('#tFullName').value.trim(),
          subject: modal.querySelector('#tSubject').value.trim(),
          phone: modal.querySelector('#tPhone').value.trim(),
          address: modal.querySelector('#tAddress').value.trim(),
          photo: uploadedPhoto,
          visible: modal.querySelector('#tVisible').checked
        };
        const ok = await this.safeUpdateState((st) => {
          const idx = st.teachers.findIndex((x) => x.id === updatedTeacher.id);
          if (idx >= 0) st.teachers[idx] = updatedTeacher;
          else st.teachers.unshift(updatedTeacher);
        }, 'Öqituvçi ma’lumotlari saqlandi');
        if (ok) {
          modal.remove();
          this.render();
        }
      });

      document.body.appendChild(modal);
    },

    parseExcelFile(file) {
      if (!global.XLSX) {
        this.toast('Excel öqiş kutubxonasi (SheetJS) yuklanmadi!', true);
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const wb = global.XLSX.read(data, { type: 'array' });
          const firstSheet = wb.Sheets[wb.SheetNames[0]];
          const aoa = global.XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });

          let headerIdx = -1;
          let colMap = { name: -1, subject: -1, phone: -1, address: -1 };

          for (let r = 0; r < Math.min(aoa.length, 15); r++) {
            const row = aoa[r].map((c) => String(c || '').toLowerCase().trim());
            const nameCol = row.findIndex((c) => /f\.?i\.?[sş]h?|xodim|[oö][‘'ʼ`]?qituv[cç]h?i|ism|фио|ф\.и\.о|name/.test(c));
            const subjCol = row.findIndex((c) => /fan|predmet|предмет|subject|lavozim/.test(c));
            const phoneCol = row.findIndex((c) => /tel|raqam|telegram|phone|тел|номер/.test(c));
            const addrCol = row.findIndex((c) => /manzil|ya[sş]h?a[sş]h?|adres|адрес|address/.test(c));

            if (nameCol !== -1 || (subjCol !== -1 && phoneCol !== -1)) {
              headerIdx = r;
              colMap = { name: nameCol, subject: subjCol, phone: phoneCol, address: addrCol };
              break;
            }
          }

          if (headerIdx === -1) {
            headerIdx = 0;
            const firstRowLen = (aoa[0] || []).length;
            colMap =
              firstRowLen >= 4
                ? { name: 1, subject: 2, phone: 3, address: 4 }
                : { name: 0, subject: 1, phone: 2, address: 3 };
          }

          const parsed = [];
          let currentGroupSubject = '';

          for (let r = headerIdx + 1; r < aoa.length; r++) {
            const row = aoa[r];
            if (!row || row.every((cell) => !String(cell || '').trim())) continue;

            const nonEmpty = row.map((c) => String(c || '').trim()).filter(Boolean);
            const rawName = colMap.name >= 0 ? String(row[colMap.name] || '').trim() : '';
            const rawSubj = colMap.subject >= 0 ? String(row[colMap.subject] || '').trim() : '';
            const rawPhone = colMap.phone >= 0 ? String(row[colMap.phone] || '').trim() : '';
            const rawAddr = colMap.address >= 0 ? String(row[colMap.address] || '').trim() : '';

            if (nonEmpty.length === 1 && !rawPhone && !/^\d+$/.test(nonEmpty[0])) {
              currentGroupSubject = nonEmpty[0];
              continue;
            }
            if (!rawName || /^\d+$/.test(rawName)) continue;

            parsed.push({
              id: uid('tch'),
              fullName: rawName,
              subject: rawSubj || currentGroupSubject || 'Öqituvçi',
              phone: rawPhone,
              address: rawAddr,
              photo: '',
              visible: true
            });
          }

          if (!parsed.length) {
            this.toast('Excel fayldan öqituvçilar ma’lumoti topilmadi.', true);
            return;
          }

          this.openExcelPreviewModal(parsed, file.name);
        } catch (err) {
          console.error(err);
          this.toast('Excel faylni öqişda xatolik: ' + err.message, true);
        }
      };
      reader.readAsArrayBuffer(file);
    },

    openExcelPreviewModal(rows, fileName) {
      const modal = document.createElement('div');
      modal.className = 'modal-backdrop';
      modal.innerHTML = `
        <div class="modal-dialog" style="max-width:860px;">
          <div class="modal-header">
            <div>
              <h3 style="margin:0;">Excel importni tasdiqlaş: ${escapeHtml(fileName)}</h3>
              <div style="font-size:0.84rem; color:var(--slate-500);">Jami ${rows.length} nafar öqituvçi aniqlandi</div>
            </div>
            <button type="button" class="modal-close">${icon('close')}</button>
          </div>
          <div class="modal-body">
            <div class="privacy-banner" style="margin-bottom:16px;">
              ${icon('shield')}
              <span>Sahifada faqat F.I.Ş. va Fan körsatiladi. Telefon va manzillar faqat Admin panelda saqlanadi.</span>
            </div>
            <div class="table-wrap" style="max-height:320px; overflow-y:auto; border:1px solid var(--slate-200); border-radius:12px;">
              <table class="admin-table">
                <thead>
                  <tr><th>#</th><th>F.I.Ş.</th><th>Fan</th><th>Telefon</th><th>Manzil</th></tr>
                </thead>
                <tbody>
                  ${rows
                    .slice(0, 50)
                    .map(
                      (r, i) => `
                    <tr>
                      <td>${i + 1}</td>
                      <td><strong>${escapeHtml(r.fullName)}</strong></td>
                      <td>${escapeHtml(r.subject)}</td>
                      <td>${escapeHtml(r.phone || '—')}</td>
                      <td>${escapeHtml(r.address || '—')}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
            ${rows.length > 50 ? `<p style="font-size:0.82rem; color:var(--slate-500); margin-top:8px;">Körişda dastlabki 50 ta qator körsatilmoqda. Barça ${rows.length} ta yozuv yuklanadi.</p>` : ''}

            <div style="display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap; margin-top:20px;">
              <button type="button" class="btn btn-outline modal-close-btn">Bekor qiliş</button>
              <button type="button" class="btn btn-outline" id="btnExcelAppend">Mavjud röyxatga qöşiş</button>
              <button type="button" class="btn btn-primary" id="btnExcelReplace">${icon('check')} Röyxatni töliq almaştiriş</button>
            </div>
          </div>
        </div>
      `;

      modal.addEventListener('click', (e) => {
        if (e.target === modal || e.target.closest('.modal-close') || e.target.closest('.modal-close-btn')) {
          modal.remove();
        }
      });

      modal.querySelector('#btnExcelAppend').addEventListener('click', async () => {
        const ok = await this.safeUpdateState((st) => {
          st.teachers = [...rows, ...(st.teachers || [])];
        }, `${rows.length} ta öqituvçi röyxatga qöşildi!`);
        if (ok) { modal.remove(); this.render(); }
      });

      modal.querySelector('#btnExcelReplace').addEventListener('click', async () => {
        const ok = await this.safeUpdateState((st) => {
          st.teachers = rows;
        }, `Öqituvçilar bazasi ${rows.length} ta yozuv bilan yangilandi!`);
        if (ok) { modal.remove(); this.render(); }
      });

      document.body.appendChild(modal);
    },

    downloadSampleExcel() {
      if (!global.XLSX) return;
      const sample = [
        ['T/r', 'F.I.Ş.', 'Qaysi fandan dars beradi', 'Telefon raqami', 'Yaşaş manzili'],
        [1, 'Karimova Dilfuza Muxtorovna', 'Nemis tili', '+998 90 123-45-67', 'Marğilon ş., Navoiy köçasi, 10-uy'],
        [2, 'Aliyev Sardorbek Rustamoviç', 'Matematika', '+998 91 234-56-78', 'Marğilon ş., Mustaqillik köçasi, 25-uy']
      ];
      const ws = global.XLSX.utils.aoa_to_sheet(sample);
      const wb = global.XLSX.utils.book_new();
      global.XLSX.utils.book_append_sheet(wb, ws, 'Uqituvchilar');
      global.XLSX.writeFile(wb, 'namuna_uqituvchilar.xlsx');
    },

    render() {
      if (!this.root) return;
      if (!Storage.isAuthenticated()) {
        this.renderLogin();
        return;
      }

      const state = Storage.getState();
      const menu = [
        { id: 'stat', label: 'Statistika', icon: 'chart' },
        { id: 'news', label: 'Yangiliklar va Tadbirlar', icon: 'newspaper' },
        { id: 'teachers', label: 'Öqituvçilar bazasi', icon: 'users' },
        { id: 'gallery', label: 'Fotogalereya', icon: 'image' },
        { id: 'texts', label: 'Sahifadagi matnlarni tahrirlaş', icon: 'edit' },
        { id: 'security', label: 'Sozlamalar (Xavfsizlik)', icon: 'shield' }
      ];

      let bodyHtml = '';
      if (this.tab === 'news') bodyHtml = this.renderNewsTab(state);
      else if (this.tab === 'teachers') bodyHtml = this.renderTeachersTab(state);
      else if (this.tab === 'gallery') bodyHtml = this.renderGalleryTab(state);
      else if (this.tab === 'texts') bodyHtml = this.renderTextsTab(state);
      else if (this.tab === 'security') bodyHtml = this.renderSecurityTab(state);
      else bodyHtml = this.renderStatTab(state);

      const currentTitle = (menu.find((m) => m.id === this.tab) || menu[0]).label;
      const stStatus = Storage.getStorageStatus ? Storage.getStorageStatus() : { persistent: true, checked: false };
      let storageWarningHtml = '';
      if (stStatus.checked && stStatus.persistent === false) {
        let warnText = 'Diqqat: Markaziy server (/api/state) topilmadi. Özgarışlar faqat uşbu brauzer xotirasida saqlanmoqda.';
        if (stStatus.mode === 'file-protocol') {
          warnText = 'Diqqat: Sayt mahalliy fayl (file://) sifatida oçilgan. Umumiy saqlaş uçun serverni (start-server.bat / server.ps1) işga tuşiring.';
        } else if (stStatus.mode === 'supabase-readonly') {
          warnText = 'Diqqat: Supabase bazasi faqat öqiş rejimida! Özgarişlarni saqlaş uçun Vercel Environment Variables ga SUPABASE_SERVICE_ROLE_KEY ni kiriting.';
        } else if (stStatus.mode === 'supabase-error') {
          warnText = 'Diqqat: Supabase bazasiga ulanişda xatolik: ' + (stStatus.error || 'jadvallar yaratilmagan bölişi mumkin (supabase/schema.sql ni işga tuşiring).');
        } else if (stStatus.mode === 'tmp') {
          warnText = 'Diqqat: Markaziy baza (Supabase) ulanmagan! Özgarişlar doimiy saqlanişi uçun Vercel Environment Variables ga SUPABASE_URL va SUPABASE_SERVICE_ROLE_KEY ni kiriting.';
        }
        storageWarningHtml = `<div class="alert-error" style="margin-bottom:18px;">${escapeHtml(warnText)}</div>`;
      }
      const storageBadgeHtml = stStatus.checked && stStatus.persistent
        ? `<span class="pill-badge" style="background:#dcfce7; color:#166534; font-weight:700;">${stStatus.mode === 'supabase' ? 'Supabase ulangan' : 'Markaziy baza ulangan'}</span>`
        : '';

      this.root.innerHTML = `
        <div class="admin-layout">
          <div class="sidebar-backdrop ${this.sidebarOpen ? 'open' : ''}" id="sidebarBackdrop"></div>
          <aside class="admin-sidebar ${this.sidebarOpen ? 'open' : ''}">
            <div class="sidebar-brand">
              <img src="assets/images/school-logo.jpg" alt="6-maktab" />
              <div>
                <div class="sidebar-brand-title">6-maktab Admin</div>
                <div class="sidebar-brand-sub">V.K. Rentgen • Marğilon</div>
              </div>
            </div>

            <nav class="sidebar-nav">
              ${menu
                .map(
                  (m) => `
                <button type="button" class="sidebar-link ${this.tab === m.id ? 'active' : ''}" data-sidebar-tab="${m.id}">
                  ${icon(m.icon)}
                  <span>${escapeHtml(m.label)}</span>
                </button>`
                )
                .join('')}
            </nav>

            <div class="sidebar-footer">
              <a href="index.html" class="sidebar-link">
                ${icon('external')} <span>Sahifani köriş</span>
              </a>
              <button type="button" class="sidebar-link" id="btnLogout" style="color:#fda4af;">
                ${icon('logout')} <span>Çiqiş</span>
              </button>
            </div>
          </aside>

          <div class="admin-main">
            <header class="admin-topbar">
              <div class="admin-topbar-left">
                <button type="button" class="mobile-menu-btn" id="adminSidebarToggle">${icon('menu')}</button>
                <h1 class="admin-page-title">${escapeHtml(currentTitle)}</h1>
              </div>
              <div class="admin-topbar-actions">
                ${storageBadgeHtml}
                <a href="index.html" target="_blank" class="btn btn-outline btn-sm">${icon('external')} Sahifaga ötiş</a>
              </div>
            </header>
            <div class="admin-content">
              ${storageWarningHtml}
              ${bodyHtml}
            </div>
          </div>
        </div>
      `;

      this.bindEvents(state);
    },

    bindEvents(state) {
      this.root.querySelectorAll('[data-sidebar-tab]').forEach((btn) => {
        btn.addEventListener('click', () => this.setTab(btn.getAttribute('data-sidebar-tab')));
      });
      this.root.querySelectorAll('[data-goto-tab]').forEach((btn) => {
        btn.addEventListener('click', () => this.setTab(btn.getAttribute('data-goto-tab')));
      });

      const sbToggle = this.root.querySelector('#adminSidebarToggle');
      if (sbToggle) sbToggle.addEventListener('click', () => { this.sidebarOpen = !this.sidebarOpen; this.render(); });
      const sbBack = this.root.querySelector('#sidebarBackdrop');
      if (sbBack) sbBack.addEventListener('click', () => { this.sidebarOpen = false; this.render(); });
      const logoutBtn = this.root.querySelector('#btnLogout');
      if (logoutBtn) logoutBtn.addEventListener('click', () => { Storage.setAuthenticated(false); this.render(); });

      const analyticsDl = this.root.querySelector('#btnDownloadAnalyticsExcel');
      if (analyticsDl) analyticsDl.addEventListener('click', () => this.downloadAnalyticsExcel());

      // News Tab Events
      const addNewsBtn = this.root.querySelector('#btnAddNews');
      if (addNewsBtn) addNewsBtn.addEventListener('click', () => { this.initNewsDraft(); this.render(); });

      this.root.querySelectorAll('[data-edit-news]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const post = (state.news || []).find((n) => n.id === btn.getAttribute('data-edit-news'));
          if (post) { this.initNewsDraft(post); this.render(); }
        });
      });

      this.root.querySelectorAll('[data-del-news]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Uşbu postni öçirişni tasdiqlaysizmi?')) return;
          const id = btn.getAttribute('data-del-news');
          const ok = await this.safeUpdateState((st) => { st.news = st.news.filter((n) => n.id !== id); }, 'Post öçirildi');
          if (ok) this.render();
        });
      });

      if (this.newsDraft) {
        const syncCurrentNewsInputs = () => {
          const catSelectEl = this.root.querySelector('#newsCategorySelect');
          const customCatEl = this.root.querySelector('#newsCustomCategory');
          const dateEl = this.root.querySelector('#newsDate');
          const titleEl = this.root.querySelector('#newsTitleInput');
          const contentEl = this.root.querySelector('#newsContentInput');
          const videoUrlEl = this.root.querySelector('#newsVideoUrl');

          if (catSelectEl) {
            if (catSelectEl.value === '__custom__') {
              this.isCustomCategory = true;
              if (customCatEl) {
                this.customCategoryText = customCatEl.value;
                this.newsDraft.category = customCatEl.value.trim();
              }
            } else {
              this.isCustomCategory = false;
              this.newsDraft.category = catSelectEl.value;
            }
          }
          if (dateEl) this.newsDraft.date = dateEl.value;
          if (titleEl) this.newsDraft.title[this.newsFormLang] = titleEl.value;
          if (contentEl) this.newsDraft.content[this.newsFormLang] = contentEl.value;
          if (videoUrlEl) this.newsDraft.videoUrl = videoUrlEl.value.trim();
        };

        const catSelectEl = this.root.querySelector('#newsCategorySelect');
        const customWrap = this.root.querySelector('#customCategoryWrap');
        const customInput = this.root.querySelector('#newsCustomCategory');
        if (catSelectEl) {
          catSelectEl.addEventListener('change', () => {
            if (catSelectEl.value === '__custom__') {
              this.isCustomCategory = true;
              if (customWrap) customWrap.classList.remove('hidden');
              if (customInput) customInput.focus();
            } else {
              this.isCustomCategory = false;
              this.newsDraft.category = catSelectEl.value;
              delete this.newsDraft.categoryLabels;
              if (customWrap) customWrap.classList.add('hidden');
            }
          });
        }
        if (customInput) {
          customInput.addEventListener('input', () => {
            this.customCategoryText = customInput.value;
            this.newsDraft.category = customInput.value.trim();
          });
        }

        this.root.querySelectorAll('#cancelNewsEdit, #cancelNewsEdit2').forEach((b) => {
          b.addEventListener('click', () => { this.newsDraft = null; this.editingNewsId = null; this.render(); });
        });

        this.root.querySelectorAll('[data-news-lang]').forEach((btn) => {
          btn.addEventListener('click', () => {
            syncCurrentNewsInputs();
            this.newsFormLang = btn.getAttribute('data-news-lang');
            this.render();
          });
        });

        const autoTrBtn = this.root.querySelector('#btnAutoTranslateNews');
        if (autoTrBtn) {
          autoTrBtn.addEventListener('click', async () => {
            syncCurrentNewsInputs();
            const uzTitle = (this.newsDraft.title.uz || '').trim();
            const uzContent = (this.newsDraft.content.uz || '').trim();
            if (!uzTitle && !uzContent) {
              this.toast('Avval Özbekça sarlavha yoki matnni kiriting!', true);
              return;
            }
            autoTrBtn.disabled = true;
            autoTrBtn.textContent = 'Tarjima qilinmoqda...';
            try {
              const [trTitle, trContent] = await Promise.all([
                translateAll(uzTitle),
                translateAll(uzContent)
              ]);
              this.newsDraft.title.ru = trTitle.ru;
              this.newsDraft.title.en = trTitle.en;
              this.newsDraft.title.de = trTitle.de;
              this.newsDraft.content.ru = trContent.ru;
              this.newsDraft.content.en = trContent.en;
              this.newsDraft.content.de = trContent.de;
              this.toast('Rus, Ingliz va Nemis tillariga muvaffaqiyatli tarjima qilindi!');
              this.render();
            } catch (err) {
              this.toast('Tarjima qilişda xatolik yuz berdi', true);
              autoTrBtn.disabled = false;
            }
          });
        }

        const imgInput = this.root.querySelector('#newsImagesInput');
        if (imgInput) {
          imgInput.addEventListener('change', async (e) => {
            syncCurrentNewsInputs();
            const files = Array.from(e.target.files || []);
            if (!files.length) return;
            this.toast('Rasmlar yuklanmoqda...');
            try {
              for (const f of files) {
                const dataUrl = await compressImageFile(f, 1400, 0.82);
                let finalSrc = dataUrl;
                if (Storage.uploadMedia) {
                  const res = await Storage.uploadMedia(dataUrl, 'news', f.name || 'news.jpg');
                  if (res && res.url) finalSrc = res.url;
                }
                this.newsDraft.images.push(finalSrc);
              }
              this.toast('Rasmlar yuklandi');
            } catch (err) {
              this.toast((err && err.message) || 'Rasm yuklaşda xatolik', true);
            }
            this.render();
          });
        }

        this.root.querySelectorAll('[data-rm-news-img]').forEach((btn) => {
          btn.addEventListener('click', () => {
            syncCurrentNewsInputs();
            const idx = Number(btn.getAttribute('data-rm-news-img'));
            this.newsDraft.images.splice(idx, 1);
            this.render();
          });
        });

        const videoFileInput = this.root.querySelector('#newsVideoFile');
        if (videoFileInput) {
          videoFileInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            syncCurrentNewsInputs();
            this.toast('Video fayl yuklanmoqda...');
            try {
              if (Storage.uploadMedia) {
                const res = await Storage.uploadMedia(file, 'videos', file.name || 'video.mp4');
                if (!res.uploaded && file.size > 3 * 1024 * 1024) {
                  this.toast('Katta video faylni saqlaş uçun Supabase ulanişi zarur!', true);
                  return;
                }
                this.newsDraft.videoData = res.url;
              } else {
                this.newsDraft.videoData = await readFileAsDataUrl(file);
              }
              this.toast('Video fayl yuklandi');
            } catch (err) {
              this.toast((err && err.message) || 'Video yuklaşda xatolik', true);
            }
            this.render();
          });
        }

        const clearVidBtn = this.root.querySelector('#clearNewsVideoFile');
        if (clearVidBtn) {
          clearVidBtn.addEventListener('click', () => {
            syncCurrentNewsInputs();
            this.newsDraft.videoData = '';
            this.render();
          });
        }

        const form = this.root.querySelector('#newsEditorForm');
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          syncCurrentNewsInputs();
          if (this.isCustomCategory && !this.newsDraft.category) {
            this.toast('Qölda yoziladigan rukn nomini kiriting!', true);
            return;
          }
          if (!this.newsDraft.title.uz.trim()) {
            this.toast('Kamida Özbekça sarlavhani kiriting!', true);
            return;
          }

          if (this.isCustomCategory && this.newsDraft.category) {
            this.newsDraft.categoryLabels = await translateAll(this.newsDraft.category);
          } else {
            delete this.newsDraft.categoryLabels;
          }

          const autoSave = this.root.querySelector('#autoTranslateOnSave').checked;
          if (autoSave) {
            const needsTitle = !this.newsDraft.title.ru.trim() || !this.newsDraft.title.en.trim() || !this.newsDraft.title.de.trim();
            const needsContent = !this.newsDraft.content.ru.trim() || !this.newsDraft.content.en.trim() || !this.newsDraft.content.de.trim();
            if (needsTitle) {
              const trT = await translateAll(this.newsDraft.title.uz);
              if (!this.newsDraft.title.ru.trim()) this.newsDraft.title.ru = trT.ru;
              if (!this.newsDraft.title.en.trim()) this.newsDraft.title.en = trT.en;
              if (!this.newsDraft.title.de.trim()) this.newsDraft.title.de = trT.de;
            }
            if (needsContent && this.newsDraft.content.uz.trim()) {
              const trC = await translateAll(this.newsDraft.content.uz);
              if (!this.newsDraft.content.ru.trim()) this.newsDraft.content.ru = trC.ru;
              if (!this.newsDraft.content.en.trim()) this.newsDraft.content.en = trC.en;
              if (!this.newsDraft.content.de.trim()) this.newsDraft.content.de = trC.de;
            }
          }

          const finalPost = this.newsDraft;
          const ok = await this.safeUpdateState((st) => {
            const idx = st.news.findIndex((x) => x.id === finalPost.id);
            if (idx >= 0) st.news[idx] = finalPost;
            else st.news.unshift(finalPost);
          }, 'Yangilik muvaffaqiyatli saqlandi!');
          if (!ok) return;
          this.newsDraft = null;
          this.editingNewsId = null;
          this.isCustomCategory = false;
          this.customCategoryText = '';
          this.render();
        });
      }

      // Teachers Tab Events
      const excelInput = this.root.querySelector('#excelFileInput');
      if (excelInput) {
        excelInput.addEventListener('change', (e) => {
          const f = e.target.files[0];
          if (f) this.parseExcelFile(f);
        });
      }

      const excelDrop = this.root.querySelector('#excelDropzone');
      if (excelDrop) {
        excelDrop.addEventListener('dragover', (e) => { e.preventDefault(); excelDrop.classList.add('dragover'); });
        excelDrop.addEventListener('dragleave', () => excelDrop.classList.remove('dragover'));
        excelDrop.addEventListener('drop', (e) => {
          e.preventDefault();
          excelDrop.classList.remove('dragover');
          const f = e.dataTransfer.files[0];
          if (f) this.parseExcelFile(f);
        });
      }

      const sampleBtn = this.root.querySelector('#btnDownloadSampleExcel');
      if (sampleBtn) sampleBtn.addEventListener('click', () => this.downloadSampleExcel());

      const addTchBtn = this.root.querySelector('#btnAddTeacherModal');
      if (addTchBtn) addTchBtn.addEventListener('click', () => this.openTeacherModal(null));

      const globalTchToggle = this.root.querySelector('#toggleGlobalTeachers');
      if (globalTchToggle) {
        globalTchToggle.addEventListener('change', async (e) => {
          const checked = e.target.checked;
          const ok = await this.safeUpdateState(
            (st) => { st.settings.showTeachersSection = checked; },
            checked ? 'Öqituvçilar bölimi sahifada yoqildi' : 'Öqituvçilar bölimi sahifadan yaşirildi'
          );
          if (!ok) this.render();
        });
      }

      const showAllBtn = this.root.querySelector('#btnShowAllTeachers');
      if (showAllBtn) {
        showAllBtn.addEventListener('click', async () => {
          const ok = await this.safeUpdateState((st) => { st.teachers.forEach((t) => (t.visible = true)); }, 'Barça öqituvçilar körinadigan qilindi');
          if (ok) this.render();
        });
      }

      const hideAllBtn = this.root.querySelector('#btnHideAllTeachers');
      if (hideAllBtn) {
        hideAllBtn.addEventListener('click', async () => {
          const ok = await this.safeUpdateState((st) => { st.teachers.forEach((t) => (t.visible = false)); }, 'Barça öqituvçilar sahifadan yaşirildi');
          if (ok) this.render();
        });
      }

      const adminTchSearch = this.root.querySelector('#adminTeacherSearch');
      if (adminTchSearch) {
        adminTchSearch.addEventListener('input', (e) => {
          this.teacherSearch = e.target.value;
          const pos = e.target.selectionStart;
          this.render();
          const next = this.root.querySelector('#adminTeacherSearch');
          if (next) { next.focus(); next.setSelectionRange(pos, pos); }
        });
      }

      this.root.querySelectorAll('[data-toggle-teacher]').forEach((chk) => {
        chk.addEventListener('change', async () => {
          const id = chk.getAttribute('data-toggle-teacher');
          const vis = chk.checked;
          const ok = await this.safeUpdateState((st) => {
            const t = st.teachers.find((x) => x.id === id);
            if (t) t.visible = vis;
          }, vis ? 'Ustoz sahifada körinadi' : 'Ustoz sahifadan yaşirildi');
          if (!ok) this.render();
        });
      });

      this.root.querySelectorAll('[data-edit-teacher]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const t = state.teachers.find((x) => x.id === btn.getAttribute('data-edit-teacher'));
          if (t) this.openTeacherModal(t);
        });
      });

      this.root.querySelectorAll('[data-del-teacher]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Uşbu öqituvçini bazadan öçirasizmi?')) return;
          const id = btn.getAttribute('data-del-teacher');
          const ok = await this.safeUpdateState((st) => { st.teachers = st.teachers.filter((x) => x.id !== id); }, 'Öqituvçi öçirildi');
          if (ok) this.render();
        });
      });

      // Gallery Tab Events
      const galFiles = this.root.querySelector('#galFilesInput');
      if (galFiles) {
        galFiles.addEventListener('change', async (e) => {
          const files = Array.from(e.target.files || []);
          if (!files.length) return;
          const album = this.root.querySelector('#galAlbum').value.trim() || 'Maktab hayoti';
          const titleUz = this.root.querySelector('#galTitleUz').value.trim() || album;
          this.toast('Rasmlar yuklanmoqda...');
          try {
            const trTitle = await translateAll(titleUz);

            const newItems = [];
            for (const f of files) {
              const compressed = await compressImageFile(f, 1400, 0.84);
              let src = compressed;
              if (Storage.uploadMedia) {
                const res = await Storage.uploadMedia(compressed, 'gallery', f.name || 'gallery.jpg');
                if (res && res.url) src = res.url;
              }
              newItems.push({
                id: uid('gal'),
                album,
                src,
                date: new Date().toISOString().slice(0, 10),
                title: trTitle
              });
            }

            const ok = await this.safeUpdateState((st) => { st.gallery = [...newItems, ...(st.gallery || [])]; }, `${newItems.length} ta rasm galereyaga qöşildi!`);
            if (ok) this.render();
          } catch (err) {
            this.toast((err && err.message) || 'Galereyaga yuklaşda xatolik', true);
          }
        });
      }

      this.root.querySelectorAll('[data-del-gallery]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Rasmni galereyadan öçirasizmi?')) return;
          const id = btn.getAttribute('data-del-gallery');
          const ok = await this.safeUpdateState((st) => { st.gallery = st.gallery.filter((g) => g.id !== id); }, 'Rasm öçirildi');
          if (ok) this.render();
        });
      });

      // Texts & Socials Tab Events
      const heroBgUrlEl = this.root.querySelector('#heroBgUrl');
      const heroBgPreviewEl = this.root.querySelector('#heroBgPreview');
      const heroBgFileEl = this.root.querySelector('#heroBgFile');
      const resetHeroBgBtn = this.root.querySelector('#btnResetHeroBg');

      const aboutBgUrlEl = this.root.querySelector('#aboutBgUrl');
      const aboutBgPreviewEl = this.root.querySelector('#aboutBgPreview');
      const aboutBgFileEl = this.root.querySelector('#aboutBgFile');
      const resetAboutBgBtn = this.root.querySelector('#btnResetAboutBg');

      if (heroBgUrlEl) {
        heroBgUrlEl.addEventListener('input', () => {
          this.heroBgDraft = heroBgUrlEl.value;
          if (heroBgPreviewEl) heroBgPreviewEl.src = heroBgUrlEl.value.trim() || DEFAULT_HERO_BG;
        });
      }
      if (heroBgFileEl) {
        heroBgFileEl.addEventListener('change', async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          try {
            const compressed = await compressImageFile(file, 1400, 0.80);
            let finalUrl = compressed;
            if (Storage.uploadMedia) {
              const res = await Storage.uploadMedia(compressed, 'backgrounds', file.name || 'hero-bg.jpg');
              if (res && res.url) finalUrl = res.url;
            }
            this.heroBgDraft = finalUrl;
            if (heroBgUrlEl) heroBgUrlEl.value = finalUrl;
            if (heroBgPreviewEl) heroBgPreviewEl.src = finalUrl;
            this.toast('Hero rasmi yuklandi — “Saqlaş” tugmasini bosing');
          } catch (err) {
            this.toast((err && err.message) || 'Hero rasmini yuklaşda xatolik', true);
          }
        });
      }
      if (resetHeroBgBtn) {
        resetHeroBgBtn.addEventListener('click', () => {
          this.heroBgDraft = DEFAULT_HERO_BG;
          if (heroBgUrlEl) heroBgUrlEl.value = DEFAULT_HERO_BG;
          if (heroBgPreviewEl) heroBgPreviewEl.src = DEFAULT_HERO_BG;
          this.toast('Asl Hero rasmi tanlandi — “Saqlaş” tugmasini bosing');
        });
      }

      if (aboutBgUrlEl) {
        aboutBgUrlEl.addEventListener('input', () => {
          this.aboutBgDraft = aboutBgUrlEl.value;
          if (aboutBgPreviewEl) aboutBgPreviewEl.src = aboutBgUrlEl.value.trim() || DEFAULT_ABOUT_BG;
        });
      }
      if (aboutBgFileEl) {
        aboutBgFileEl.addEventListener('change', async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          try {
            const compressed = await compressImageFile(file, 1400, 0.80);
            let finalUrl = compressed;
            if (Storage.uploadMedia) {
              const res = await Storage.uploadMedia(compressed, 'backgrounds', file.name || 'about-bg.jpg');
              if (res && res.url) finalUrl = res.url;
            }
            this.aboutBgDraft = finalUrl;
            if (aboutBgUrlEl) aboutBgUrlEl.value = finalUrl;
            if (aboutBgPreviewEl) aboutBgPreviewEl.src = finalUrl;
            this.toast('Crest bloki rasmi yuklandi — “Saqlaş” tugmasini bosing');
          } catch (err) {
            this.toast((err && err.message) || 'Crest rasmini yuklaşda xatolik', true);
          }
        });
      }
      if (resetAboutBgBtn) {
        resetAboutBgBtn.addEventListener('click', () => {
          this.aboutBgDraft = DEFAULT_ABOUT_BG;
          if (aboutBgUrlEl) aboutBgUrlEl.value = DEFAULT_ABOUT_BG;
          if (aboutBgPreviewEl) aboutBgPreviewEl.src = DEFAULT_ABOUT_BG;
          this.toast('Asl Crest bloki rasmi tanlandi — “Saqlaş” tugmasini bosing');
        });
      }

      const textSearch = this.root.querySelector('#textFieldSearch');
      if (textSearch) {
        textSearch.addEventListener('input', (e) => {
          if (heroBgUrlEl) this.heroBgDraft = heroBgUrlEl.value;
          if (aboutBgUrlEl) this.aboutBgDraft = aboutBgUrlEl.value;
          this.textFilter = e.target.value;
          const pos = e.target.selectionStart;
          this.render();
          const next = this.root.querySelector('#textFieldSearch');
          if (next) { next.focus(); next.setSelectionRange(pos, pos); }
        });
      }

      this.root.querySelectorAll('[data-auto-tr-key]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const key = btn.getAttribute('data-auto-tr-key');
          const uzEl = this.root.querySelector(`[data-text-key="${key}"][data-text-lang="uz"]`);
          const ruEl = this.root.querySelector(`[data-text-key="${key}"][data-text-lang="ru"]`);
          const enEl = this.root.querySelector(`[data-text-key="${key}"][data-text-lang="en"]`);
          if (!uzEl || !uzEl.value.trim()) return;
          btn.disabled = true;
          const tr = await translateAll(uzEl.value);
          if (ruEl) ruEl.value = tr.ru;
          if (enEl) enEl.value = tr.en;
          const deEl = this.root.querySelector(`[data-text-key="${key}"][data-text-lang="de"]`);
          if (deEl) deEl.value = tr.de;
          btn.disabled = false;
          this.toast('Matn RU, EN va DE ga tarjima qilindi (Saqlaş tugmasini bosing)');
        });
      });

      const resetTextsBtn = this.root.querySelector('#btnResetTexts');
      if (resetTextsBtn) {
        resetTextsBtn.addEventListener('click', async () => {
          if (!confirm('Sahifadagi barça matnlar va ijtimoiy tarmoq havolalarini asl holatiga qaytarasizmi?')) return;
          const ok = await this.safeUpdateState((st) => {
            st.texts = createDefaultTexts();
            st.socials = createDefaultSocials();
          }, 'Matnlar asl holatiga qaytarildi');
          if (ok) this.render();
        });
      }

      const textsForm = this.root.querySelector('#textsAndSocialsForm');
      if (textsForm) {
        textsForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const nextHeroBg = heroBgUrlEl ? (heroBgUrlEl.value.trim() || DEFAULT_HERO_BG) : null;
          const nextAboutBg = aboutBgUrlEl ? (aboutBgUrlEl.value.trim() || DEFAULT_ABOUT_BG) : null;
          const ok = await this.safeUpdateState((st) => {
            if (nextHeroBg !== null) st.settings.heroBgImage = nextHeroBg;
            if (nextAboutBg !== null) st.settings.aboutBgImage = nextAboutBg;
            st.socials = (st.socials || []).map((s) => {
              const urlEl = textsForm.querySelector(`[data-social-url="${s.id}"]`);
              const enEl = textsForm.querySelector(`[data-social-enabled="${s.id}"]`);
              return {
                ...s,
                url: urlEl ? urlEl.value.trim() : s.url,
                enabled: enEl ? enEl.checked : s.enabled
              };
            });
            textsForm.querySelectorAll('[data-text-key]').forEach((el) => {
              const k = el.getAttribute('data-text-key');
              const lang = el.getAttribute('data-text-lang');
              if (!st.texts[k]) st.texts[k] = { uz: '', ru: '', en: '', de: '' };
              st.texts[k][lang] = el.value;
            });
          }, 'Sahifa matnlari, rasmlari va ijtimoiy tarmoqlar saqlandi!');
          if (ok) {
            this.heroBgDraft = null;
            this.aboutBgDraft = null;
          }
        });
      }

      // Security Tab Events
      const secForm = this.root.querySelector('#securityForm');
      if (secForm) {
        secForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const newUser = secForm.querySelector('#secNewUser').value.trim();
          const curPass = secForm.querySelector('#secCurrentPass').value;
          const newPass = secForm.querySelector('#secNewPass').value;
          const confPass = secForm.querySelector('#secConfirmPass').value;

          if (!newUser) {
            this.toast('Login böş bölişi mumkin emas!', true);
            return;
          }

          try {
            if (Storage.syncFromServer) await Storage.syncFromServer();
          } catch (_) {}

          const latestState = Storage.getState();
          if (sha256(curPass) !== latestState.settings.adminPasswordHash) {
            this.toast('Joriy parol notöğri!', true);
            return;
          }
          if (newPass !== confPass) {
            this.toast('Yangi parollar mos kelmadi!', true);
            return;
          }

          const ok = await this.safeUpdateState((st) => {
            st.settings.adminUsername = newUser;
            st.settings.adminPasswordHash = sha256(newPass);
          }, 'Login va parol muvaffaqiyatli yangilandi!');
          if (!ok) return;

          Storage.setAuthenticated(true);
          secForm.reset();
          this.render();
        });
      }
    }
  };

  global.AdminApp = AdminApp;
})(window);
