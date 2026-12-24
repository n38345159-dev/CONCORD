/* Concord service worker: lets Chrome install Concord as an app and open it
   offline. Always tries the network first, so updates show up right away;
   the saved copy is only used when there's no connection. */
const CACHE = 'concord-v5';
const CORE = ['./', 'index.html', 'web-backend.js', 'snm.js', 'arcade.js', 'pond.js', 'tides.js', 'hop.js', 'hollow.js', 'rng.js', 'vendor/nostr.bundle.js', 'vendor/pq.min.js', 'vendor/three.min.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })
    .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});

/* A push from Concord's notification helper (push/): show it like Discord would.
   Only ONE notification per message: if Concord already showed one with the same tag, keep it. */
const GENERIC = /^(💬 sent (you )?a message|sent a message)$/;
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { t: 'Concord', b: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const ua = self.navigator.userAgent || '', safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|Android/.test(ua);
    // Concord is open and you're looking at it: its own popup already shows. (Safari always needs a notification.)
    if (!safari && list.some(c => c.visibilityState === 'visible' && c.focused)) return;
    const old = d.tag ? (await self.registration.getNotifications({ tag: d.tag }))[0] : null;
    if (old && !safari) return;                       // already showing this exact message
    let t = d.t || 'Concord', b = d.b || '';
    if (old && (GENERIC.test(b.split(': ').pop()) || !b)) { t = old.title; b = old.body; }   // keep the one that shows the text
    return self.registration.showNotification(t, { body: b, tag: d.tag || undefined, renotify: false, silent: !!old, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { nfg: d.g || '' }, actions: /^(dm|grp|ch):/.test(d.g || '') ? [{ action: 'reply', title: '↩ Reply' }] : [] });
  })());
});

/* Tapping a real notification brings Concord to the front and opens that chat. */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const data = e.notification.data || {}, reply = e.action === 'reply' && data.nfg, go = reply ? null : data.go, nfg = data.nfg;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(w => new URL(w.url).pathname.startsWith(new URL(self.registration.scope).pathname)) || list[0];
    if (c) { if (go) c.postMessage({ nfgo: go }); else if (nfg) c.postMessage({ nfg, reply: !!reply }); return c.focus ? c.focus() : c; }
    return self.clients.openWindow ? self.clients.openWindow('./' + (nfg ? '#nf=' + encodeURIComponent(nfg) + (reply ? '&r=1' : '') : '')) : null;
  }));
});
