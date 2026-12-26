/*
 * Opens the home of a student without a connection. It is registered for
 * "/dashboard" only, so no other page of the app is ever served from here.
 *
 * What it keeps has no personal data: the page is the same for everybody, and
 * the todos are in the storage of the page itself.
 */
const CACHE = "tutly-home-1";
const HOME = "/dashboard";
/** The page of the last visit, until its scripts are known as well. */
const LATEST = "/dashboard?latest";
const PATIENCE_MS = 4000;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  const clean = async () => {
    for (const name of await caches.keys())
      if (name.startsWith("tutly-home-") && name !== CACHE)
        await caches.delete(name);
    await self.clients.claim();
  };
  event.waitUntil(clean());
});

const isPage = (response) =>
  response.ok &&
  !response.redirected &&
  (response.headers.get("content-type") || "").includes("text/html");

/** The network first, so that a new version is never held back. */
async function openHome(event) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(event.request).then((response) => {
    // Beside the answer, which does not wait for it.
    if (isPage(response)) event.waitUntil(cache.put(LATEST, response.clone()));
    return response;
  });
  const kept = await cache.match(HOME);
  if (!kept) return fresh;
  const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
  const response = await Promise.race([fresh.catch(() => undefined), patience]);
  return response && response.status < 500 ? response : kept;
}

/** Scripts and styles have a new name when they change. */
async function openFile(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request.url)) || fetch(request);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    if (url.pathname === HOME) event.respondWith(openHome(event));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(openFile(request));
  }
});

/** The page and its files belong together, so both are replaced at once. */
async function keep(files) {
  const cache = await caches.open(CACHE);
  const page = (await cache.match(LATEST)) || (await fetch(HOME));
  if (!isPage(page)) return;
  for (const file of files)
    if (!(await cache.match(file))) await cache.add(file);
  await cache.put(HOME, page.clone());
  const known = new Set([HOME, LATEST, ...files]);
  for (const { url } of await cache.keys()) {
    const { pathname, search } = new URL(url);
    if (!known.has(pathname + search)) await cache.delete(url);
  }
}

self.addEventListener("message", (event) => {
  const files = event.data && event.data.keepHome;
  if (!Array.isArray(files)) return;
  // Without a connection the last ones stay.
  event.waitUntil(keep(files).catch(() => undefined));
});
