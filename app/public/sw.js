// Offline support for David Render Studio.
// Pages and app files: network first, so a new deploy shows up straight away; the saved copy is the fallback offline.
// Fonts and icons: saved copy first. Calls to Kie.ai, Google and ComfyUI are never touched.
const VERSION = "__BUILD__";
const CACHE = `drs-${VERSION}`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("drs-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  const stable = /\.(woff2?|png|svg|webp)$/.test(url.pathname);
  e.respondWith(
    stable
      ? caches.match(req).then((hit) => hit || fetchAndSave(req))
      : fetchAndSave(req).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("./"))),
  );
});

async function fetchAndSave(req) {
  const res = await fetch(req);
  if (res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}
