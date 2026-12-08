// Unified central storage: Supabase (/api/state + /api/upload-url + /api/analytics) + IndexedDB cache + cross-tab sync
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
  let storageStatus = { mode: 'unknown', persistent: null, checked: false, error: '' };
  let inFlightSync = null;
  let lastSyncCheckAt = 0;
  let idbUnavailable = false;

  const listeners = new Set();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('rentgen6_sync') : null;

  function getSupabaseConfig() {
    const cfg = global.SUPABASE_CONFIG || {};
    const url = String(cfg.url || '').trim().replace(/\/+$/, '');
    const anonKey = String(cfg.anonKey || '').trim();
    const validAnon = Boolean(anonKey && !anonKey.startsWith('[BU YERGA') && !anonKey.includes('QÖYING]'));
    return {
      url,
      anonKey: validAnon ? anonKey : '',
      bucket: cfg.bucket || 'school-media',
      stateTable: cfg.stateTable || 'site_state',
      analyticsTable: cfg.analyticsTable || 'site_analytics',
      hasDirectRead: Boolean(url && validAnon)
    };
  }

  function getLocalDateKeys(dateObj) {
    const now = dateObj || new Date();
    const y = String(now.getFullYear());
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return {
      dayKey: `${y}-${m}-${d}`,
      monthKey: `${y}-${m}`,
      yearKey: y
    };
  }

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

  function getAdminToken() {
    try {
      return global.sessionStorage.getItem(AUTH_KEY) || global.localStorage.getItem(AUTH_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  async function tryFetchDirectSupabaseState() {
    const cfg = getSupabaseConfig();
    if (!cfg.hasDirectRead) return null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const headers = {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${cfg.anonKey}`
      };
      const [stateRes, analyticsRes] = await Promise.all([
        fetch(`${cfg.url}/rest/v1/${cfg.stateTable}?id=eq.main&select=data,updated_at&_t=${Date.now()}`, {
          method: 'GET',
          headers,
          cache: 'no-store',
          signal: ctrl.signal
        }),
        fetch(`${cfg.url}/rest/v1/${cfg.analyticsTable}?id=eq.main&select=data&_t=${Date.now()}`, {
          method: 'GET',
          headers,
          cache: 'no-store',
          signal: ctrl.signal
        }).catch(() => null)
      ]);
      clearTimeout(timer);

      if (!stateRes.ok) return null;
      const rows = await stateRes.json();
      if (!Array.isArray(rows) || !rows.length || !rows[0].data) return null;
      const data = rows[0].data;
      if (data && !data.updatedAt && rows[0].updated_at) {
        data.updatedAt = Number(rows[0].updated_at) || 0;
      }

      if (analyticsRes && analyticsRes.ok) {
        const aRows = await analyticsRes.json().catch(() => null);
        if (Array.isArray(aRows) && aRows.length && aRows[0].data) {
          data.analytics = aRows[0].data;
        }
      }

      if (data && data.texts && data.settings) return data;
      return null;
    } catch (_) {
      return null;
    }
  }

  async function tryFetchServerState() {
    if (global.location.protocol === 'file:') {
      serverSyncAvailable = false;
      storageStatus = { mode: 'file-protocol', persistent: false, checked: true, error: '' };
      return null;
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch('/api/state?_t=' + Date.now(), {
        method: 'GET',
        signal: ctrl.signal,
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache'
        }
      });
      clearTimeout(timer);

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && contentType.includes('application/json')) {
        serverSyncAvailable = true;
        const modeHdr = res.headers.get('x-storage-mode') || 'server';
        const persHdr = res.headers.get('x-storage-persistent');
        const errHdr = res.headers.get('x-storage-error');
        storageStatus = {
          mode: modeHdr,
          persistent: persHdr === null ? true : persHdr !== 'false',
          checked: true,
          error: errHdr ? decodeURIComponent(errHdr) : ''
        };
        const data = await res.json();

        // If backend has no Supabase env yet (tmp/error), try direct public Supabase read
        if ((!data || modeHdr === 'tmp' || modeHdr === 'supabase-error') && getSupabaseConfig().hasDirectRead) {
          const direct = await tryFetchDirectSupabaseState();
          if (direct) return direct;
        }

        if (data && data.texts && data.settings) return data;
        return null;
      }

      if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
        const direct = await tryFetchDirectSupabaseState();
        if (direct) {
          serverSyncAvailable = false;
          storageStatus = { mode: 'supabase-readonly', persistent: false, checked: true, error: '' };
          return direct;
        }
        serverSyncAvailable = false;
        storageStatus = { mode: 'local-only', persistent: false, checked: true, error: '' };
      }
      return null;
    } catch (_) {
      const direct = await tryFetchDirectSupabaseState();
      if (direct) {
        serverSyncAvailable = false;
        storageStatus = { mode: 'supabase-readonly', persistent: false, checked: true, error: '' };
        return direct;
      }
      if (serverSyncAvailable === null) {
        serverSyncAvailable = false;
        storageStatus = { mode: 'offline', persistent: false, checked: true, error: '' };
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

  function dataUrlToBlob(dataUrl) {
    const str = String(dataUrl || '');
    const parts = str.split(',');
    const meta = parts[0] || '';
    const mimeMatch = meta.match(/data:([^;]+)/i);
    const contentType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const bstr = atob(parts[1] || '');
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return { blob: new Blob([u8arr], { type: contentType }), contentType };
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('File read error'));
      reader.onload = (e) => resolve(e.target.result);
      reader.readAsDataURL(blob);
    });
  }

  async function uploadMedia(fileOrDataUrl, folder = 'media', filename = 'upload.jpg') {
    if (global.location.protocol === 'file:') {
      if (typeof fileOrDataUrl === 'string') return { url: fileOrDataUrl, uploaded: false };
      return { url: await blobToDataUrl(fileOrDataUrl), uploaded: false };
    }

    let blob;
    let contentType;
    let safeName = filename;

    if (typeof fileOrDataUrl === 'string') {
      if (!fileOrDataUrl.startsWith('data:')) {
        return { url: fileOrDataUrl, uploaded: false };
      }
      const parsed = dataUrlToBlob(fileOrDataUrl);
      blob = parsed.blob;
      contentType = parsed.contentType;
    } else {
      blob = fileOrDataUrl;
      contentType = (fileOrDataUrl && fileOrDataUrl.type) || 'image/jpeg';
      if (fileOrDataUrl && fileOrDataUrl.name) safeName = fileOrDataUrl.name;
    }

    const token = getAdminToken();

    // 1. Try signed upload URL (direct to Supabase Storage — bypasses Vercel 4.5MB limit)
    try {
      const urlRes = await fetch('/api/upload-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Admin-Token': token } : {})
        },
        body: JSON.stringify({
          filename: safeName,
          contentType,
          folder
        })
      });

      if (urlRes.ok) {
        const info = await urlRes.json();
        if (info && info.signedUrl && info.publicUrl) {
          const putRes = await fetch(info.signedUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': contentType
            },
            body: blob
          });
          if (putRes.ok) {
            return { url: info.publicUrl, uploaded: true };
          }
        }
      } else if (urlRes.status === 401) {
        throw new Error('Avtorizatsiya xatosi. Admin panelga qaytadan kiring.');
      }
    } catch (err) {
      if (err && /Avtorizatsiya/.test(err.message)) throw err;
    }

    // 2. Try /api/upload fallback (handles local server.js file storage or small proxy uploads)
    if (blob.size <= 3.5 * 1024 * 1024) {
      try {
        const dataUrl = typeof fileOrDataUrl === 'string' ? fileOrDataUrl : await blobToDataUrl(blob);
        const upRes = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'X-Admin-Token': token } : {})
          },
          body: JSON.stringify({
            filename: safeName,
            contentType,
            folder,
            dataUrl
          })
        });
        if (upRes.ok) {
          const info = await upRes.json();
          if (info && info.publicUrl) {
            return { url: info.publicUrl, uploaded: true };
          }
        } else if (upRes.status === 401) {
          throw new Error('Avtorizatsiya xatosi. Admin panelga qaytadan kiring.');
        }
      } catch (err) {
        if (err && /Avtorizatsiya/.test(err.message)) throw err;
      }
    }

    // 3. Fallback to inline data URL when no external storage is available
    const fallbackUrl = typeof fileOrDataUrl === 'string' ? fileOrDataUrl : await blobToDataUrl(blob);
    return { url: fallbackUrl, uploaded: false };
  }

  async function migrateInlineMediaInState(state) {
    if (!state || typeof state !== 'object' || global.location.protocol === 'file:') return state;
    if (storageStatus.checked && storageStatus.mode !== 'supabase') return state;

    const tasks = [];
    const enqueue = (getter, setter, folder, name) => {
      const val = getter();
      if (typeof val === 'string' && /^data:(image|video)\//i.test(val)) {
        tasks.push({ getter, setter, folder, name });
      }
    };

    if (state.settings) {
      enqueue(() => state.settings.heroBgImage, (v) => { state.settings.heroBgImage = v; }, 'backgrounds', 'hero.jpg');
      enqueue(() => state.settings.aboutBgImage, (v) => { state.settings.aboutBgImage = v; }, 'backgrounds', 'about.jpg');
    }
    if (Array.isArray(state.teachers)) {
      state.teachers.forEach((t, idx) => {
        enqueue(() => t.photo, (v) => { t.photo = v; }, 'teachers', `teacher_${idx}.jpg`);
      });
    }
    if (Array.isArray(state.gallery)) {
      state.gallery.forEach((g, idx) => {
        enqueue(() => g.src, (v) => { g.src = v; }, 'gallery', `gallery_${idx}.jpg`);
      });
    }
    if (Array.isArray(state.news)) {
      state.news.forEach((n, nIdx) => {
        if (Array.isArray(n.images)) {
          n.images.forEach((_, iIdx) => {
            enqueue(() => n.images[iIdx], (v) => { n.images[iIdx] = v; }, 'news', `news_${nIdx}_${iIdx}.jpg`);
          });
        }
        enqueue(() => n.videoData, (v) => { n.videoData = v; }, 'videos', `news_${nIdx}.mp4`);
      });
    }

    if (!tasks.length) return state;

    let stopUploads = false;
    const concurrency = 3;
    let cursor = 0;

    async function worker() {
      while (cursor < tasks.length && !stopUploads) {
        const task = tasks[cursor++];
        try {
          const res = await uploadMedia(task.getter(), task.folder, task.name);
          if (res && res.uploaded && res.url) {
            task.setter(res.url);
          } else if (res && !res.uploaded) {
            stopUploads = true;
          }
        } catch (err) {
          if (err && /Avtorizatsiya/.test(err.message)) throw err;
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()));
    return state;
  }

  async function tryPushServerState(state) {
    if (global.location.protocol === 'file:') {
      storageStatus = { mode: 'file-protocol', persistent: false, checked: true, error: '' };
      return { ok: false, noBackend: true };
    }

    const token = getAdminToken();
    let res;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25000);
      res = await fetch('/api/state', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Admin-Token': token } : {})
        },
        body: JSON.stringify(state),
        signal: ctrl.signal
      });
      clearTimeout(timer);
    } catch (err) {
      if (serverSyncAvailable) {
        throw new Error('Markaziy serverga ulanib bölmadi. Iltimos, qayta urinib köring.');
      }
      storageStatus = { mode: 'local-only', persistent: false, checked: true, error: '' };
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
        checked: true,
        error: ''
      };
      return { ok: true, persistent: storageStatus.persistent, mode: storageStatus.mode };
    }

    if (res.status === 404 || res.status === 405) {
      serverSyncAvailable = false;
      storageStatus = { mode: 'local-only', persistent: false, checked: true, error: '' };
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
      cachedState = mergeWithDefaults(serverData);
      await idbSet(STATE_KEY, cachedState);
      return cachedState;
    }

    const staticSeed = await tryFetchStaticSeed();
    const localData = await idbGet(STATE_KEY);

    if (serverSyncAvailable === true) {
      const seed = staticSeed || localData || global.SchoolDefaults.createDefaultState();
      cachedState = mergeWithDefaults(seed);
      await idbSet(STATE_KEY, cachedState);
      return cachedState;
    }

    // No central API available (e.g., file:// or offline)
    const fallback = localData || staticSeed || global.SchoolDefaults.createDefaultState();
    const wasOld = !fallback.version || fallback.version < 2;
    cachedState = mergeWithDefaults(fallback);
    if (wasOld || !localData) {
      await idbSet(STATE_KEY, cachedState);
    }
    return cachedState;
  }

  function hasStateChanged(prev, next) {
    if (!prev) return true;
    if (prev.updatedAt !== next.updatedAt) return true;
    if (prev.settings.adminUsername !== next.settings.adminUsername) return true;
    if (prev.settings.adminPasswordHash !== next.settings.adminPasswordHash) return true;
    if ((prev.news || []).length !== (next.news || []).length) return true;
    if ((prev.teachers || []).length !== (next.teachers || []).length) return true;
    if ((prev.gallery || []).length !== (next.gallery || []).length) return true;
    try {
      return JSON.stringify(prev.texts) !== JSON.stringify(next.texts) ||
        JSON.stringify(prev.socials) !== JSON.stringify(next.socials) ||
        JSON.stringify(prev.settings) !== JSON.stringify(next.settings);
    } catch (_) {
      return true;
    }
  }

  async function syncFromServer() {
    if (global.location.protocol === 'file:') return getState();
    if (inFlightSync) return inFlightSync;

    inFlightSync = (async () => {
      const serverData = await tryFetchServerState();
      lastSyncCheckAt = Date.now();
      if (serverData) {
        const merged = mergeWithDefaults(serverData);
        const changed = hasStateChanged(cachedState, merged);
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
    await migrateInlineMediaInState(nextState);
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
    // Background refresh every 30s when page is visible so other open devices receive updates
    setInterval(() => {
      if (global.document.visibilityState === 'visible') {
        maybeAutoSync();
      }
    }, 30000);
  }

  function getLang() {
    try {
      const saved = global.localStorage.getItem(LANG_KEY);
      return ['uz', 'ru', 'en', 'de'].includes(saved) ? saved : 'uz';
    } catch (_) {
      return 'uz';
    }
  }

  function setLang(lang) {
    if (!['uz', 'ru', 'en', 'de'].includes(lang)) return;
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
    const def = (global.SchoolDefaults.createDefaultAnalytics && global.SchoolDefaults.createDefaultAnalytics()) || { daily: {}, monthly: {}, yearly: {}, sections: { daily: {}, monthly: {}, yearly: {} } };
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
    if (global.location.protocol === 'file:') return;
    try {
      const { dayKey, monthKey, yearKey } = getLocalDateKeys();
      const section = sectionId || 'home';

      // Send lightweight analytics ping (never overwrites site_state!)
      const res = await fetch('/api/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section,
          isNewVisit: Boolean(isNewVisit),
          dayKey,
          monthKey,
          yearKey
        }),
        keepalive: true
      }).catch(() => null);

      if ((!res || res.status === 404 || res.status === 405)) {
        const cfg = getSupabaseConfig();
        if (cfg.hasDirectRead) {
          await fetch(`${cfg.url}/rest/v1/rpc/increment_site_analytics`, {
            method: 'POST',
            headers: {
              apikey: cfg.anonKey,
              Authorization: `Bearer ${cfg.anonKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              p_day: dayKey,
              p_month: monthKey,
              p_year: yearKey,
              p_section: section,
              p_is_new_visit: Boolean(isNewVisit)
            }),
            keepalive: true
          }).catch(() => {});
        }
      }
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
    uploadMedia,
    subscribe,
    getLang,
    setLang,
    isAuthenticated,
    setAuthenticated,
    getAdminToken,
    getStorageStatus,
    getPublicTeachers,
    trackAnalytics,
    ensureAnalytics,
    getLocalDateKeys
  };
})(window);
