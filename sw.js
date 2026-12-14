/* Coach Pro service worker — Web Push + fresh-page delivery */
/* version: 2026-12-13-livefix3
   Cache bump for the live-coverage fix (Liga MX/MLS/BRA/NED scores keys
   added to the index) on top of the arena-art port below
   (arena-nba/nfl/nhl/mlb/ufc.jpg are
   new files; the versioned cache name retires anything older). Earlier
   bump for the stadium-art swap: the byte change installs this SW,
   activate deletes the previous cache, so the new stadium-wide.jpg is
   fetched fresh on the first open under this SW instead of being served
   stale-while-revalidate from the old cache.
   The previous SW had NO fetch handler, so nothing ever fought the
   browser/HTTP cache or iOS's habit of resurrecting the page it already
   had in memory: a deploy could sit on the server while the phone kept
   running the old app. Now every navigation is NETWORK-FIRST with
   cache:'no-store' (bypasses the HTTP cache), falling back to the last
   cached copy only when offline. A new sw.js byte-change installs this
   SW, skipWaiting + clients.claim put it in charge immediately, and the
   versioned cache name retires anything an older SW stored. */
const CACHE = 'coachpro-v2026-12-13-estaduais';
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return; // feeds/APIs: straight to network, untouched
  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html');
  if (isPage) {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-store' });
        const c = await caches.open(CACHE);
        c.put('index.html', fresh.clone());
        return fresh;
      } catch (_) {
        const c = await caches.open(CACHE);
        const hit = (await c.match('index.html')) || (await c.match(req));
        return hit || Response.error();
      }
    })());
    return;
  }
  /* Same-origin static assets (icons, stadium art): stale-while-revalidate */
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  })());
});
self.addEventListener('push', e => {
  let data = { title: 'Coach Pro', body: 'New alert from Coach Pro' };
  try { data = Object.assign(data, e.data.json()); } catch (_) {
    if (e.data) data.body = e.data.text();
  }
  e.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    data: { url: data.url || './index.html' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './index.html';
  e.waitUntil(clients.matchAll({ type: 'window' }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return clients.openWindow(url);
  }));
});
