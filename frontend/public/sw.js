// Hace que la app abra sin cobertura. Siempre intenta primero la red; si falla, usa la última copia.
const COPIA = "mus-1";
const BASE = ["/", "/app.js", "/app.css", "/bitter.woff", "/icono-192.png", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(COPIA).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== COPIA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(responder(e, request.mode === "navigate" ? "/" : request));
});

async function responder(e, clave) {
  const copia = await caches.open(COPIA);
  const red = fetch(e.request).then((r) => {
    if (r.ok) e.waitUntil(copia.put(clave, r.clone()));
    return r;
  });
  e.waitUntil(red.catch(() => {}));
  const guardada = await copia.match(clave);
  if (!guardada) return red;
  // Con cobertura mala, la app (no los datos) se abre de la copia a los 3 segundos.
  const esperas = [red.catch(() => guardada)];
  if (!new URL(e.request.url).pathname.startsWith("/api/"))
    esperas.push(new Promise((ok) => setTimeout(() => ok(guardada), 3000)));
  return Promise.race(esperas);
}
