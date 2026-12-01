const CACHE_NAME = 'study-comic-v19';
const ASSETS = ['./', './index.html', './styles.css', './comic-purple.css', './app.js', './lab-enhancements.js', './accounts.js', './icon.svg', './site.webmanifest'];
const NETWORK_TIMEOUT_MS = 4500;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

async function addPageEnhancements(response) {
  if (!response || !response.ok) return response;
  const html = await response.text();
  const scripts = '<script src="./lab-enhancements.js?v=7"></script><script src="./accounts.js?v=7"></script>';
  const updated = html.includes('accounts.js') ? html : html.replace(/<\/body\s*>/i, `${scripts}</body>`);
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  return new Response(updated, { status: response.status, statusText: response.statusText, headers });
}

function fetchWithTimeout(request) {
  return new Promise((resolve, reject) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
    fetch(request, { signal: controller.signal }).then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

async function handleNavigation(request) {
  try {
    const response = await fetchWithTimeout(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
      return await addPageEnhancements(response);
    }
    throw new Error(`Navigation failed: ${response.status}`);
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true }) || await caches.match('./index.html');
    return addPageEnhancements(cached);
  }
}

async function handleStaticAsset(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetchWithTimeout(request);
  if (response.ok) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  const url = new URL(request.url);
  const isStatic = request.destination === 'script' || request.destination === 'style' || /\.(?:js|css)$/.test(url.pathname);
  if (isStatic) {
    event.respondWith(handleStaticAsset(request).catch(async () => {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;
      return new Response('Ресурс пока недоступен. Проверьте подключение и обновите страницу.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }));
    return;
  }

  event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
});
