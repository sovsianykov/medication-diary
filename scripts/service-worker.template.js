/* PWA_CONFIG */
const ASSETS = new Map(CONFIG.assets.map((asset) => [new URL(asset.url, self.location.origin).href, asset]));
const SHELL = new URL(`${CONFIG.basePath}/index.html`, self.location.origin).href;

async function digest(response) {
  const bytes = await response.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function complete(cache) {
  for (const asset of CONFIG.assets) {
    const response = await cache.match(new URL(asset.url, self.location.origin).href);
    if (!response || await digest(response) !== asset.hash) return false;
  }
  return true;
}
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CONFIG.cacheName);
    for (const asset of CONFIG.assets) {
      const url = new URL(asset.url, self.location.origin);
      if (url.origin !== self.location.origin) throw new Error("Cross-origin asset rejected");
      const response = await fetch(url.href, { cache: "no-store", credentials: "same-origin", redirect: "error" });
      if (!response.ok || response.type === "opaque" || await digest(response.clone()) !== asset.hash) throw new Error(`Invalid application asset: ${url.pathname}`);
      await cache.put(url.href, response);
    }
    if (!await complete(cache)) throw new Error("Application cache is incomplete");
  })());
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  let key;
  if (request.mode === "navigate" && (url.pathname === `${CONFIG.basePath}/` || url.pathname === `${CONFIG.basePath}/index.html`)) key = SHELL;
  else if (!url.search && ASSETS.has(url.href)) key = url.href;
  if (!key) return;
  event.respondWith(caches.open(CONFIG.cacheName).then(async (cache) => (await cache.match(key)) || Response.error()));
});
self.addEventListener("message", (event) => {
  if (event.data?.type !== "PWA_STATUS" || !event.ports?.[0]) return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    let ready = false;
    try { ready = await complete(await caches.open(CONFIG.cacheName)); } catch { /* Report unavailable storage as not ready. */ }
    port.postMessage({ type: "PWA_STATUS", version: CONFIG.version, ready });
  })());
});
