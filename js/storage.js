// Unified central storage: Central server (/api/state) as source of truth + IndexedDB cache + cross-tab sync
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
  let storageStatus = { mode: 'unknown', persistent: null, checked: false };
  let inFlightSync = null;
  let lastSyncCheckAt = 0;
  let idbUnavailable = false;

  const listeners = new Set();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('rentgen6_sync') : null;

  function openDb() {
    return new Promise((resolve, reject) => {
      if (idbUnavailable || !global.indexedDB) {
        idbUnavailable = true;
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          idbUnavailable = true;
          reject(new Error('IndexedDB timeout'));
        }
      }, 1000);
      try {
        const req = global.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(req.result);
          }
        };
        req.onerror = () => {
          if (!settled) {
            settled = true;
            idbUnavailable = true;
            clearTimeout(timer);
            reject(req.error || new Error('IndexedDB open error'));
          }
        };
        req.onblocked = () => {
          if (!settled) {
            settled = true;
            idbUnavailable = true;
            clearTimeout(timer);
            reject(new Error('IndexedDB blocked'));
          }
        };
      } catch (err) {
        if (!settled) {
          settled = true;
          idbUnavailable = true;
          clearTimeout(timer);
          reject(err);
        }
      }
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
      try {
        global.localStorage.setItem(key, JSON.stringify(val));
      } catch (__) {
        // Ignore quota overflow in fallback
      }
    }
  }

  async function tryFetchServerState() {
    if (global.location.protocol === 'file:') {
      serverSyncAvailable = false;
      storageStatus = { mode: 'file-protocol', persistent: false, checked: true };
      return null;
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch('/api/state?_t=' + Date.now(), {
        method: 'GET',
        signal: ctrl.signal,
        cache: 'no-store'
      });
      clearTimeout(timer);

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && contentType.includes('application/json')) {
        serverSyncAvailable = true;
        const modeHdr = res.headers.get('x-storage-mode') || 'server';
        const persHdr = res.headers.get('x-storage-persistent');
        storageStatus = {
          mode: modeHdr,
          persistent: persHdr === null ? true : persHdr !== 'false',
          checked: true
        };
        const data = await res.json();
        if (data && data.texts && data.settings) return data;
        return null;
      }

      if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
        serverSyncAvailable = false;
        storageStatus = { mode: 'local-only', persistent: false, checked: true };
      }
      return null;
    } catch (_) {
      if (serverSyncAvailable === null) {
        serverSyncAvailable = false;
        storageStatus = { mode: 'offline', persistent: false, checked: true };
      }
      return null;
    }
  }

  async function tryFetchStaticSeed() {
    if (global.location.protocol === 'file:') return null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      const res = await fetch('data/db.json?_t=' + Date.now(), {
        method: 'GET',
        signal: ctrl.signal,
        cache: 'no-store'
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const text = (await res.text()).replace(/^\uFEFF/, '');
      const data = JSON.parse(text);
      if (data && data.texts && data.settings) return data;
      return null;
    } catch (_) {
      return null;
    }
  }

  async function tryPushServerState(state) {
    if (global.location.protocol === 'file:') {
      storageStatus = { mode: 'file-protocol', persistent: false, checked: true };
      return { ok: false, noBackend: true };
    }

    let res;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      res = await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
        signal: ctrl.signal
      });
      clearTimeout(timer);
    } catch (err) {
      if (serverSyncAvailable) {
        throw new Error('Markaziy serverga ulanib bölmadi. Iltimos, qayta urinib köring.');
      }
      storageStatus = { mode: 'local-only', persistent: false, checked: true };
      return { ok: false, noBackend: true };
    }

    if (res.ok) {
      let info = {};
      try {
        info = await res.json();
      } catch (_) {}
      serverSyncAvailable = true;
      storageStatus = {
        mode: info.storage || res.headers.get('x-storage-mode') || 'server',
        persistent: info.persistent !== false && res.headers.get('x-storage-persistent') !== 'false',
        checked: true
      };
      return { ok: true, persistent: storageStatus.persistent, mode: storageStatus.mode };
    }

    if (res.status === 404 || res.status === 405) {
      serverSyncAvailable = false;
      storageStatus = { mode: 'local-only', persistent: false, checked: true };
      return { ok: false, noBackend: true };
    }

    if (res.status === 413) {
      throw new Error('Yuklangan rasm yoki ma’lumot hajmi juda katta! Kiçikroq rasm tanlang yoki rasm URL manzilini kiriting.');
    }

    let errMsg = `Server xatoligi (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson && errJson.error) errMsg = errJson.error;
    } catch (_) {}
    throw new Error('Markaziy serverga saqlaşda xatolik: ' + errMsg);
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

      // Preserve existing schoolFullName as initial Crest caption if aboutBadgeText wasn't saved yet
      if (!loaded.texts.aboutBadgeText && loaded.texts.schoolFullName) {
        mergedTexts.aboutBadgeText = { ...mergedTexts.schoolFullName };
      }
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

    const loadedSettings = loaded.settings || {};
    const mergedSettings = {
      ...def.settings,
      ...loadedSettings,
      heroBgImage: loadedSettings.heroBgImage || def.settings.heroBgImage,
      aboutBgImage: loadedSettings.aboutBgImage || def.settings.aboutBgImage
    };

    const defAnalytics = (global.SchoolDefaults.createDefaultAnalytics && global.SchoolDefaults.createDefaultAnalytics()) || { daily: {}, monthly: {}, yearly: {}, sections: { daily: {}, monthly: {}, yearly: {} } };
    const la = loaded.analytics || {};
    const mergedAnalytics = {
      daily: la.daily && typeof la.daily === 'object' ? la.daily : defAnalytics.daily,
      monthly: la.monthly && typeof la.monthly === 'object' ? la.monthly : defAnalytics.monthly,
      yearly: la.yearly && typeof la.yearly === 'object' ? la.yearly : defAnalytics.yearly,
      sections: {
        daily: (la.sections && la.sections.daily && typeof la.sections.daily === 'object') ? la.sections.daily : defAnalytics.sections.daily,
        monthly: (la.sections && la.sections.monthly && typeof la.sections.monthly === 'object') ? la.sections.monthly : defAnalytics.sections.monthly,
        yearly: (la.sections && la.sections.yearly && typeof la.sections.yearly === 'object') ? la.sections.yearly : defAnalytics.sections.yearly
      }
    };

    return migrateToV2({
      version: loaded.version || 1,
      updatedAt: loaded.updatedAt || 0,
      settings: mergedSettings,
      texts: mergedTexts,
      socials: Array.isArray(loaded.socials) && loaded.socials.length ? loaded.socials : def.socials,
      news: mergedNews,
      teachers: Array.isArray(loaded.teachers) ? loaded.teachers : def.teachers,
      gallery: mergedGallery,
      analytics: mergedAnalytics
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
    lastSyncCheckAt = Date.now();

    if (serverData) {
      // Central server is always the single source of truth across all browsers/accounts/devices
      const wasOld = !serverData.version || serverData.version < 2;
      cachedState = mergeWithDefaults(serverData);
      await idbSet(STATE_KEY, cachedState);
      if (wasOld) {
        try {
          await tryPushServerState(cachedState);
        } catch (_) {}
      }
      return cachedState;
    }

    const staticSeed = await tryFetchStaticSeed();
    const localData = await idbGet(STATE_KEY);

    if (serverSyncAvailable === true) {
      const seed = staticSeed || localData || global.SchoolDefaults.createDefaultState();
      cachedState = mergeWithDefaults(seed);
      await idbSet(STATE_KEY, cachedState);
      try {
        await tryPushServerState(cachedState);
      } catch (_) {}
      return cachedState;
    }

    // No central API available (e.g., file:// or static-only server)
    const fallback = localData || staticSeed || global.SchoolDefaults.createDefaultState();
    const wasOld = !fallback.version || fallback.version < 2;
    cachedState = mergeWithDefaults(fallback);
    if (wasOld || !localData) {
      await idbSet(STATE_KEY, cachedState);
    }
    return cachedState;
  }

  async function syncFromServer() {
    if (global.location.protocol === 'file:') return getState();
    if (inFlightSync) return inFlightSync;

    inFlightSync = (async () => {
      const serverData = await tryFetchServerState();
      lastSyncCheckAt = Date.now();
      if (serverData) {
        const merged = mergeWithDefaults(serverData);
        const changed =
          !cachedState ||
          cachedState.updatedAt !== merged.updatedAt ||
          cachedState.settings.adminUsername !== merged.settings.adminUsername ||
          cachedState.settings.adminPasswordHash !== merged.settings.adminPasswordHash;
        cachedState = merged;
        await idbSet(STATE_KEY, cachedState);
        if (changed) notifyListeners();
      }
      return getState();
    })();

    try {
      return await inFlightSync;
    } finally {
      inFlightSync = null;
    }
  }

  function getState() {
    if (!cachedState) {
      cachedState = global.SchoolDefaults.createDefaultState();
    }
    return cachedState;
  }

  async function saveState(nextState) {
    nextState.updatedAt = Date.now();
    await tryPushServerState(nextState);
    cachedState = nextState;
    await idbSet(STATE_KEY, cachedState);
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
    try {
      await syncFromServer();
    } catch (_) {}
    const current = getState();
    const clone = JSON.parse(JSON.stringify(current));
    const updated = (await updater(clone)) || clone;
    return saveState(updated);
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  async function reloadFromDb() {
    if (global.location.protocol !== 'file:') {
      await syncFromServer();
      return;
    }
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

  function maybeAutoSync() {
    if (global.location.protocol === 'file:') return;
    if (Date.now() - lastSyncCheckAt < 4000) return;
    syncFromServer().catch(() => {});
  }

  global.addEventListener('focus', maybeAutoSync);
  if (global.document) {
    global.document.addEventListener('visibilitychange', () => {
      if (global.document.visibilityState === 'visible') {
        maybeAutoSync();
      }
    });
  }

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
      const expected = st.settings.adminUsername + ':' + st.settings.adminPasswordHash.slice(0, 16);
      if (token !== expected) {
        global.sessionStorage.removeItem(AUTH_KEY);
        global.localStorage.removeItem(AUTH_KEY);
        return false;
      }
      return true;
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

  function getStorageStatus() {
    return { ...storageStatus };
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

  function ensureAnalytics(state) {
    const def = (global.SchoolDefaults.createDefaultAnalytics && global.SchoolDefaults.createDefaultAnalytics()) || { daily:{},monthly:{},yearly:{},sections:{daily:{},monthly:{},yearly:{}} };
    if (!state.analytics || typeof state.analytics !== 'object') state.analytics = def;
    state.analytics.daily = state.analytics.daily && typeof state.analytics.daily === 'object' ? state.analytics.daily : {};
    state.analytics.monthly = state.analytics.monthly && typeof state.analytics.monthly === 'object' ? state.analytics.monthly : {};
    state.analytics.yearly = state.analytics.yearly && typeof state.analytics.yearly === 'object' ? state.analytics.yearly : {};
    state.analytics.sections = state.analytics.sections && typeof state.analytics.sections === 'object' ? state.analytics.sections : {};
    state.analytics.sections.daily = state.analytics.sections.daily && typeof state.analytics.sections.daily === 'object' ? state.analytics.sections.daily : {};
    state.analytics.sections.monthly = state.analytics.sections.monthly && typeof state.analytics.sections.monthly === 'object' ? state.analytics.sections.monthly : {};
    state.analytics.sections.yearly = state.analytics.sections.yearly && typeof state.analytics.sections.yearly === 'object' ? state.analytics.sections.yearly : {};
    return state.analytics;
  }

  async function trackAnalytics(sectionId, isNewVisit) {
    try {
      const now = new Date();
      const y = String(now.getFullYear());
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      const dayKey = `${y}-${m}-${d}`;
      const monthKey = `${y}-${m}`;
      const yearKey = y;
      const section = sectionId || 'home';

      await updateState((st) => {
        const a = ensureAnalytics(st);
        if (isNewVisit) {
          a.daily[dayKey] = (Number(a.daily[dayKey]) || 0) + 1;
          a.monthly[monthKey] = (Number(a.monthly[monthKey]) || 0) + 1;
          a.yearly[yearKey] = (Number(a.yearly[yearKey]) || 0) + 1;
        }
        if (!a.sections.daily[dayKey]) a.sections.daily[dayKey] = {};
        if (!a.sections.monthly[monthKey]) a.sections.monthly[monthKey] = {};
        if (!a.sections.yearly[yearKey]) a.sections.yearly[yearKey] = {};
        a.sections.daily[dayKey][section] = (Number(a.sections.daily[dayKey][section]) || 0) + 1;
        a.sections.monthly[monthKey][section] = (Number(a.sections.monthly[monthKey][section]) || 0) + 1;
        a.sections.yearly[yearKey][section] = (Number(a.sections.yearly[yearKey][section]) || 0) + 1;
        return st;
      });
    } catch (_) {
      // Analytics should never break the public site
    }
  }

  global.SchoolStorage = {
    init,
    syncFromServer,
    getState,
    saveState,
    updateState,
    subscribe,
    getLang,
    setLang,
    isAuthenticated,
    setAuthenticated,
    getStorageStatus,
    getPublicTeachers,
    trackAnalytics,
    ensureAnalytics
  };
})(window);
