// Unified persistent storage: IndexedDB + optional local server (/api/state) + BroadcastChannel sync
(function (global) {
  'use strict';

  const DB_NAME = 'RentgenSchoolDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'app_data';
  const STATE_KEY = 'school_state_v1';
  const LANG_KEY = 'rentgen6_lang';
  const AUTH_KEY = 'rentgen6_admin_session';
  const SYNC_KEY = 'rentgen6_last_sync';

  let cachedState = null;
  let serverSyncAvailable = null; // null = unknown, true/false after probe
  const listeners = new Set();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('rentgen6_sync') : null;

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
    });
  }

  async function idbGet(key) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      try {
        const raw = global.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
      } catch (__) {
        return null;
      }
    }
  }

  async function idbSet(key, val) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(val, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      // Fallback to localStorage if IndexedDB fails
      try {
        global.localStorage.setItem(key, JSON.stringify(val));
      } catch (__) {
        // Ignore quota overflow in fallback
      }
    }
  }

  async function tryFetchServerState() {
    if (global.location.protocol === 'file:' || serverSyncAvailable === false) return null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1800);
      const res = await fetch('/api/state', { method: 'GET', signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (res.ok) {
        serverSyncAvailable = true;
        const data = await res.json();
        if (data && data.texts && data.settings) return data;
        return null;
      }
      serverSyncAvailable = false;
      return null;
    } catch (_) {
      serverSyncAvailable = false;
      return null;
    }
  }

  async function tryPushServerState(state) {
    if (global.location.protocol === 'file:' || serverSyncAvailable === false) return;
    try {
      await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
      });
    } catch (_) {
      // Silently stay client-side
    }
  }

  function migrateToV2(state) {
    if (!state || state.version >= 2) return state;
    const toNew = global.SchoolTranslator && global.SchoolTranslator.toNewUzbekAlphabet
      ? global.SchoolTranslator.toNewUzbekAlphabet
      : (s) => s;
    const defTexts = global.SchoolDefaults.createDefaultTexts();

    if (state.texts) {
      Object.keys(state.texts).forEach((k) => {
        if (state.texts[k] && typeof state.texts[k].uz === 'string') {
          state.texts[k].uz = toNew(state.texts[k].uz);
        }
      });
      // Update VEB-PORTAL -> VEB-SAHIFA if still using default wording
      if (state.texts.heroBadge && /PORTAL/i.test(state.texts.heroBadge.uz || '')) {
        state.texts.heroBadge = defTexts.heroBadge;
      }
      if (state.texts.footerDesc && /portali/i.test(state.texts.footerDesc.uz || '')) {
        state.texts.footerDesc = defTexts.footerDesc;
      }
    }

    if (Array.isArray(state.news)) {
      state.news = state.news.map((n) => ({
        ...n,
        category: n.category ? toNew(n.category) : n.category,
        title: n.title ? { ...n.title, uz: toNew(n.title.uz || '') } : n.title,
        content: n.content ? { ...n.content, uz: toNew(n.content.uz || '') } : n.content
      }));
    }

    if (Array.isArray(state.teachers)) {
      state.teachers = state.teachers.map((t) => ({
        ...t,
        fullName: toNew(t.fullName || ''),
        subject: toNew(t.subject || ''),
        address: toNew(t.address || '')
      }));
    }

    if (Array.isArray(state.gallery)) {
      state.gallery = state.gallery.map((g) => ({
        ...g,
        album: toNew(g.album || ''),
        title: g.title ? { ...g.title, uz: toNew(g.title.uz || '') } : g.title
      }));
    }

    state.version = 2;
    return state;
  }

  function mergeWithDefaults(loaded) {
    const def = global.SchoolDefaults.createDefaultState();
    if (!loaded || typeof loaded !== 'object') return def;

    const mergedTexts = { ...def.texts };
    if (loaded.texts && typeof loaded.texts === 'object') {
      Object.keys(loaded.texts).forEach((k) => {
        if (loaded.texts[k] && typeof loaded.texts[k] === 'object') {
          mergedTexts[k] = {
            uz: loaded.texts[k].uz !== undefined ? loaded.texts[k].uz : (def.texts[k] ? def.texts[k].uz : ''),
            ru: loaded.texts[k].ru !== undefined ? loaded.texts[k].ru : (def.texts[k] ? def.texts[k].ru : ''),
            en: loaded.texts[k].en !== undefined ? loaded.texts[k].en : (def.texts[k] ? def.texts[k].en : ''),
            de: loaded.texts[k].de !== undefined ? loaded.texts[k].de : (def.texts[k] ? def.texts[k].de : '')
          };
        }
      });
    }

    let mergedNews = Array.isArray(loaded.news) ? loaded.news : def.news;
    if (Array.isArray(mergedNews)) {
      mergedNews = mergedNews.map((n) => {
        const defN = (def.news || []).find((dn) => dn.id === n.id);
        let titleDe = (n.title && n.title.de) || (defN && defN.title && defN.title.de) || '';
        let contentDe = (n.content && n.content.de) || (defN && defN.content && defN.content.de) || '';
        if (n.id === 'news_mx0ml25e_ga0jb') {
          if (!titleDe) titleDe = '✨ Nationale Tracht – der Widerschein unseres Nationalstolzes! ✨';
          if (!contentDe) contentDe = 'Am nächsten gesegneten Freitag fand an der Staatlichen Allgemeinbildenden Schule Nr. 6 der Stadt Margilan eine wunderschöne und lehrreiche Tradition ihre Fortsetzung.\n\nAn dieser wohltätigen Initiative nahmen die Schülerinnen und Schüler der 6. Klassen sowie ihre Klassenlehrer aktiv teil. Während der Veranstaltung besuchten Schulleiter Z.Kh. Iminov und Schulberater F.N. Mavlyanberdiyev die Klassen und würdigten besonders das Engagement der Lernenden in ihren Nationaltrachten, ihren vorbildlichen Anstand und den tiefen Respekt vor nationalen Werten. Die Lernenden zeigten usbekische Herzlichkeit, orientalische Tugendhaftigkeit und den Glanz unserer nationalen Traditionen.\n\nDie Nationaltracht ist nicht einfach nur Kleidung, sondern ein leuchtendes Symbol unserer reichen Geschichte, Kultur und Identität. In jedem Adras- und Atlas-Stoff sowie in den feinen Mustern unserer traditionellen Doppi-Mützen spiegeln sich die reiche Spiritualität und der Nationalstolz unseres Volkes wider. An diesem Tag voller Freude und gehobener Stimmung erstrahlte der Geist nationaler Traditionen an unserer Schule aufs Neue.\n\nMögen unsere nationalen Werte und Traditionen fortbestehen! 🌟👕👗';
        }
        return {
          ...n,
          title: n.title ? { ...n.title, de: titleDe } : n.title,
          content: n.content ? { ...n.content, de: contentDe } : n.content
        };
      });
    }

    let mergedGallery = Array.isArray(loaded.gallery) ? loaded.gallery : def.gallery;
    if (Array.isArray(mergedGallery)) {
      mergedGallery = mergedGallery.map((g) => {
        const defG = (def.gallery || []).find((dg) => dg.id === g.id);
        const titleDe = (g.title && g.title.de) || (defG && defG.title && defG.title.de) || '';
        return {
          ...g,
          title: g.title ? { ...g.title, de: titleDe } : g.title
        };
      });
    }

    return migrateToV2({
      version: loaded.version || 1,
      settings: {
        ...def.settings,
        ...(loaded.settings || {})
      },
      texts: mergedTexts,
      socials: Array.isArray(loaded.socials) && loaded.socials.length ? loaded.socials : def.socials,
      news: mergedNews,
      teachers: Array.isArray(loaded.teachers) ? loaded.teachers : def.teachers,
      gallery: mergedGallery
    });
  }

  function notifyListeners() {
    listeners.forEach((fn) => {
      try {
        fn(cachedState);
      } catch (err) {
        console.error('State listener error:', err);
      }
    });
  }

  async function init() {
    const serverData = await tryFetchServerState();
    const localData = await idbGet(STATE_KEY);

    if (serverData && localData) {
      const sTime = serverData.updatedAt || 0;
      const lTime = localData.updatedAt || 0;
      const picked = sTime >= lTime ? serverData : localData;
      const wasOld = !picked.version || picked.version < 2;
      cachedState = mergeWithDefaults(picked);
      if (wasOld) {
        await idbSet(STATE_KEY, cachedState);
        if (serverSyncAvailable) await tryPushServerState(cachedState);
      }
    } else if (serverData) {
      const wasOld = !serverData.version || serverData.version < 2;
      cachedState = mergeWithDefaults(serverData);
      if (wasOld) {
        await idbSet(STATE_KEY, cachedState);
        if (serverSyncAvailable) await tryPushServerState(cachedState);
      }
    } else if (localData) {
      const wasOld = !localData.version || localData.version < 2;
      cachedState = mergeWithDefaults(localData);
      if (wasOld) {
        await idbSet(STATE_KEY, cachedState);
      }
    } else {
      cachedState = global.SchoolDefaults.createDefaultState();
      await idbSet(STATE_KEY, cachedState);
    }

    if (serverSyncAvailable && !serverData) {
      await tryPushServerState(cachedState);
    }

    return cachedState;
  }

  function getState() {
    if (!cachedState) {
      cachedState = global.SchoolDefaults.createDefaultState();
    }
    return cachedState;
  }

  async function saveState(nextState) {
    nextState.updatedAt = Date.now();
    cachedState = nextState;
    await idbSet(STATE_KEY, cachedState);
    await tryPushServerState(cachedState);
    try {
      global.localStorage.setItem(SYNC_KEY, String(Date.now()));
    } catch (_) {}
    if (channel) {
      try {
        channel.postMessage({ type: 'STATE_UPDATED', ts: Date.now() });
      } catch (_) {}
    }
    notifyListeners();
    return cachedState;
  }

  async function updateState(updater) {
    const current = getState();
    const clone = JSON.parse(JSON.stringify(current));
    const updated = (await updater(clone)) || clone;
    return saveState(updated);
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  // Listen for updates from other tabs (e.g., Admin tab -> Public tab)
  async function reloadFromDb() {
    const fresh = await idbGet(STATE_KEY);
    if (fresh) {
      cachedState = mergeWithDefaults(fresh);
      notifyListeners();
    }
  }

  if (channel) {
    channel.onmessage = (ev) => {
      if (ev.data && ev.data.type === 'STATE_UPDATED') {
        reloadFromDb();
      }
    };
  }
  global.addEventListener('storage', (ev) => {
    if (ev.key === SYNC_KEY) {
      reloadFromDb();
    }
  });

  function getLang() {
    try {
      const saved = global.localStorage.getItem(LANG_KEY);
      return ['uz', 'ru', 'en'].includes(saved) ? saved : 'uz';
    } catch (_) {
      return 'uz';
    }
  }

  function setLang(lang) {
    if (!['uz', 'ru', 'en'].includes(lang)) return;
    try {
      global.localStorage.setItem(LANG_KEY, lang);
    } catch (_) {}
  }

  function isAuthenticated() {
    try {
      const token = global.sessionStorage.getItem(AUTH_KEY) || global.localStorage.getItem(AUTH_KEY);
      if (!token) return false;
      const st = getState();
      return token === st.settings.adminUsername + ':' + st.settings.adminPasswordHash.slice(0, 16);
    } catch (_) {
      return false;
    }
  }

  function setAuthenticated(authenticated) {
    try {
      if (!authenticated) {
        global.sessionStorage.removeItem(AUTH_KEY);
        global.localStorage.removeItem(AUTH_KEY);
        return;
      }
      const st = getState();
      const token = st.settings.adminUsername + ':' + st.settings.adminPasswordHash.slice(0, 16);
      global.sessionStorage.setItem(AUTH_KEY, token);
      global.localStorage.setItem(AUTH_KEY, token);
    } catch (_) {}
  }

  function getPublicTeachers(state) {
    const st = state || getState();
    if (!st.settings || st.settings.showTeachersSection === false) return [];
    return (st.teachers || [])
      .filter((t) => t.visible !== false)
      .map((t) => ({
        id: t.id,
        fullName: t.fullName,
        subject: t.subject,
        photo: t.photo || ''
        // Strict privacy rule: NEVER expose phone, address, or personal details publicly
      }));
  }

  global.SchoolStorage = {
    init,
    getState,
    saveState,
    updateState,
    subscribe,
    getLang,
    setLang,
    isAuthenticated,
    setAuthenticated,
    getPublicTeachers
  };
})(window);
