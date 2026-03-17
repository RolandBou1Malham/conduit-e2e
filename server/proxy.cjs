/**
 * Caching proxy server for the Conduit Angular app.
 *
 * First run (online): fetches pages/assets from demo.realworld.show, saves to
 * fixtures/app-cache/. Subsequent runs (offline): serves from the local cache.
 *
 * Tests run against http://localhost:3000 instead of the live domain.
 * All API calls (/api/**) are still intercepted by Playwright's page.route()
 * at the browser level before they ever reach this server.
 *
 * Requires Node >= 18 (built-in fetch).
 */

'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const REMOTE_HOST = 'demo.realworld.show';
const PORT = process.env.PROXY_PORT ? parseInt(process.env.PROXY_PORT) : 3000;
const CACHE_DIR = path.join(__dirname, '..', 'fixtures', 'app-cache');

if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

/** Convert a URL path into a safe flat filename for the cache. */
function cacheKeyFor(urlPath) {
  // Strip query/hash
  const clean = urlPath.split('?')[0].split('#')[0];
  if (clean === '/' || clean === '') return '__root__';
  // Replace path separators and unsafe chars
  return clean.replace(/^\//, '').replace(/[/\\:*?"<>|]/g, '__');
}

/**
 * Guess a Content-Type from the file extension.
 * Used when the cached metadata is unavailable.
 */
function guessContentType(urlPath) {
  if (urlPath.endsWith('.js')) return 'application/javascript; charset=utf-8';
  if (urlPath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (urlPath.endsWith('.ico')) return 'image/x-icon';
  if (urlPath.endsWith('.png')) return 'image/png';
  if (urlPath.endsWith('.svg')) return 'image/svg+xml';
  if (urlPath.endsWith('.woff2')) return 'font/woff2';
  return 'text/html; charset=utf-8';
}

/**
 * Fetch a URL, following redirects, and return { status, headers, body }.
 * Falls back gracefully if offline.
 */
async function fetchRemote(urlPath) {
  const url = `https://${REMOTE_HOST}${urlPath}`;
  console.log(`[proxy] fetching ${url}`);

  const resp = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'PlaywrightConduitProxy/1.0' },
  });

  const buffer = Buffer.from(await resp.arrayBuffer());
  const headers = {};
  resp.headers.forEach((v, k) => {
    // Skip headers that interfere with our local serving
    if (['transfer-encoding', 'content-encoding', 'connection'].includes(k.toLowerCase())) return;
    headers[k] = v;
  });

  return { status: resp.status, headers, body: buffer };
}

const server = http.createServer(async (req, res) => {
  const urlPath = req.url || '/';

  // For Angular SPA routes (no file extension), always serve the root index.html
  // so Angular's router can handle the path client-side.
  const isAngularRoute =
    !path.extname(urlPath.split('?')[0]) || urlPath === '/';
  const fetchPath = isAngularRoute ? '/' : urlPath.split('?')[0];
  const key = cacheKeyFor(fetchPath);
  const bodyPath = path.join(CACHE_DIR, key + '.body');
  const metaPath = path.join(CACHE_DIR, key + '.meta.json');

  // --- Serve from cache if available ---
  if (fs.existsSync(bodyPath) && fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
      const body = fs.readFileSync(bodyPath);
      res.writeHead(meta.status || 200, meta.headers || {});
      res.end(body);
      return;
    } catch {
      // Cache corrupt — fall through to remote fetch
    }
  }

  // --- Fetch from remote and cache ---
  try {
    const { status, headers, body } = await fetchRemote(fetchPath);

    // Persist to cache
    fs.writeFileSync(bodyPath, body);
    fs.writeFileSync(metaPath, JSON.stringify({ status, headers }, null, 2));

    res.writeHead(status, headers);
    res.end(body);
  } catch (err) {
    console.error(`[proxy] offline and not cached: ${fetchPath} —`, err.message);
    res.writeHead(503, { 'Content-Type': 'text/plain' });
    res.end(
      `[Conduit Proxy] Offline and "${fetchPath}" is not yet cached.\n` +
      `Run with internet access first to populate the cache:\n` +
      `  node scripts/cache-app.cjs\n\nError: ${err.message}`
    );
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[proxy] Conduit proxy running → http://localhost:${PORT}`);
  console.log(`[proxy] Cache dir: ${CACHE_DIR}`);
});

// Graceful shutdown for Playwright's webServer lifecycle
process.on('SIGTERM', () => server.close());
process.on('SIGINT', () => server.close());
