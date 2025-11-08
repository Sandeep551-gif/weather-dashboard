// Simple service worker: precache static assets, runtime cache for weather responses.
const CACHE_NAME = 'weather-dashboard-v1';
const DATA_CACHE = 'weather-data-v1';
const FILES_TO_CACHE = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './manifest.json',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js'
];

self.addEventListener('install', (evt) => {
  evt.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (evt) => {
  evt.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.map(k => {
        if (k !== CACHE_NAME && k !== DATA_CACHE) return caches.delete(k);
      })
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (evt) => {
  const url = new URL(evt.request.url);

  // For Open-Meteo API responses: network-first with cache fallback
  if (url.hostname.includes('open-meteo.com') || url.hostname.includes('geocoding-api.open-meteo.com')) {
    evt.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        try {
          const response = await fetch(evt.request);
          // store a clone
          cache.put(evt.request, response.clone());
          return response;
        } catch (err) {
          const cached = await cache.match(evt.request);
          if (cached) return cached;
          return new Response('[]', { headers: { 'Content-Type': 'application/json' } });
        }
      })
    );
    return;
  }

  // For navigation & assets: cache-first
  evt.respondWith(
    caches.match(evt.request).then((response) => {
      return response || fetch(evt.request).catch(() => caches.match('./'));
    })
  );
});