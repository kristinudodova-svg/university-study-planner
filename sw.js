const CACHE_NAME = 'study-comic-v22';
const ASSETS = ['./', './index.html', './styles.css', './comic-purple.css', './app.js', './lab-enhancements.js', './accounts.js', './profile-enhancements.js', './icon.svg', './site.webmanifest'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(ASSETS.map(asset => cache.add(asset)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

async function enhancePage(response) {
  if (!response || !response.ok) return response;
  const html = await response.text();
  const scripts = '<script src="./lab-enhancements.js?v=10"></script><script src="./accounts.js?v=10"></script><script src="./profile-enhancements.js?v=1"></script>';
  const updated = html.includes('profile-enhancements.js') ? html : html.replace(/<\/body\s*>/i, `${scripts}</body>`);
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  return new Response(updated, { status: response.status, statusText: response.statusText, headers });
}

async function removeSundayFromApp(response) {
  if (!response || !response.ok) return response;
  let script = await response.text();
  // The app stores weekdays in the DAYS array; removing Sunday here also
  // keeps its day selector and rendered schedule aligned with weekdays.
  script = script.replace(/(const\s+DAYS\s*=\s*\[[^\]]*?)\s*,\s*['"]Воскресенье['"]\s*(?=\])/u, '$1');
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  return new Response(script, { status: response.status, statusText: response.statusText, headers });
}

async function getCached(request) {
  return await caches.match(request, { ignoreSearch: true }) || await caches.match(new URL(request.url).pathname);
}

async function handleNavigation(request, event) {
  const cached = await getCached(request) || await caches.match('./index.html');
  if (cached) {
    event.waitUntil((async () => {
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await (await caches.open(CACHE_NAME)).put(request, fresh);
      } catch {}
    })());
    return enhancePage(cached);
  }
  try {
    const fresh = await fetch(request);
    if (fresh.ok) await (await caches.open(CACHE_NAME)).put(request, fresh.clone());
    return enhancePage(fresh);
  } catch {
    return new Response('Не удалось загрузить сайт. Проверьте подключение к интернету.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

async function handleAsset(request) {
  let response = await getCached(request);
  if (!response) {
    response = await fetch(request);
    if (response.ok) await (await caches.open(CACHE_NAME)).put(request, response.clone());
  }
  if (new URL(request.url).pathname.endsWith('/app.js') || new URL(request.url).pathname === '/app.js') {
    return removeSundayFromApp(response);
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request, event));
    return;
  }

  const url = new URL(request.url);
  const isAsset = request.destination === 'script' || request.destination === 'style' || /\.(?:js|css)$/.test(url.pathname);
  if (isAsset) {
    event.respondWith(handleAsset(request).catch(async () => {
      const cached = await getCached(request);
      return cached || new Response('Ресурс недоступен.', { status: 503 });
    }));
    return;
  }

  event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
});
