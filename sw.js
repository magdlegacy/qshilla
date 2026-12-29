/* v118 self-destruct: Q Shilla no longer uses a service worker.
   Any device still controlled by an old SW gets this file on its
   next update check; it clears all caches, unregisters itself and
   reloads open windows once so they load fresh from the network. */
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch (_) {}
    try { await self.registration.unregister(); } catch (_) {}
    try {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of list) { try { await c.navigate(c.url); } catch (_) {} }
    } catch (_) {}
  })());
});
self.addEventListener('fetch', () => { /* network only, never cache */ });
