// Central State API endpoint (/api/state) for Vercel Serverless & Node deployments
// Supports:
// 1. Vercel Blob (BLOB_READ_WRITE_TOKEN)
// 2. Vercel KV / Upstash Redis (KV_REST_API_URL + KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
// 3. Writable local/VPS filesystem (data/db.json)
// 4. Fallback ephemeral /tmp storage on read-only serverless if no external store is configured
'use strict';

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(process.cwd(), 'data', 'db.json');
const TMP_FILE = '/tmp/rentgen6-db.json';
const BLOB_PATH = 'rentgen6-state.json';
const REDIS_KEY = 'rentgen6_school_state_v1';

function readSeedFile() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8').replace(/^\uFEFF/, '');
      return JSON.parse(raw);
    }
  } catch (_) {}
  return null;
}

function getRedisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
}

async function readFromBlob(token) {
  const listRes = await fetch(`https://blob.vercel-storage.com?prefix=${encodeURIComponent(BLOB_PATH)}&limit=5`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store'
  });
  if (!listRes.ok) {
    throw new Error(`Blob list failed (${listRes.status})`);
  }
  const listData = await listRes.json();
  const blobs = Array.isArray(listData.blobs) ? listData.blobs : [];
  const exact = blobs.find((b) => b.pathname === BLOB_PATH) || blobs[0];
  if (!exact || !exact.url) return null;

  const sep = exact.url.includes('?') ? '&' : '?';
  const fileRes = await fetch(`${exact.url}${sep}t=${Date.now()}`, { cache: 'no-store' });
  if (!fileRes.ok) return null;
  const text = (await fileRes.text()).replace(/^\uFEFF/, '');
  return JSON.parse(text);
}

async function writeToBlob(token, jsonText) {
  const putRes = await fetch(`https://blob.vercel-storage.com/${BLOB_PATH}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-content-type': 'application/json',
      'x-add-random-suffix': '0',
      'x-allow-overwrite': '1',
      'x-cache-control-max-age': '0'
    },
    body: jsonText
  });
  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => '');
    throw new Error(`Blob write failed (${putRes.status}): ${errText}`);
  }
}

async function readFromRedis(cfg) {
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(['GET', REDIS_KEY]),
    cache: 'no-store'
  });
  if (!res.ok) throw new Error(`Redis GET failed (${res.status})`);
  const data = await res.json();
  if (!data || !data.result) return null;
  return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
}

async function writeToRedis(cfg, jsonText) {
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(['SET', REDIS_KEY, jsonText])
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Redis SET failed (${res.status}): ${errText}`);
  }
}

function canWriteDataFile() {
  if (process.env.VERCEL === '1') return false;
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch (_) {
    return false;
  }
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

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  const redisCfg = getRedisConfig();
  const fileWritable = !blobToken && !redisCfg && canWriteDataFile();

  const storageMode = blobToken
    ? 'vercel-blob'
    : redisCfg
      ? 'redis'
      : fileWritable
        ? 'file'
        : 'tmp';
  const persistent = storageMode !== 'tmp';

  res.setHeader('X-Storage-Mode', storageMode);
  res.setHeader('X-Storage-Persistent', persistent ? 'true' : 'false');

  try {
    if (req.method === 'GET') {
      let state = null;
      if (blobToken) {
        state = await readFromBlob(blobToken);
      } else if (redisCfg) {
        state = await readFromRedis(redisCfg);
      } else if (fileWritable) {
        state = readSeedFile();
      } else if (fs.existsSync(TMP_FILE)) {
        try {
          state = JSON.parse(fs.readFileSync(TMP_FILE, 'utf8').replace(/^\uFEFF/, ''));
        } catch (_) {}
      }

      if (!state) {
        state = readSeedFile();
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.statusCode = 200;
      res.end(JSON.stringify(state));
      return;
    }

    if (req.method === 'POST' || req.method === 'PUT') {
      let payload = null;
      try {
        payload = await readRawBody(req);
      } catch (_) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: 'Invalid JSON payload' }));
        return;
      }

      if (!payload || typeof payload !== 'object' || !payload.texts || !payload.settings) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: 'Incomplete state object' }));
        return;
      }

      const jsonText = JSON.stringify(payload);

      if (blobToken) {
        await writeToBlob(blobToken, jsonText);
      } else if (redisCfg) {
        await writeToRedis(redisCfg, jsonText);
      } else if (fileWritable) {
        const tmp = DATA_FILE + '.tmp';
        fs.writeFileSync(tmp, jsonText, 'utf8');
        fs.renameSync(tmp, DATA_FILE);
      } else {
        fs.writeFileSync(TMP_FILE, jsonText, 'utf8');
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: true, persistent, storage: storageMode }));
      return;
    }

    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: err.message || 'Server error' }));
  }
};
