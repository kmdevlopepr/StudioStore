const CACHE_NAME = 'studiostore-shell-v11';
const SHELL_KEY = './index.html';
const SHELL_ASSETS = [
  SHELL_KEY,
  './manifest.webmanifest',
  './sql-wasm.wasm',
  './sql-wasm-browser.wasm',
  './assets/aistudio/file_00000000543091f4be1f8ba78135b8b9_4a550a3b.png',
  './assets/aistudio/file_00000000407891f48a57169dc739bd7a_302ecd4b.png',
];

const DEV_PATH_PREFIXES = [
  '/@vite/',
  '/@react-refresh',
  '/@fs/',
  '/@id/',
  '/node_modules/',
];

const RECOVERY_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Studio Store — Temporarily unavailable</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#161211;color:#EDE0DE;font-family:system-ui,-apple-system,sans-serif;padding:24px;box-sizing:border-box}
    .card{max-width:380px;width:100%;background:#231F1E;border-radius:28px;padding:32px 24px;text-align:center}
    h1{margin:0 0 10px;font-size:20px;font-weight:700}
    p{margin:0 0 24px;font-size:14px;line-height:1.5;color:#D8C2BF}
    button{border:0;border-radius:999px;background:#FFB4AB;color:#690005;font-size:14px;font-weight:600;padding:12px 24px;cursor:pointer}
  </style>
</head>
<body>
  <div class="card">
    <h1>Connection interrupted</h1>
    <p>Studio Store could not load right now. Tap reload to retry with a fresh connection.</p>
    <button type="button" onclick="if(window.caches){caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k)}))}).finally(function(){location.reload()})}else{location.reload()}">Reload Studio Store</button>
  </div>
</body>
</html>`;

function isCacheableResponse(res, expectType) {
  if (!res || !res.ok || res.type !== 'basic' || res.status !== 200) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (expectType === 'html') return ct.includes('text/html');
  if (expectType === 'script') {
    return !ct.includes('text/html') && (ct.includes('javascript') || ct.includes('ecmascript') || ct === '');
  }
  if (expectType === 'style') return !ct.includes('text/html') && (ct.includes('text/css') || ct === '');
  if (expectType === 'wasm') return !ct.includes('text/html');
  if (expectType === 'sqlite') return !ct.includes('text/html');
  if (expectType === 'manifest') return !ct.includes('text/html');
  if (expectType === 'image') return ct.startsWith('image/');
  return !ct.includes('text/html');
}

function getExpectedType(pathname) {
  if (/\.(m?js|cjs)$/i.test(pathname)) return 'script';
  if (/\.css$/i.test(pathname)) return 'style';
  if (/\.wasm$/i.test(pathname)) return 'wasm';
  if (/\.(sqlite|sqlite3|db)$/i.test(pathname)) return 'sqlite';
  if (/\.(webmanifest|json)$/i.test(pathname)) return 'manifest';
  if (/\.(png|jpe?g|webp|gif|svg|ico|avif)$/i.test(pathname)) return 'image';
  return 'other';
}

function recoveryResponse() {
  return new Response(RECOVERY_HTML, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          SHELL_ASSETS.map(async (asset) => {
            const res = await fetch(asset, { cache: 'no-store' });
            const expect = asset.endsWith('.html') ? 'html' : getExpectedType(asset);
            if (isCacheableResponse(res, expect)) {
              await cache.put(asset, res.clone());
            }
          })
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (type === 'CLEAR_CACHES') {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Never intercept cross-origin requests or IP lookups
  if (
    url.origin !== self.location.origin ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('ipapi.co')
  ) {
    return;
  }

  // Never intercept Vite dev/HMR source or module requests
  if (
    DEV_PATH_PREFIXES.some((prefix) => url.pathname.includes(prefix)) ||
    /\.(tsx?|jsx)$/i.test(url.pathname) ||
    url.searchParams.has('t') ||
    url.searchParams.has('v')
  ) {
    return;
  }

  // Navigation requests: network-first, ONLY cache valid 200 HTML
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(async (res) => {
          if (isCacheableResponse(res, 'html')) {
            const isStandaloneDoc =
              url.pathname.endsWith('/privacy.html') || url.pathname.endsWith('/terms.html');
            if (!isStandaloneDoc) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(SHELL_KEY, copy)).catch(() => undefined);
            }
            return res;
          }
          if (res.status >= 500) {
            const cachedShell = await caches.match(SHELL_KEY);
            if (isCacheableResponse(cachedShell, 'html')) {
              return cachedShell;
            }
            return recoveryResponse();
          }
          return res;
        })
        .catch(async () => {
          const cachedShell = await caches.match(SHELL_KEY);
          if (isCacheableResponse(cachedShell, 'html')) {
            return cachedShell;
          }
          return recoveryResponse();
        })
    );
    return;
  }

  const expectedType = getExpectedType(url.pathname);

  // Scripts, styles, manifest, wasm, and sqlite: network-first with safe cache fallback
  if (
    expectedType === 'script' ||
    expectedType === 'style' ||
    expectedType === 'manifest' ||
    expectedType === 'wasm' ||
    expectedType === 'sqlite'
  ) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (isCacheableResponse(res, expectedType)) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
          } else if (expectedType === 'script' || expectedType === 'style') {
            // Invalidate cached shell HTML if a referenced chunk returned 404/HTML
            caches.open(CACHE_NAME).then((cache) => cache.delete(SHELL_KEY)).catch(() => undefined);
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (isCacheableResponse(cached, expectedType)) return cached;
          return Response.error();
        })
    );
    return;
  }

  // Static images/icons: cache-first with safe MIME check
  if (expectedType === 'image') {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (isCacheableResponse(cached, 'image')) return cached;
        return fetch(req)
          .then((res) => {
            if (isCacheableResponse(res, 'image')) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
            }
            return res;
          })
          .catch(() => Response.error());
      })
    );
  }
});
