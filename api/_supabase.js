// Shared Supabase REST & Storage client for Vercel Serverless & Node.js (zero dependencies)
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_SUPABASE_URL = 'https://byhaoqpnjvctijrozvld.supabase.co';
const DEFAULT_MEDIA_BUCKET = 'school-media';
const DATA_FILE = path.join(process.cwd(), 'data', 'db.json');

function isPlaceholder(val) {
  if (!val || typeof val !== 'string') return true;
  const trimmed = val.trim();
  return !trimmed || trimmed.startsWith('[BU YERGA') || trimmed.includes('QÖYING]');
}

function getConfig() {
  const rawUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const url = String(rawUrl || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = String(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ''
  ).trim();
  const rawAnon = String(
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const anonKey = isPlaceholder(rawAnon) ? '' : rawAnon;
  const bucket = String(process.env.SUPABASE_MEDIA_BUCKET || DEFAULT_MEDIA_BUCKET).trim() || DEFAULT_MEDIA_BUCKET;

  const validService = !isPlaceholder(serviceRoleKey);
  const readKey = validService ? serviceRoleKey : anonKey;
  const writeKey = validService ? serviceRoleKey : '';

  return {
    url,
    serviceRoleKey: validService ? serviceRoleKey : '',
    anonKey,
    readKey,
    writeKey,
    bucket,
    hasSupabaseRead: Boolean(url && readKey),
    hasSupabaseWrite: Boolean(url && writeKey)
  };
}

function readSeedFile() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8').replace(/^\uFEFF/, '');
      return JSON.parse(raw);
    }
  } catch (_) {}
  return null;
}

async function supabaseFetch(cfg, restPath, options = {}, useWriteKey = false) {
  const key = useWriteKey ? cfg.writeKey : cfg.readKey;
  if (!cfg.url || !key) {
    throw new Error('Supabase kaliti sozlanmagan');
  }
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...(options.headers || {})
  };
  const res = await fetch(`${cfg.url}${restPath}`, {
    ...options,
    headers,
    cache: 'no-store'
  });
  return res;
}

async function readStateRow(cfg) {
  const res = await supabaseFetch(
    cfg,
    '/rest/v1/site_state?id=eq.main&select=id,version,updated_at,data',
    { method: 'GET' },
    false
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase site_state read failed (${res.status}): ${errText}`);
  }
  const rows = await res.json();
  if (!Array.isArray(rows) || !rows.length || !rows[0].data) {
    return null;
  }
  const row = rows[0];
  const state = row.data;
  if (state && typeof state === 'object' && !state.updatedAt && row.updated_at) {
    state.updatedAt = Number(row.updated_at) || 0;
  }
  return state;
}

async function writeStateRow(cfg, stateObj) {
  const payload = [{
    id: 'main',
    version: Number(stateObj.version) || 2,
    updated_at: Number(stateObj.updatedAt) || Date.now(),
    data: stateObj,
    updated_iso: new Date().toISOString()
  }];

  const res = await supabaseFetch(
    cfg,
    '/rest/v1/site_state?on_conflict=id',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(payload)
    },
    true
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase site_state write failed (${res.status}): ${errText}`);
  }
}

async function readAnalyticsRow(cfg) {
  const res = await supabaseFetch(
    cfg,
    '/rest/v1/site_analytics?id=eq.main&select=data',
    { method: 'GET' },
    false
  );
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows) || !rows.length || !rows[0].data) return null;
  return rows[0].data;
}

async function writeAnalyticsRow(cfg, analyticsObj) {
  const res = await supabaseFetch(
    cfg,
    '/rest/v1/site_analytics?on_conflict=id',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify([{
        id: 'main',
        data: analyticsObj,
        updated_iso: new Date().toISOString()
      }])
    },
    true
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase site_analytics write failed (${res.status}): ${errText}`);
  }
}

async function incrementAnalyticsRpc(cfg, { dayKey, monthKey, yearKey, section, isNewVisit }) {
  const res = await supabaseFetch(
    cfg,
    '/rest/v1/rpc/increment_site_analytics',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_day: String(dayKey || ''),
        p_month: String(monthKey || ''),
        p_year: String(yearKey || ''),
        p_section: String(section || 'home'),
        p_is_new_visit: Boolean(isNewVisit)
      })
    },
    Boolean(cfg.writeKey)
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase analytics RPC failed (${res.status}): ${errText}`);
  }
  return await res.json().catch(() => null);
}

