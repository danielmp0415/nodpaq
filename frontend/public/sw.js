// Service worker de la app (solo producción): deja abrir la app sin señal. El API no se toca:
// la última ruta del conductor la guarda la propia app (lib/rutasConCopia.ts).
// shortcut: los assets de builds viejos se quedan en la cache (pocos KB cada uno); si crece, borrar los que index.html ya no nombra.
const CACHE = "app";

// Guarda index.html y los assets que nombra: en la primera visita el bundle se cargó antes de que el SW controlara
// la página, así que si no se guarda aquí la app abriría en blanco sin señal.
async function instalar() {
  const cache = await caches.open(CACHE);
  const respuesta = await fetch("/");
  const html = await respuesta.clone().text();
  await cache.put("/", respuesta);
  const assets = [...new Set(html.match(/\/assets\/[^"'\s)]+/g) ?? [])];
  await cache.addAll(assets);
}

self.addEventListener("install", (e) => {
  e.waitUntil(instalar().then(() => self.skipWaiting()));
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
  // ignoreVary: los scripts de módulo se piden con Origin y lo guardado en install sin él (el servidor manda Vary: Origin).
  const guardado = await cache.match(request, { ignoreVary: true });
  if (guardado) return guardado;
  const respuesta = await fetch(request);
  if (respuesta.ok) await cache.put(request, respuesta.clone());
  return respuesta;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  // /api abierto en la pestaña es un JSON: no se guarda como si fuera la app (sin señal abriría ese JSON).
  if (e.request.mode === "navigate" && !url.pathname.startsWith("/api/")) e.respondWith(navegar(e.request));
  else if (url.pathname.startsWith("/assets/")) e.respondWith(asset(e.request));
});
