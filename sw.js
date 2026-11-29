/**
 * ============================================================================
 * DOMPETKU SERVICE WORKER (sw.js)
 * Versi Cache: dompetku-v3.1.0
 * Strategi:
 *  1. Bypass total untuk request POST & endpoint Google Apps Script (API).
 *  2. Network-First untuk navigasi & index.html agar update kode selalu segar.
 *  3. Stale-While-Revalidate untuk aset statis & CDN (Tailwind, Lucide, Chart.js, jsPDF).
 *  4. Fitur Push Notification dinonaktifkan sementara sesuai spesifikasi.
 * ============================================================================
 */

const CACHE_VERSION = 'dompetku-v3.1.1';
const STATIC_CACHE = CACHE_VERSION + '-static';
const RUNTIME_CACHE = CACHE_VERSION + '-runtime';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

const TRUSTED_CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'cdn.jsdelivr.net',
  'unpkg.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

// ============================ INSTALL ============================
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(async cache => {
      // Gunakan Promise.allSettled agar jika salah satu file opsional (mis. ikon) belum ada,
      // proses instalasi Service Worker tidak gagal total.
      await Promise.allSettled(
        CORE_ASSETS.map(url =>
          fetch(new Request(url, { cache: 'reload' }))
            .then(response => {
              if (response && response.ok) {
                return cache.put(url, response);
              }
              return null;
            })
            .catch(() => null)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// ============================ ACTIVATE ============================
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== STATIC_CACHE && key !== RUNTIME_CACHE)
          .map(oldKey => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

// ============================ FETCH ============================
self.addEventListener('fetch', event => {
  const req = event.request;

  // Abaikan method selain GET (mis. POST ke Google Apps Script)
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Abaikan skema non-http(s) seperti chrome-extension://
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Jangan pernah cache API Google Apps Script
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com')
  ) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isTrustedCdn = TRUSTED_CDN_HOSTS.some(host => url.hostname === host || url.hostname.endsWith('.' + host));

  // 1. Navigasi / Dokumen HTML -> Network-First dengan fallback cache
  if (req.mode === 'navigate' || (isSameOrigin && (url.pathname.endsWith('/') || url.pathname.endsWith('.html')))) {
    event.respondWith(
      fetch(req)
        .then(networkRes => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(STATIC_CACHE).then(cache => cache.put('./index.html', copy)).catch(() => {});
          }
          return networkRes;
        })
        .catch(async () => {
          const cachedExact = await caches.match(req);
          if (cachedExact) return cachedExact;
          const cachedIndex = await caches.match('./index.html');
          if (cachedIndex) return cachedIndex;
          return new Response(
            '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DompetKu Offline</title></head>' +
            '<body style="background:#0a0a0a;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;padding:24px">' +
            '<div><h2 style="color:#ccff00">DompetKu Sedang Offline</h2><p style="color:#a1a1aa;font-size:14px">Periksa koneksi internet Anda lalu muat ulang halaman.</p></div></body></html>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        })
    );
    return;
  }

  // 2. Aset lokal & CDN terpercaya -> Stale-While-Revalidate
  if (isSameOrigin || isTrustedCdn) {
    event.respondWith(
      caches.match(req).then(cachedRes => {
        const fetchPromise = fetch(req)
          .then(networkRes => {
            if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
              const copy = networkRes.clone();
              caches.open(RUNTIME_CACHE).then(cache => cache.put(req, copy)).catch(() => {});
            }
            return networkRes;
          })
          .catch(() => null);

        return cachedRes || fetchPromise;
      })
    );
  }
});

// ============================ MESSAGE HANDLER ============================
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