function sanitizeSegment(str, fallback = 'media') {
  const clean = String(str || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return clean || fallback;
}

function buildObjectPath(folder, filename, contentType) {
  const safeFolder = sanitizeSegment(folder, 'media');
  const extFromName = path.extname(String(filename || '')).toLowerCase().replace(/[^a-z0-9.]/g, '');
  let ext = extFromName;
  if (!ext) {
    if (/png/i.test(contentType)) ext = '.png';
    else if (/webp/i.test(contentType)) ext = '.webp';
    else if (/gif/i.test(contentType)) ext = '.gif';
    else if (/mp4/i.test(contentType)) ext = '.mp4';
    else if (/webm/i.test(contentType)) ext = '.webm';
    else if (/quicktime|mov/i.test(contentType)) ext = '.mov';
    else ext = '.jpg';
  }
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${safeFolder}/${stamp}_${rand}${ext}`;
}

function encodeStoragePath(objectPath) {
  return String(objectPath)
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function createSignedUploadUrl(cfg, objectPath) {
  const encodedPath = encodeStoragePath(objectPath);
  const res = await supabaseFetch(
    cfg,
    `/storage/v1/object/upload/sign/${encodeURIComponent(cfg.bucket)}/${encodedPath}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    },
    true
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase signed upload URL failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const relUrl = data && data.url ? String(data.url) : '';
  if (!relUrl) {
    throw new Error('Supabase signed upload URL javobi noto‘g‘ri');
  }
  const signedUrl = relUrl.startsWith('http') ? relUrl : `${cfg.url}/storage/v1${relUrl.startsWith('/') ? '' : '/'}${relUrl}`;
  const publicUrl = `${cfg.url}/storage/v1/object/public/${encodeURIComponent(cfg.bucket)}/${encodedPath}`;
  return { signedUrl, publicUrl, path: objectPath };
}

async function uploadBufferToStorage(cfg, objectPath, buffer, contentType) {
  const encodedPath = encodeStoragePath(objectPath);
  const res = await supabaseFetch(
    cfg,
    `/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodedPath}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': contentType || 'application/octet-stream',
        'x-upsert': 'true'
      },
      body: buffer
    },
    true
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase storage upload failed (${res.status}): ${errText}`);
  }

  const publicUrl = `${cfg.url}/storage/v1/object/public/${encodeURIComponent(cfg.bucket)}/${encodedPath}`;
  return { publicUrl, path: objectPath };
}

async function readRawBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body.replace(/^\uFEFF/, ''));
  return await new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '');
        resolve(raw ? JSON.parse(raw) : null);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function getExpectedAdminToken(state) {
  if (!state || !state.settings) return '';
  const user = String(state.settings.adminUsername || '');
  const hash = String(state.settings.adminPasswordHash || '');
  if (!user || !hash) return '';
  return user + ':' + hash.slice(0, 16);
}

function verifyAdminRequest(req, state) {
  const expected = getExpectedAdminToken(state);
  if (!expected) return true;
  const provided = String((req.headers && (req.headers['x-admin-token'] || req.headers['X-Admin-Token'])) || '').trim();
  return Boolean(provided && provided === expected);
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  Object.entries(extraHeaders).forEach(([k, v]) => res.setHeader(k, v));
  res.end(JSON.stringify(payload));
}

function applyNoCacheHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
}

module.exports = {
  DATA_FILE,
  getConfig,
  readSeedFile,
  readStateRow,
  writeStateRow,
  readAnalyticsRow,
  writeAnalyticsRow,
  incrementAnalyticsRpc,
  buildObjectPath,
  createSignedUploadUrl,
  uploadBufferToStorage,
  readRawBody,
  verifyAdminRequest,
  sendJson,
  applyNoCacheHeaders
};
