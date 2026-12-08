// Lightweight Visitor Analytics API (/api/analytics)
// Increments counters atomically in Supabase without touching or overwriting site_state
'use strict';

const fs = require('fs');
const path = require('path');
const sb = require('./_supabase');

function ensureAnalyticsShape(a) {
  const out = a && typeof a === 'object' ? a : {};
  out.daily = out.daily && typeof out.daily === 'object' ? out.daily : {};
  out.monthly = out.monthly && typeof out.monthly === 'object' ? out.monthly : {};
  out.yearly = out.yearly && typeof out.yearly === 'object' ? out.yearly : {};
  out.sections = out.sections && typeof out.sections === 'object' ? out.sections : {};
  out.sections.daily = out.sections.daily && typeof out.sections.daily === 'object' ? out.sections.daily : {};
  out.sections.monthly = out.sections.monthly && typeof out.sections.monthly === 'object' ? out.sections.monthly : {};
  out.sections.yearly = out.sections.yearly && typeof out.sections.yearly === 'object' ? out.sections.yearly : {};
  return out;
}

function canWriteLocalDb() {
  if (process.env.VERCEL === '1') return false;
  try {
    return fs.existsSync(sb.DATA_FILE);
  } catch (_) {
    return false;
  }
}

module.exports = async function handler(req, res) {
  sb.applyNoCacheHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const supa = sb.getConfig();
  const useSupabase = supa.hasSupabaseRead || supa.hasSupabaseWrite;

  try {
    if (req.method === 'GET') {
      if (useSupabase) {
        const analytics = await sb.readAnalyticsRow(supa);
        sb.sendJson(res, 200, ensureAnalyticsShape(analytics));
        return;
      }
      const seed = sb.readSeedFile();
      sb.sendJson(res, 200, ensureAnalyticsShape(seed && seed.analytics));
      return;
    }

    if (req.method === 'POST') {
      let body = null;
      try {
        body = await sb.readRawBody(req);
      } catch (_) {
        sb.sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
        return;
      }

      const now = new Date();
      const y = String(now.getFullYear());
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');

      const dayKey = body && /^\d{4}-\d{2}-\d{2}$/.test(String(body.dayKey || '')) ? String(body.dayKey) : `${y}-${m}-${d}`;
      const monthKey = body && /^\d{4}-\d{2}$/.test(String(body.monthKey || '')) ? String(body.monthKey) : `${y}-${m}`;
      const yearKey = body && /^\d{4}$/.test(String(body.yearKey || '')) ? String(body.yearKey) : y;
      const section = body && /^[a-z0-9_-]{1,32}$/i.test(String(body.section || '')) ? String(body.section) : 'home';
      const isNewVisit = Boolean(body && body.isNewVisit);

      if (useSupabase) {
        try {
          await sb.incrementAnalyticsRpc(supa, { dayKey, monthKey, yearKey, section, isNewVisit });
          sb.sendJson(res, 200, { ok: true, storage: 'supabase' });
          return;
        } catch (err) {
          sb.sendJson(res, 200, { ok: false, error: err.message });
          return;
        }
      }

      if (canWriteLocalDb()) {
        const seed = sb.readSeedFile();
        if (seed) {
          const a = ensureAnalyticsShape(seed.analytics);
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
          seed.analytics = a;
          const tmp = sb.DATA_FILE + '.tmp';
          fs.writeFileSync(tmp, JSON.stringify(seed), 'utf8');
          fs.renameSync(tmp, sb.DATA_FILE);
          sb.sendJson(res, 200, { ok: true, storage: 'file' });
          return;
        }
      }

      sb.sendJson(res, 200, { ok: true, storage: 'noop' });
      return;
    }

    sb.sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  } catch (err) {
    sb.sendJson(res, 500, { ok: false, error: err.message || 'Analytics error' });
  }
};
