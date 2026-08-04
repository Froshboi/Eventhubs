const CACHE =
  "eventhub-v2";

self.addEventListener(
  "install",
  (event) => {
    self.skipWaiting();

    event.waitUntil(
      caches.open(CACHE).then(
        (cache) =>
          cache.addAll([
            "/",
            "/manifest.webmanifest",
            "/icon-192.png",
            "/icon-512.png",
          ])
      )
    );
  }
);

self.addEventListener(
  "activate",
  (event) => {
    event.waitUntil(
      self.clients.claim()
    );
  }
);

self.addEventListener(
  "fetch",
  (event) => {
    event.respondWith(
      caches
        .match(
          event.request
        )
        .then(
          (cached) =>
            cached ||
            fetch(
              event.request
            )
        )
    );
  }
);

self.addEventListener(
  "push",
  (event) => {
    let data = {
      title:
        "EventHub",
      body:
        "You have a notification.",
    };

    try {
      data =
        event.data.json();
    } catch {}

    event.waitUntil(
      self.registration.showNotification(
        data.title,
        {
          body:
            data.body,
          icon:
            "/icon-192.png",
          badge:
            "/icon-192.png",
        }
      )
    );
  }
);