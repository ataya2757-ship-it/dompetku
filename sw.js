// [FIXED: BUG-19] v86: precache index1.html, stale-while-revalidate aset, offline fallback
const CACHE_NAME = 'dompetku-v100';
const SHELL = ['./', './index1.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // POST ke Apps Script tidak pernah di-cache
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;        // CDN & Google: biarkan browser (lihat saran self-host di patch)

  if (req.mode === 'navigate') {                          // network-first, fallback shell offline
    e.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put('./index1.html', copy)); }
        return res;
      }).catch(() => caches.match('./index1.html').then(r => r || caches.match('./')))
    );
    return;
  }
  e.respondWith(                                           // stale-while-revalidate
    caches.match(req).then(cached => {
      const net = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
