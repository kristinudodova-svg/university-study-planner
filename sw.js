const CACHE_NAME = 'study-comic-v13';
const ASSETS = ['./', './index.html', './styles.css', './comic-purple.css', './app.js', './lab-enhancements.js', './accounts.js', './icon.svg', './site.webmanifest'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

async function addPageEnhancements(response) {
  if (!response || !response.ok) return response;
  const html = await response.text();
  const scripts = '<script src="./lab-enhancements.js?v=1"></script><script src="./accounts.js?v=1"></script>';
  const updated = html.includes('accounts.js') ? html : html.replace(/<\/body\s*>/i, `${scripts}</body>`);
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  return new Response(updated, { status: response.status, statusText: response.statusText, headers });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone());
        return await addPageEnhancements(response);
      } catch {
        const cached = await caches.match(request) || await caches.match('./index.html');
        return addPageEnhancements(cached);
      }
    })());
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  })));
});
