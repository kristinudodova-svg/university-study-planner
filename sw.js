const CACHE_NAME = 'study-comic-v25';
const ASSETS = ['./', './index.html', './styles.css', './comic-purple.css', './app.js', './lab-enhancements.js', './accounts.js', './profile-enhancements.js', './icon.svg', './site.webmanifest'];
const pageUrl = new URL('./index.html', self.location.href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Pre-cache independently: one missing/temporarily unavailable optional asset
    // must not prevent the new worker from installing and serving the app.
    await Promise.all(ASSETS.map(async path => {
      try {
        const request = new Request(path, { cache: 'reload' });
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response);
      } catch {
        // The network-first handler will retry when the asset is requested.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('study-comic-') && key !== CACHE_NAME) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      const fresh = await fetch(event.request, { cache: 'no-store' });
      if (fresh.ok) {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(event.request, fresh.clone());
        } catch {
          // Caching is best-effort; do not discard a successful network response.
        }
      }
      return fresh;
    } catch {
      const cached = await caches.match(event.request, { ignoreSearch: true })
        || await caches.match(pageUrl);
      return cached || new Response('Страница временно недоступна. Проверьте подключение к интернету и обновите страницу.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
