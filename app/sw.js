const CACHE = "extraction-navigator";
const FILES = ["./", "navigator.json", "bean-192.png"];

self.addEventListener("install", ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", ev => ev.waitUntil(self.clients.claim()));

self.addEventListener("fetch", ev => {
  if (ev.request.method !== "GET" || !ev.request.url.startsWith(self.registration.scope)) return;
  ev.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(ev.request);
      if (res.ok) ev.waitUntil(cache.put(ev.request, res.clone()));
      return res;
    } catch (e) {
      const saved = await cache.match(ev.request, { ignoreSearch: true });
      if (saved) return saved;
      throw e;
    }
  })());
});
