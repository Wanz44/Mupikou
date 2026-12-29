/* Mupikou minimal Service Worker
 * Security rule: NEVER cache /api/* responses (company data) or non-GET requests.
 * Only static shell assets and /offline.html are cached.
 */

const CACHE_VERSION = 'v1';
const STATIC_CACHE = `mupikou-static-${CACHE_VERSION}`;
const OFFLINE_URL = '/offline.html';

const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

const STATIC_EXTENSIONS = [
  '.js',
  '.mjs',
  '.css',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
];

function isApiPath(pathname) {
  return pathname === '/api' || pathname.startsWith('/api/');
}

function isStaticAssetRequest(url, request) {
  if (url.pathname === '/sw.js') return false;
  if (isApiPath(url.pathname)) return false;
  if (url.pathname === '/manifest.webmanifest' || url.pathname === OFFLINE_URL) return true;
  if (url.pathname.startsWith('/assets/')) return true;
  if (request.destination === 'script' || request.destination === 'style' || request.destination === 'image' || request.destination === 'font') {
    return true;
  }
  const lower = url.pathname.toLowerCase();
  return STATIC_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  // Do NOT call self.skipWaiting() automatically so we never interrupt active typing/forms.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('mupikou-static-') && key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET requests (POST, PUT, PATCH, DELETE, etc.)
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin requests
  if (url.origin !== self.location.origin) return;

  // CRITICAL: Never cache or intercept /api/* company data endpoints
  if (isApiPath(url.pathname)) return;

  // Never cache the service worker script itself
  if (url.pathname === '/sw.js') return;

  // Page navigations: network-first, fall back to offline.html when offline.
  // We never cache authenticated HTML responses.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        const offlineResponse = await cache.match(OFFLINE_URL);
        return (
          offlineResponse ||
          new Response('Hors connexion', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      })
    );
    return;
  }

  // Only handle static assets
  if (!isStaticAssetRequest(url, request)) return;

  // Manifest: network-first with cache fallback so updates propagate quickly
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(STATIC_CACHE);
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || Response.error();
        })
    );
    return;
  }

  // Static files: cache-first, populate cache only for valid non-JSON responses
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then(async (response) => {
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (
          response.ok &&
          response.type === 'basic' &&
          !contentType.includes('application/json') &&
          !contentType.includes('text/html')
        ) {
          const cache = await caches.open(STATIC_CACHE);
          cache.put(request, response.clone());
        }
        return response;
      });
    })
  );
});
