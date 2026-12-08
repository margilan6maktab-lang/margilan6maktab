// Signed Upload URL generator (/api/upload-url) for direct browser -> Supabase Storage uploads
'use strict';

const sb = require('./_supabase');

const ALLOWED_FOLDERS = new Set(['news', 'gallery', 'teachers', 'backgrounds', 'videos', 'media']);

module.exports = async function handler(req, res) {
  sb.applyNoCacheHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sb.sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  const supa = sb.getConfig();
  if (!supa.hasSupabaseWrite) {
    sb.sendJson(res, 501, {
      ok: false,
      fallback: true,
      error: 'SUPABASE_SERVICE_ROLE_KEY sozlanmagan'
    });
    return;
  }

  try {
    const body = await sb.readRawBody(req);
    const filename = body && body.filename ? String(body.filename) : 'file.jpg';
    const contentType = body && body.contentType ? String(body.contentType) : 'image/jpeg';
    const rawFolder = body && body.folder ? String(body.folder).toLowerCase() : 'media';
    const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'media';

    if (!/^(image|video)\//i.test(contentType)) {
      sb.sendJson(res, 400, { ok: false, error: 'Faqat rasm yoki video fayllar yuklanadi' });
      return;
    }

    let currentState = null;
    try {
      currentState = await sb.readStateRow(supa);
    } catch (_) {}
    if (!currentState) {
      currentState = sb.readSeedFile();
    }

    if (!sb.verifyAdminRequest(req, currentState)) {
      sb.sendJson(res, 401, { ok: false, error: 'Avtorizatsiya xatosi. Qaytadan kiring.' });
      return;
    }

    const objectPath = sb.buildObjectPath(folder, filename, contentType);
    const result = await sb.createSignedUploadUrl(supa, objectPath);

    sb.sendJson(res, 200, {
      ok: true,
      signedUrl: result.signedUrl,
      publicUrl: result.publicUrl,
      path: result.path
    });
  } catch (err) {
    sb.sendJson(res, 500, { ok: false, error: err.message || 'Upload URL error' });
  }
};
