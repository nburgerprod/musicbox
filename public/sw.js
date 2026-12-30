// Keeps the app working offline after the first visit. Built assets have hashed names, so a cached
// copy is always right; the page itself is fetched fresh whenever there is a connection.
const CACHE = "music-box-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  event.respondWith(request.url.includes("/assets/") ? cacheFirst(request) : networkFirst(request));
});

async function store(request, response) {
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}
const cacheFirst = async (request) => (await caches.match(request)) ?? store(request, await fetch(request));
async function networkFirst(request) {
  try {
    return await store(request, await fetch(request));
  } catch (error) {
    const saved = await caches.match(request);
    if (saved) return saved;
    throw error;
  }
}
