/**
 * The ChloroFilOS service worker (spec §11.5, plan Phase 5e): registered by production builds only
 * (src/main.tsx). `sw-precache.js`, written by the build (vite.config.ts `precacheList`), sets
 * `self.CHLOROFIL_PRECACHE = { version, urls }`: the build's hashed assets, cached on install
 * under one cache per build. Navigations to the app (`./`, `index.html`) and `config.json` go to
 * the network first and fall back
 * to the cache offline; precached assets come from the cache. Nothing else is intercepted, so
 * backend and `/assistant/` requests are never cached. A new build replaces the old cache.
 *
 * Web Push (plan Phase 8e): a `push` shows the backend's payload `{ title, body, cardId?,
 * workspaceId? }` as a notification; a click on it focuses an open window of the app and posts it
 * `{ type: "chlorofil:open", cardId, workspaceId }` (the app focuses the card), else opens the
 * app at the card's deep link (`#/c/<id>`).
 */
importScripts("sw-precache.js");

const PRECACHE = self.CHLOROFIL_PRECACHE ?? { version: "dev", urls: [] };
const CACHE = `chlorofil-${PRECACHE.version}`;
const SCOPE = new URL(self.registration.scope);
const SHELL = new URL("index.html", SCOPE).href;
const CONFIG = new URL("config.json", SCOPE).href;
const ASSETS = new Set(PRECACHE.urls.map((url) => new URL(url, SCOPE).href));

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([SHELL, ...ASSETS]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("chlorofil-") && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** The network's answer, kept in the cache for offline use; the cached copy when it fails. */
async function networkFirst(request, key) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(key, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(key);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.hash = "";
  const shell = url.href === SCOPE.href || url.href === SHELL;
  if (request.mode === "navigate" && shell && !url.search) {
    event.respondWith(networkFirst(request, SHELL));
  } else if (url.href === CONFIG) {
    event.respondWith(networkFirst(request, CONFIG));
  } else if (ASSETS.has(url.href)) {
    event.respondWith(caches.match(url.href).then((cached) => cached ?? fetch(request)));
  }
});

/** The push payload as JSON, or a text body; `{}` when there is none. */
function payloadOf(event) {
  if (!event.data) return {};
  try {
    const value = event.data.json();
    return value && typeof value === "object" ? value : {};
  } catch {
    return { body: event.data.text() };
  }
}

self.addEventListener("push", (event) => {
  const payload = payloadOf(event);
  const title = typeof payload.title === "string" && payload.title ? payload.title : "ChloroFilOS";
  const data = {
    ...(typeof payload.cardId === "string" ? { cardId: payload.cardId } : {}),
    ...(typeof payload.workspaceId === "string" ? { workspaceId: payload.workspaceId } : {}),
  };
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof payload.body === "string" ? payload.body : "",
      icon: new URL("icon.svg", SCOPE).href,
      data,
    }),
  );
});

/** Focuses (or opens) the app at the clicked notification's card. */
async function openFromNotification(data) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const app = windows.find((client) => client.url.startsWith(SCOPE.href));
  if (app) {
    await app.focus().catch(() => undefined);
    app.postMessage({ type: "chlorofil:open", ...data });
    return;
  }
  const hash = data.cardId ? `#/c/${encodeURIComponent(data.cardId)}` : "#/";
  await self.clients.openWindow(new URL(hash, SCOPE).href);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openFromNotification(event.notification.data ?? {}));
});
