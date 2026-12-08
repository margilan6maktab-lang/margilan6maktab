// Central State API endpoint (/api/state) for Vercel Serverless & Node deployments
// Primary store: Supabase PostgreSQL (site_state + site_analytics)
// Fallbacks: Vercel Blob, Vercel KV/Upstash Redis, local data/db.json, or ephemeral /tmp
'use strict';

const fs = require('fs');
const path = require('path');
const sb = require('./_supabase');

const TMP_FILE = '/tmp/rentgen6-db.json';
const BLOB_PATH = 'rentgen6-state.json';
const REDIS_KEY = 'rentgen6_school_state_v1';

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
  if (!listRes.ok) throw new Error(`Blob list failed (${listRes.status})`);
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
    const dir = path.dirname(sb.DATA_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch (_) {
    return false;
  }
}

function isEmptyAnalytics(a) {
  if (!a || typeof a !== 'object') return true;
  const d = Object.keys(a.daily || {}).length;
  const m = Object.keys(a.monthly || {}).length;
  const y = Object.keys(a.yearly || {}).length;
  return d === 0 && m === 0 && y === 0;
}

module.exports = async function handler(req, res) {
  sb.applyNoCacheHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const supa = sb.getConfig();
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  const redisCfg = getRedisConfig();
  const useSupabase = supa.hasSupabaseRead || supa.hasSupabaseWrite;
  const fileWritable = !useSupabase && !blobToken && !redisCfg && canWriteDataFile();

  let storageMode = 'tmp';
  let persistent = false;

  if (useSupabase) {
    storageMode = supa.hasSupabaseWrite ? 'supabase' : 'supabase-readonly';
    persistent = supa.hasSupabaseWrite;
  } else if (blobToken) {
    storageMode = 'vercel-blob';
    persistent = true;
  } else if (redisCfg) {
    storageMode = 'redis';
    persistent = true;
  } else if (fileWritable) {
    storageMode = 'file';
    persistent = true;
  }

  res.setHeader('X-Storage-Mode', storageMode);
  res.setHeader('X-Storage-Persistent', persistent ? 'true' : 'false');

  try {
    if (req.method === 'GET') {
      let state = null;

      if (useSupabase) {
        try {
          const [dbState, dbAnalytics] = await Promise.all([
            sb.readStateRow(supa),
            sb.readAnalyticsRow(supa)
          ]);

          if (dbState && dbState.texts && dbState.settings) {
            state = dbState;
            if (dbAnalytics && !isEmptyAnalytics(dbAnalytics)) {
              state.analytics = dbAnalytics;
            } else if (state.analytics && !isEmptyAnalytics(state.analytics) && supa.hasSupabaseWrite) {
              try {
                await sb.writeAnalyticsRow(supa, state.analytics);
              } catch (_) {}
            }
          } else {
            const seed = sb.readSeedFile();
            if (seed && seed.texts && seed.settings) {
              state = seed;
              if (supa.hasSupabaseWrite) {
                try {
                  await sb.writeStateRow(supa, seed);
                  if (seed.analytics && !isEmptyAnalytics(seed.analytics) && isEmptyAnalytics(dbAnalytics)) {
                    await sb.writeAnalyticsRow(supa, seed.analytics);
                  }
                } catch (_) {}
              }
            }
          }
        } catch (supaErr) {
          res.setHeader('X-Storage-Mode', 'supabase-error');
          res.setHeader('X-Storage-Persistent', 'false');
          res.setHeader('X-Storage-Error', encodeURIComponent(supaErr.message || 'Supabase error'));
          state = sb.readSeedFile();
        }
      } else if (blobToken) {
        state = await readFromBlob(blobToken);
      } else if (redisCfg) {
        state = await readFromRedis(redisCfg);
      } else if (fileWritable) {
        state = sb.readSeedFile();
      } else if (fs.existsSync(TMP_FILE)) {
        try {
          state = JSON.parse(fs.readFileSync(TMP_FILE, 'utf8').replace(/^\uFEFF/, ''));
        } catch (_) {}
      }

      if (!state) {
        state = sb.readSeedFile();
      }

      sb.sendJson(res, 200, state);
      return;
    }

    if (req.method === 'POST' || req.method === 'PUT') {
      let payload = null;
      try {
        payload = await sb.readRawBody(req);
      } catch (_) {
        sb.sendJson(res, 400, { ok: false, error: 'Invalid JSON payload' });
        return;
      }

      if (!payload || typeof payload !== 'object' || !payload.texts || !payload.settings) {
        sb.sendJson(res, 400, { ok: false, error: 'Incomplete state object' });
        return;
      }

      let currentState = null;
      if (useSupabase) {
        try {
          currentState = await sb.readStateRow(supa);
        } catch (_) {}
      } else if (blobToken) {
        try { currentState = await readFromBlob(blobToken); } catch (_) {}
      } else if (redisCfg) {
        try { currentState = await readFromRedis(redisCfg); } catch (_) {}
      } else if (fileWritable) {
        currentState = sb.readSeedFile();
      } else if (fs.existsSync(TMP_FILE)) {
        try { currentState = JSON.parse(fs.readFileSync(TMP_FILE, 'utf8').replace(/^\uFEFF/, '')); } catch (_) {}
      }
      if (!currentState) {
        currentState = sb.readSeedFile();
      }

      if (!sb.verifyAdminRequest(req, currentState)) {
        sb.sendJson(res, 401, {
          ok: false,
          error: 'Avtorizatsiya talab qilinadi yoki sessiya eskirgan. Admin panelga qaytadan kiring.'
        });
        return;
      }

      if (!payload.updatedAt) {
        payload.updatedAt = Date.now();
      }

      if (useSupabase) {
        if (!supa.hasSupabaseWrite) {
          sb.sendJson(res, 500, {
            ok: false,
            error: 'Vercel Environment Variables da SUPABASE_SERVICE_ROLE_KEY kiritilmagan!'
          });
          return;
        }
        await sb.writeStateRow(supa, payload);
        sb.sendJson(res, 200, {
          ok: true,
          persistent: true,
          storage: 'supabase',
          updatedAt: payload.updatedAt
        });
        return;
      }

      const jsonText = JSON.stringify(payload);
      if (blobToken) {
        await writeToBlob(blobToken, jsonText);
      } else if (redisCfg) {
        await writeToRedis(redisCfg, jsonText);
      } else if (fileWritable) {
        const tmp = sb.DATA_FILE + '.tmp';
        fs.writeFileSync(tmp, jsonText, 'utf8');
        fs.renameSync(tmp, sb.DATA_FILE);
      } else {
        fs.writeFileSync(TMP_FILE, jsonText, 'utf8');
      }

      sb.sendJson(res, 200, {
        ok: true,
        persistent,
        storage: storageMode,
        updatedAt: payload.updatedAt
      });
      return;
    }

    sb.sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    sb.sendJson(res, 500, { ok: false, error: err.message || 'Server error' });
  }
};
