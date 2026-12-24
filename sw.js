/* Concord service worker: lets Chrome install Concord as an app and open it
   offline. Always tries the network first, so updates show up right away;
   the saved copy is only used when there's no connection. */
const CACHE = 'concord-v2';
const CORE = ['./', 'index.html', 'web-backend.js', 'snm.js', 'arcade.js', 'pond.js', 'tides.js', 'hop.js', 'hollow.js', 'rng.js', 'vendor/nostr.bundle.js', 'vendor/pq.min.js', 'vendor/three.min.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })
    .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});

/* Tapping a real notification brings Concord to the front and opens that chat. */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const go = e.notification.data && e.notification.data.go;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(w => new URL(w.url).pathname.startsWith(new URL(self.registration.scope).pathname)) || list[0];
    if (c) { if (go) c.postMessage({ nfgo: go }); return c.focus ? c.focus() : c; }
    return self.clients.openWindow ? self.clients.openWindow('./') : null;
  }));
});
