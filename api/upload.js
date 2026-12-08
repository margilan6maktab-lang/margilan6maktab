// Media Upload API (/api/upload)
// Uploads base64 media to Supabase Storage (or local assets/uploads/ when running locally without Supabase)
'use strict';

const fs = require('fs');
const path = require('path');
const sb = require('./_supabase');

const ALLOWED_FOLDERS = new Set(['news', 'gallery', 'teachers', 'backgrounds', 'videos', 'media']);

function decodeDataUrl(dataUrl, fallbackMime) {
  const str = String(dataUrl || '');
  const match = str.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    return {
      contentType: match[1].toLowerCase(),
      buffer: Buffer.from(match[2], 'base64')
    };
  }
  return {
    contentType: fallbackMime || 'image/jpeg',
    buffer: Buffer.from(str, 'base64')
  };
}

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

  try {
    const body = await sb.readRawBody(req);
    if (!body || (!body.dataUrl && !body.base64)) {
      sb.sendJson(res, 400, { ok: false, error: 'Media payload missing' });
      return;
    }

    const rawFolder = body.folder ? String(body.folder).toLowerCase() : 'media';
    const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'media';
    const filename = body.filename ? String(body.filename) : 'upload.jpg';
    const decoded = decodeDataUrl(body.dataUrl || body.base64, body.contentType);

    if (!/^(image|video)\//i.test(decoded.contentType)) {
      sb.sendJson(res, 400, { ok: false, error: 'Faqat rasm yoki video fayllar yuklanadi' });
      return;
    }

    const supa = sb.getConfig();
    let currentState = null;
    if (supa.hasSupabaseRead || supa.hasSupabaseWrite) {
      try { currentState = await sb.readStateRow(supa); } catch (_) {}
    }
    if (!currentState) currentState = sb.readSeedFile();

    if (!sb.verifyAdminRequest(req, currentState)) {
      sb.sendJson(res, 401, { ok: false, error: 'Avtorizatsiya xatosi. Qaytadan kiring.' });
      return;
    }

    const objectPath = sb.buildObjectPath(folder, filename, decoded.contentType);

    if (supa.hasSupabaseWrite) {
      const uploaded = await sb.uploadBufferToStorage(supa, objectPath, decoded.buffer, decoded.contentType);
      sb.sendJson(res, 200, {
        ok: true,
        storage: 'supabase',
        publicUrl: uploaded.publicUrl,
        path: uploaded.path
      });
      return;
    }

    if (process.env.VERCEL !== '1') {
      const localPath = path.join(process.cwd(), 'assets', 'uploads', objectPath);
      fs.mkdirSync(path.dirname(localPath), { recursive: true });
      fs.writeFileSync(localPath, decoded.buffer);
      sb.sendJson(res, 200, {
        ok: true,
        storage: 'file',
        publicUrl: 'assets/uploads/' + objectPath.replace(/\\/g, '/'),
        path: objectPath
      });
      return;
    }

    sb.sendJson(res, 501, {
      ok: false,
      fallback: true,
      error: 'SUPABASE_SERVICE_ROLE_KEY sozlanmagan'
    });
  } catch (err) {
    sb.sendJson(res, 500, { ok: false, error: err.message || 'Upload error' });
  }
};
