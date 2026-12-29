// Network first (so updates arrive at once), cached copy when offline or slow.
const CACHE = "stimulus2-v1";
const SDK = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
const FILES = ["./", "./index.html", "./manifest.json", "./app.js", "./data.js", "./logic.js", "./config.js", SDK];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || (new URL(req.url).origin !== location.origin && req.url !== SDK)) return;
  const net = fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  });
  const slow = new Promise((_, reject) => setTimeout(reject, 3000));
  e.respondWith(Promise.race([net, slow]).catch(() => caches.match(req).then((c) => c || net)));
});
