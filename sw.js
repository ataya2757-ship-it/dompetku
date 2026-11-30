/**
 * ============================================================================
 * DOMPETKU PWA SERVICE WORKER (sw.js v4.0.0)
 * Strategi:
 * - Network-First + Bypass Cache untuk Google Apps Script API (script.google.com)
 * - Stale-While-Revalidate untuk aset statis PWA (index.html, manifest, ikon)
 * - Offline Fallback yang aman agar aplikasi tidak pernah blank screen
 * ============================================================================
 */

const CACHE_NAME = 'dompetku-savvr-shell-v4.0.1';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.warn('[SW] Precache warning:', err);
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // 1. Jangan pernah cache request POST atau request ke Google Apps Script / Google APIs
  if (
    req.method !== 'GET' ||
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com') ||
    url.hostname.includes('generativelanguage.googleapis.com') ||
    url.hostname.includes('api.groq.com') ||
    url.hostname.includes('openrouter.ai')
  ) {
    return;
  }

  // 2. Untuk navigasi halaman (HTML), utamakan jaringan agar update terbaru langsung tampil
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return networkRes;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 3. Untuk aset statis (CSS, JS, Font, Ikon): Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cachedRes) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200 && (url.origin === self.location.origin || url.hostname.includes('fonts.'))) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() => cachedRes);

      return cachedRes || fetchPromise;
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
