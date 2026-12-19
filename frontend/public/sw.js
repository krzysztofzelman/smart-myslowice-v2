const CACHE = 'smart-msw-v3';

const PRECACHE = [
  '/',
  '/index.html',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);

  // Cross-origin requests (OSM map tiles, fonts) go straight to the network.
  // This avoids the SW connect-src CSP restriction and respects tile providers.
  if (url.origin !== self.location.origin) return;

  // Pass API requests through — no caching, fail gracefully when offline
  if (url.pathname.startsWith('/api')) return;

  // Vite dev server handles these itself — don't intercept
  if (
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/node_modules/')
  ) return;

  // Stale-while-revalidate for everything else
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok && response.type !== 'opaque') {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      // Return cache immediately if available, update in background
      if (cached) {
        networkFetch; // fire-and-forget update
        return cached;
      }

      // Nothing in cache — wait for network
      const networkResponse = await networkFetch;
      if (networkResponse) return networkResponse;

      // Offline fallback for navigation
      if (request.mode === 'navigate') {
        return cache.match('/index.html');
      }
    })
  );
});
