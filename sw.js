// KING RUNNER — offline cache (Cloudflare Pages friendly, no build step).
// Caches the whole app shell so the installed/downloaded game keeps working
// offline after first load. Bump VERSION whenever app files change.
const CACHE = 'king-runner-v1';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './src/main.js',
  './src/models.js',
  './src/environment.js',
  './src/audioManager.js',
  './src/profile.js',
  './lib/three.module.min.js',
  './manifest.webmanifest',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // YouTube embeds etc. pass through
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached; // cache-first: instant + offline
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
