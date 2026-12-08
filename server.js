// Cross-platform Node.js server (zero dependencies) with Supabase & local fallback support
// Run: node server.js [port]
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;

function loadEnvFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return;
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch (_) {}
}

loadEnvFile(path.join(ROOT, '.env'));
loadEnvFile(path.join(ROOT, '.env.local'));

const stateHandler = require('./api/state');
const analyticsHandler = require('./api/analytics');
const uploadUrlHandler = require('./api/upload-url');
const uploadHandler = require('./api/upload');

const PORT = Number(process.env.PORT || process.argv[2] || 8080);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm'
};

const API_ROUTES = {
  '/api/state': stateHandler,
  '/api/analytics': analyticsHandler,
  '/api/upload-url': uploadUrlHandler,
  '/api/upload': uploadHandler
};

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (API_ROUTES[urlPath]) {
    await API_ROUTES[urlPath](req, res);
    return;
  }

  if (urlPath === '/admin') {
    res.writeHead(302, { Location: '/admin/' });
    res.end();
    return;
  }

  const relPath =
    urlPath === '/'
      ? 'index.html'
      : urlPath === '/admin/'
        ? 'admin/index.html'
        : urlPath.replace(/^\/+/, '');

  const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let fullPath = path.resolve(ROOT, safePath);

  if (!fullPath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
    fullPath = path.join(fullPath, 'index.html');
  }

  if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
    const ext = path.extname(fullPath).toLowerCase();
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
    };
    if (ext === '.html' || ext === '.js' || ext === '.css' || ext === '.json') {
      headers['Cache-Control'] = 'no-cache, must-revalidate';
    }
    res.writeHead(200, headers);
    fs.createReadStream(fullPath).pipe(res);
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`6-maktab (V.K. Rentgen) server: http://localhost:${PORT}/`);
  console.log(`Admin panel: http://localhost:${PORT}/admin/#stat`);
});
