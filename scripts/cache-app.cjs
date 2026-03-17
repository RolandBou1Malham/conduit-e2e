/**
 * One-time setup script: pre-populates the app cache by crawling the live site.
 * Run once when you have internet access. After this the test suite is offline-capable.
 *
 * Usage: node scripts/cache-app.cjs
 *
 * Requires Node >= 18.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const REMOTE_HOST = 'demo.realworld.show';
const CACHE_DIR = path.join(__dirname, '..', 'fixtures', 'app-cache');

if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

function cacheKeyFor(urlPath) {
  const clean = urlPath.split('?')[0].split('#')[0];
  if (clean === '/' || clean === '') return '__root__';
  return clean.replace(/^\//, '').replace(/[/\\:*?"<>|]/g, '__');
}

async function fetchAndCache(urlPath) {
  const url = `https://${REMOTE_HOST}${urlPath}`;
  console.log(`Fetching ${url} ...`);

  const resp = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'PlaywrightConduitSetup/1.0' },
  });

  const buffer = Buffer.from(await resp.arrayBuffer());
  const headers = {};
  resp.headers.forEach((v, k) => {
    if (['transfer-encoding', 'content-encoding', 'connection'].includes(k.toLowerCase())) return;
    headers[k] = v;
  });

  const key = cacheKeyFor(urlPath);
  fs.writeFileSync(path.join(CACHE_DIR, key + '.body'), buffer);
  fs.writeFileSync(
    path.join(CACHE_DIR, key + '.meta.json'),
    JSON.stringify({ status: resp.status, headers }, null, 2)
  );

  return { status: resp.status, body: buffer.toString('utf-8') };
}

/** Extract asset URLs (JS/CSS) from the index.html */
function extractAssets(html) {
  const assets = [];
  const re = /(src|href)="([^"]+\.(js|css|ico))"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = m[2];
    if (!url.startsWith('http')) {
      assets.push(url.startsWith('/') ? url : '/' + url);
    }
  }
  return [...new Set(assets)];
}

async function main() {
  console.log('=== Conduit App Cache Setup ===\n');

  // 1. Fetch the index.html (root)
  const { body: html } = await fetchAndCache('/');
  console.log('✓ Cached index.html');

  // 2. Extract and fetch all linked assets (JS bundles, CSS, favicon)
  const assets = extractAssets(html);
  console.log(`\nFound ${assets.length} assets to cache: ${assets.join(', ')}\n`);

  for (const asset of assets) {
    try {
      await fetchAndCache(asset);
      console.log(`✓ Cached ${asset}`);
    } catch (err) {
      console.warn(`⚠  Skipped ${asset}: ${err.message}`);
    }
  }

  console.log(`\n✅ Done! ${assets.length + 1} files cached in ${CACHE_DIR}`);
  console.log('You can now run tests offline: npx playwright test');
}

main().catch((err) => {
  console.error('\n❌ Cache setup failed:', err.message);
  console.error('Make sure you have internet access and try again.');
  process.exit(1);
});
