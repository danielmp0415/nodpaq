// Service worker de la app (solo producción): deja abrir la app sin señal. El API está en otro origen y no se toca:
// la última ruta del conductor la guarda la propia app (lib/rutasConCopia.ts).
// shortcut: los assets de builds viejos se quedan en la cache (pocos KB cada uno); si crece, borrar los que index.html ya no nombra.
const CACHE = "app";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add("/")).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(self.clients.claim());
});

// Navegación: red primero (así siempre llega la versión nueva) y, sin red, el index.html guardado.
async function navegar(request) {
  const cache = await caches.open(CACHE);
  try {
    const respuesta = await fetch(request);
    if (respuesta.ok) await cache.put("/", respuesta.clone());
    return respuesta;
  } catch {
    return (await cache.match("/")) ?? Response.error();
  }
}

// assets/ lleva hash en el nombre: lo que ya está guardado nunca cambia.
async function asset(request) {
  const cache = await caches.open(CACHE);
  const guardado = await cache.match(request);
  if (guardado) return guardado;
  const respuesta = await fetch(request);
  if (respuesta.ok) await cache.put(request, respuesta.clone());
  return respuesta;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") e.respondWith(navegar(e.request));
  else if (url.pathname.startsWith("/assets/")) e.respondWith(asset(e.request));
});
