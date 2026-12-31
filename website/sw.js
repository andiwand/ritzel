// build.py fills in the asset list and content version.
const version = "ritzel-dev";
const files = [];
const prefix = self.registration.scope + "#";
const cacheName = prefix + version;

async function install() {
  const cache = await caches.open(cacheName);
  await cache.addAll(files.map(file => new Request(file, { cache: "reload" })));
  await self.skipWaiting();
}

async function activate() {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix + "ritzel-") && key !== cacheName) await caches.delete(key);
  }
  await self.clients.claim();
}

async function serve(request) {
  const cache = await caches.open(cacheName);
  return await cache.match(request, { ignoreSearch: true }) ?? fetch(request);
}

self.addEventListener("install", event => event.waitUntil(install()));
self.addEventListener("activate", event => event.waitUntil(activate()));
self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method === "GET" && new URL(request.url).origin === location.origin) {
    event.respondWith(serve(request));
  }
});
