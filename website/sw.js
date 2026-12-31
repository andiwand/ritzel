// Keeps the whole app on the device, so that it opens without the internet.
// website/build.py fills in the version and the files.
const version = "ritzel-dev";
const files = [];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(version)
    .then(cache => cache.addAll(files.map(file => new Request(file, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith("ritzel-") && key !== version).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(version)
    .then(cache => cache.match(event.request, { ignoreSearch: true }))
    .then(found => found ?? fetch(event.request)));
});
