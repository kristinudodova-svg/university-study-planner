const CACHE_NAME = 'study-comic-v12';
const ASSETS = ['./', './index.html', './styles.css', './comic-purple.css', './app.js', './lab-enhancements.js', './icon.svg', './site.webmanifest'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

async function addLabEnhancements(response) {
  if (!response || !response.ok) return response;
  const html = await response.text();
  const injection = '<script src="./lab-enhancements.js?v=1"><\\/script>';
  const updated = html.includes('lab-enhancements.js') ? html : html.replace(/<\\/body\\s*>/i, `${injection}</body>`);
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
        return await addLabEnhancements(response);
      } catch {
        const cached = await caches.match(request) || await caches.match('./index.html');
        return addLabEnhancements(cached);
      }
    })());
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  })));
});
