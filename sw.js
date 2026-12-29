// Versioned offline cache: precache the app shell, cache-first, explicit SKIP_WAITING for calm 1-tap refresh.
const VERSION = 'cantores-v1.3.0';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/data/hymns.js',
  './js/data/lessons.js',
  './js/lib/audio.js',
  './js/lib/midi.js',
  './js/lib/pitch.js',
  './js/lib/staff.js',
  './js/lib/keyboard.js',
  './js/lib/trainer.js',
  './js/lib/progress.js',
  './js/lib/notes.js',
  './js/lib/status.js',
  './js/data/foundations.js',
  './js/lib/foundations.js',
  './js/lib/foundationsDiagrams.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
