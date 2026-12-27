// Lets the list open with no signal. Keeps only the empty page and its code. The list itself lives in the page's own storage.
const SHELL = "shell-1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== SHELL) await caches.delete(k); await self.clients.claim(); })()));
const keep = async (key, res) => { if (res.ok && !res.redirected) await (await caches.open(SHELL)).put(key, res.clone()); return res; };
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.startsWith("/_next/static/")) e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request).then((r) => keep(e.request, r))));
  else if (e.request.mode === "navigate" && u.pathname === "/" && !u.search) e.respondWith(fetch(e.request).then((r) => keep("/", r)).catch(async () => (await caches.match("/")) ?? Response.error()));
});
