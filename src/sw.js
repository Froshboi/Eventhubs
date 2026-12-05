const CACHE_NAME = `eventshub-${__EVENTSHUB_BUILD_ID__}`;
const ICONS = ["/icon-192.png", "/icon-512.png", "/apple-touch-icon.png"];
const precacheManifest = self.__WB_MANIFEST;

void precacheManifest;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ICONS)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((cacheName) => cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request, { cache: "no-store" }));
    return;
  }

  if (
    url.pathname.startsWith("/assets/") ||
    request.destination === "script" ||
    url.pathname.endsWith(".js")
  ) {
    event.respondWith(fetch(request, { cache: "no-store" }));
    return;
  }

  if (ICONS.includes(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;

        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  event.respondWith(fetch(request));
});

self.addEventListener("push", (event) => {
  let data = {
    title: "EventsHub",
    body: "You have a notification.",
  };

  try {
    data = event.data.json();
  } catch {
    // Keep the generic notification when the push payload isn't JSON.
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
    }),
  );
});
