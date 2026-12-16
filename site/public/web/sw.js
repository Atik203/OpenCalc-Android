// OpenCalc hosted web edition — service worker.
// Scope: /web/ (also imported by /web-entry-sw.js for the bare /web URL).
// Caches the self-contained calculator shell, manifest and icons so the web
// calculator keeps working offline after the first load.
// Bump CACHE_NAME whenever the precache list or cached asset contents change.
const CACHE_PREFIX = "opencalc-web-";
const CACHE_NAME = CACHE_PREFIX + "v4";
const INDEX_URL = "/web/index.html";
const PRECACHE_URLS = [
  "/web/index.html",
  "/web/manifest.webmanifest",
  "/web/icons/icon-192.png",
  "/web/icons/icon-512.png",
  "/web/icons/icon-maskable-512.png",
  "/web/icons/apple-touch-icon.png",
  "/web/lite/fx-991ex-black-white.webp",
  "/web/lite/fx-991ex-blue.webp",
  "/web/lite/fx-991ex-pink.webp",
  "/web/lite/fx-991cw-black-white.webp",
  "/web/lite/fx-991cw-pink.webp",
  "/web/lite/fx-991es-plus-black-white.webp",
  "/web/lite/fx-991es-plus-blue.webp",
  "/web/lite/fx-991es-plus-pink.webp",
  "/web/lite/fx-991es-plus-classic.webp",
  "/web/lite/fx-100ms-black-white.webp",
  "/web/lite/fx-100ms-classic.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isWebPath(pathname) {
  return pathname === "/web" || pathname.startsWith("/web/");
}

async function cachedIndex(cache) {
  return (
    (await cache.match(INDEX_URL, { ignoreSearch: true })) ||
    (await cache.match(INDEX_URL)) ||
    null
  );
}

async function handleNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      // Keep the latest online navigation response under the canonical index
      // key so /web/, /web and /web/index.html?… all resolve offline.
      await cache.put(INDEX_URL, response.clone()).catch(() => {});
    }
    return response;
  } catch (_) {
    const cached = await cachedIndex(cache);
    if (cached) return cached;
    return new Response("OpenCalc is offline and has not been cached yet.", {
      status: 503,
      statusText: "Offline",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function handleAsset(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      await cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (_) {
    return new Response("", { status: 504, statusText: "Offline" });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }
  // Only same-origin /web/ resources; skip GitHub API and other cross-origin calls.
  if (url.origin !== self.location.origin) return;
  if (!isWebPath(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(handleAsset(request));
});
