const CACHE_NAME = 'ubuntu-aid-shell-v1';
const SCOPE_URL = new URL(self.registration.scope);
const APP_SHELL = new URL('./', SCOPE_URL).href;
const PRE_CACHE = [APP_SHELL, new URL('manifest.webmanifest', SCOPE_URL).href, new URL('ubuntu-aid-mark.svg', SCOPE_URL).href];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRE_CACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('ubuntu-aid-') && key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || request.headers.has('authorization')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((response) => response.ok ? response : caches.match(APP_SHELL)).catch(() => caches.match(APP_SHELL)));
    return;
  }

  if (url.pathname.startsWith(SCOPE_URL.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok && response.type === 'basic' && /\/assets\/[^/]+\.[a-f0-9]{8,}\./i.test(url.pathname)) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    })));
  }
});
