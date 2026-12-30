const V = "ze-4";
const ARQ = ["./","index.html","estilo.css","dados.js","precos.js","app.js","manifest.json","img/ze.webp","img/ze-forte.webp","img/bro.webp","img/bro-forte.webp","img/icon-192.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(ARQ)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x.startsWith("ze-")).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Busca a versão nova primeiro; sem internet, usa a guardada.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
