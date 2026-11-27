# Mapa interactivo de la ruta — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar la imagen fija de `MapaRuta` por un mapa de Google interactivo (marcadores tocables, parada actual resaltada, pantalla completa) y dar al conductor un botón "Abrir ruta completa en Maps".

**Architecture:** Reglas puras (estilo de marcador, texto del detalle, URL de Maps) en `lib/mapaRuta.ts`; el dibujo sobre la API de Google en `lib/dibujarRuta.ts` (probado con un `google` falso); `MapaRuta.tsx` solo carga Google, crea el mapa una vez y redibuja cuando cambian las paradas. Solo frontend.

**Tech Stack:** React 19, TypeScript, `@googlemaps/js-api-loader` 2.x (`importLibrary`), `@types/google.maps`, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-27-mapa-interactivo-design.md`

## Global Constraints

- Solo `frontend/`. El backend no cambia; las paradas ajenas llegan ya enmascaradas (sin `direccion`) y así se muestran.
- Colores: propia `#ffab1a`, ajena `#09535d`, recorrido `#0d7482`, grosor 4 (los mismos de hoy).
- `mapId: "DEMO_MAP_ID"` con comentario `// shortcut: el map ID de demo no admite estilos propios; crear uno real si hace falta estilo`.
- `gestureHandling: "cooperative"`, `fullscreenControl: false` (la pantalla completa es propia), `streetViewControl: false`, `mapTypeControl: false`.
- Avisos de texto: sin clave → `Mapa no disponible: falta VITE_GOOGLE_MAPS_API_KEY`; fallo de carga → `Mapa no disponible: no se pudo cargar el mapa`.
- Nada de HTML armado con strings para el detalle: el contenido del `InfoWindow` se construye con nodos DOM y `textContent`.
- Reglas del repo (CLAUDE.md): funciones ≤ 30 líneas, complejidad ≤ 10, ≤ 3 parámetros, sin `any`, cobertura ≥ 80 %, cero warnings de ESLint. Una rama `feat/mapa-interactivo`, commit por tarea.

## Review Focus

1. **Dirección con caracteres HTML** (`<b>Nave 3</b>`): se ve literal en el detalle, nunca se interpreta → test en Tarea 2.
2. **Las paradas cambian** (el conductor confirma una recogida y la ruta se recarga): se reemplazan marcadores y línea, sin duplicarlos ni crear otro mapa → test en Tarea 3.
3. **Una sola parada**: no se hace `fitBounds` (acercaría al máximo); se centra con zoom 14 → test en Tarea 2.
4. **El componente se desmonta mientras Google carga**: no se crea el mapa ni se cambia estado después → test en Tarea 3.
5. **Todas las paradas hechas**: no hay botón "Abrir ruta completa en Maps" → test en Tareas 1 y 4.

---

### Task 1: Reglas puras del mapa

**Files:**
- Create: `frontend/src/lib/mapaRuta.ts`
- Test: `frontend/src/lib/mapaRuta.test.ts`

**Interfaces:**
- Consumes: `ParadaPlan` (`api/tipos`), `paradaActual` (`lib/paradaActual`), `hora` (`lib/formato`).
- Produces:
  - `type EstiloParada = { color: string; texto: string; actual: boolean; hecha: boolean }`
  - `estiloParada(p: ParadaPlan, i: number, actual: number | null): EstiloParada` — `texto = String(i + 1)`; color propia/ajena.
  - `detalleParada(p: ParadaPlan, i: number): string[]` — líneas del detalle.
  - `urlRutaEnMaps(paradas: { lat: number; lng: number; completadaEn: string | null }[]): string | null`
  - `COLOR_RECORRIDO = "#0d7482"`

- [ ] **Step 1: Write the failing tests** (usar `paradasFalsas` de `src/test/pedido.ts`)

```ts
it("estiloParada: número desde 1, color propia/ajena y marca la actual", () => {
  expect(estiloParada(paradasFalsas[0], 0, 0)).toEqual({ color: "#ffab1a", texto: "1", actual: true, hecha: false });
  expect(estiloParada(paradasFalsas[1], 1, 0)).toEqual({ color: "#09535d", texto: "2", actual: false, hecha: false });
});
it("estiloParada: con más de 9 paradas sigue con números", () => {
  expect(estiloParada(paradasFalsas[0], 11, null).texto).toBe("12");
});
it("estiloParada: parada completada queda hecha", () => {
  expect(estiloParada({ ...paradasFalsas[0], completadaEn: "2026-11-27T14:00:00Z" }, 0, 1).hecha).toBe(true);
});
it("detalleParada propia: número y tipo, dirección y hora", () => {
  expect(detalleParada({ ...paradasFalsas[0], horaEstimada: "2026-11-27T14:30:00Z" }, 0))
    .toEqual(["Parada 1 · Recogida", "Parque Industrial de Haina", `Hora estimada: ${hora("2026-11-27T14:30:00Z")}`]);
});
it("detalleParada ajena: nunca muestra dirección", () => {
  expect(detalleParada({ ...paradasFalsas[1], direccion: "no debe salir" }, 1))
    .toEqual(["Parada 2 · Recogida", "Parada de otra empresa", "Hora estimada: —"]);
});
it("detalleParada completada agrega 'Hecha'", () => {
  expect(detalleParada({ ...paradasFalsas[3], completadaEn: "2026-11-27T15:00:00Z" }, 3).at(-1)).toBe("Hecha");
});
it("urlRutaEnMaps: destino = última pendiente, intermedias como waypoints", () => {
  const u = new URL(urlRutaEnMaps(paradasFalsas)!);
  expect(u.origin + u.pathname).toBe("https://www.google.com/maps/dir/");
  expect(u.searchParams.get("api")).toBe("1");
  expect(u.searchParams.get("travelmode")).toBe("driving");
  expect(u.searchParams.get("destination")).toBe("18.43,-69.67");
  expect(u.searchParams.get("waypoints")).toBe("18.4,-70.1|18.47,-69.9|18.5,-69.8");
  expect(u.searchParams.has("origin")).toBe(false);
});
it("urlRutaEnMaps: salta las completadas", () => {
  const ps = paradasFalsas.map((p, i) => ({ ...p, completadaEn: i < 2 ? "x" : null }));
  expect(new URL(urlRutaEnMaps(ps)!).searchParams.get("waypoints")).toBe("18.5,-69.8");
});
it("urlRutaEnMaps: una sola pendiente no lleva waypoints", () => {
  const u = new URL(urlRutaEnMaps([paradasFalsas[0]])!);
  expect(u.searchParams.has("waypoints")).toBe(false);
});
it("urlRutaEnMaps: más de 10 pendientes cubre solo las próximas 10", () => {
  const ps = Array.from({ length: 12 }, (_, i) => ({ lat: i, lng: 0, completadaEn: null }));
  const u = new URL(urlRutaEnMaps(ps)!);
  expect(u.searchParams.get("destination")).toBe("9,0");
  expect(u.searchParams.get("waypoints")!.split("|")).toHaveLength(9);
});
it("urlRutaEnMaps: todas hechas devuelve null", () => {
  expect(urlRutaEnMaps(paradasFalsas.map((p) => ({ ...p, completadaEn: "x" })))).toBeNull();
});
```

- [ ] **Step 2: Run** `cd frontend && npx vitest run src/lib/mapaRuta.test.ts` — Expected: FAIL (módulo no existe).
- [ ] **Step 3: Implement** las cuatro exportaciones. `urlRutaEnMaps` arma con `URLSearchParams`; límite con comentario `// shortcut: la URL de Maps admite 9 waypoints; si hay más de 10 pendientes se cubren las próximas 10`.
- [ ] **Step 4: Run** el mismo comando — Expected: PASS. Luego `npm run lint` — 0 problemas.
- [ ] **Step 5: Commit** `feat(frontend): reglas del mapa interactivo y enlace de ruta en maps`

---

### Task 2: Dibujar la ruta sobre Google Maps

**Files:**
- Modify: `frontend/src/lib/google.ts` (cargar también `maps` y `marker`)
- Modify: `frontend/src/lib/google.test.ts`
- Create: `frontend/src/lib/dibujarRuta.ts`
- Create: `frontend/src/test/googleFalso.ts`
- Test: `frontend/src/lib/dibujarRuta.test.ts`

**Interfaces:**
- Consumes: `estiloParada`, `detalleParada`, `COLOR_RECORRIDO` (Tarea 1).
- Produces:
  - `cargarGoogle()` igual firma; ahora `Promise.all([importLibrary("places"), importLibrary("maps"), importLibrary("marker")])` antes de resolver `google`.
  - `dibujarRuta(g: typeof google, mapa: google.maps.Map, paradas: ParadaPlan[]): () => void` — crea marcadores (`AdvancedMarkerElement` con `PinElement`), `Polyline` recta, un `InfoWindow` compartido que se abre al hacer click en un marcador, y encuadra. Devuelve la función que quita marcadores, línea e info window (`marker.map = null`, `polyline.setMap(null)`, `info.close()`).
  - `encuadrar(mapa: google.maps.Map, paradas: ParadaPlan[]): void` — exportada para reusar al cambiar a pantalla completa; ≥ 2 paradas → `fitBounds` con `LatLngBounds`; 1 parada → `setCenter` + `setZoom(14)`; 0 → nada.
  - `googleFalso(): { g: typeof google; creados: { marcadores: unknown[]; lineas: unknown[]; info: unknown[] } }` — clases falsas `Map`, `Polyline`, `InfoWindow`, `LatLngBounds`, `marker.AdvancedMarkerElement`, `marker.PinElement` que registran lo que se crea y si se quitaron; `addListener` guarda el handler para poder dispararlo en tests.

Estilo de pin: `background = color`, `borderColor = color`, `glyphColor = "#ffffff"`, `glyph = texto`; actual → `scale: 1.4` y `zIndex` mayor; hecha → `pin.element.style.opacity = "0.45"`.

- [ ] **Step 1: Write the failing tests**

```ts
// google.test.ts — reemplaza "carga places una sola vez"
expect(importLibrary).toHaveBeenCalledTimes(3);
expect(vi.mocked(importLibrary).mock.calls.map((c) => c[0])).toEqual(["places", "maps", "marker"]);
// y al llamar cargarGoogle() de nuevo no hay más llamadas

// dibujarRuta.test.ts
it("crea un marcador por parada y una línea en orden", () => {
  const { g, creados } = googleFalso();
  dibujarRuta(g, new g.maps.Map(document.createElement("div")), paradasFalsas);
  expect(creados.marcadores).toHaveLength(4);
  expect(creados.lineas[0]).toMatchObject({ path: paradasFalsas.map(({ lat, lng }) => ({ lat, lng })), strokeColor: "#0d7482", strokeWeight: 4 });
});
it("click en marcador abre el detalle como texto, sin interpretar HTML", () => {
  const { g, creados } = googleFalso();
  const ps = [{ ...paradasFalsas[0], direccion: "<b>Nave 3</b>" }, paradasFalsas[1]];
  dibujarRuta(g, new g.maps.Map(document.createElement("div")), ps);
  disparar(creados.marcadores[0], "gmp-click");
  const contenido = abierto(creados.info[0]) as HTMLElement;
  expect(contenido.textContent).toContain("<b>Nave 3</b>");
  expect(contenido.querySelector("b")).toBeNull();
});
it("la parada actual sale más grande", () => { /* pin de índice 0 con scale 1.4, el resto sin scale */ });
it("una sola parada centra con zoom 14 en vez de fitBounds", () => {
  // mapa falso registra setZoom(14) y setCenter({lat:18.4,lng:-70.1}); fitBounds no llamado
});
it("varias paradas usan fitBounds", () => { /* fitBounds llamado una vez */ });
it("la limpieza quita marcadores, línea e info window", () => {
  // tras limpiar(): cada marcador.map === null, línea setMap(null), info.close() llamado
});
```

(`disparar` y `abierto` son ayudantes de `googleFalso.ts`: disparan el listener registrado y devuelven el `content` pasado a `info.setContent`/`open`.)

- [ ] **Step 2: Run** `npx vitest run src/lib/dibujarRuta.test.ts src/lib/google.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `google.ts` y `dibujarRuta.ts` (partir en funciones pequeñas para cumplir ≤ 30 líneas: `crearMarcador`, `contenidoDetalle`, `encuadrar`).
- [ ] **Step 4: Run** el mismo comando + `npm run lint` — Expected: PASS, 0 problemas. Correr también `npx vitest run src/componentes/CampoDireccion.test.tsx` (usa `cargarGoogle`): PASS.
- [ ] **Step 5: Commit** `feat(frontend): dibujar paradas y recorrido con la api de mapas`

---

### Task 3: `MapaRuta` interactivo con pantalla completa

**Files:**
- Modify (reescribir): `frontend/src/componentes/MapaRuta.tsx`
- Modify: `frontend/src/componentes/MapaRuta.module.css`
- Modify (reescribir): `frontend/src/componentes/MapaRuta.test.tsx`

**Interfaces:**
- Consumes: `cargarGoogle` (Tarea 2), `dibujarRuta`, `encuadrar` (Tarea 2), `googleFalso` (Tarea 2).
- Produces: `MapaRuta({ paradas }: { paradas: ParadaPlan[] })` — misma firma; los 3 usos actuales no cambian. Se elimina `urlMapaEstatico` (no tiene otros usos).

Comportamiento:
- Sin clave → aviso de "falta VITE_GOOGLE_MAPS_API_KEY" (sin llamar a `cargarGoogle`).
- Carga: un efecto llama a `cargarGoogle()` una vez; con bandera `vivo` para ignorar el resultado si se desmontó. Rechazo o `null` → aviso "no se pudo cargar el mapa".
- Con Google: crea `new g.maps.Map(div, { mapId, gestureHandling, ...controles de Global Constraints })` una sola vez (guardado en `useRef`/estado).
- Otro efecto con dependencia `[mapa, paradas]` llama `dibujarRuta` y devuelve su limpieza.
- Pantalla completa: botón `Boton` (house component) con `aria-pressed`, texto "Pantalla completa" / "Salir de pantalla completa". Activo → clase `.completo` en el contenedor (`position: fixed; inset: 0; z-index: 1000; width: auto; height: auto; border-radius: 0`). Esc sale (listener de `keydown` solo mientras está activo). Al cambiar, `encuadrar(mapa, paradas)`.
- Contenedor con `role="region"` y `aria-label="Mapa de la ruta"`. El botón queda sobre el mapa (esquina superior derecha) también en modo completo.

- [ ] **Step 1: Write the failing tests** (`vi.mock("../lib/google", () => ({ cargarGoogle: vi.fn() }))`)

```ts
it("sin clave avisa y no carga Google", ...);            // texto exacto de Global Constraints; cargarGoogle no llamado
it("si Google no carga muestra el aviso", async () => {  // cargarGoogle → Promise.reject(new Error("red"))
  expect(await screen.findByText("Mapa no disponible: no se pudo cargar el mapa")).toBeTruthy();
});
it("con Google crea el mapa cooperativo con el map ID de demo", async () => {
  // creados.mapas[0].opciones toMatchObject({ mapId: "DEMO_MAP_ID", gestureHandling: "cooperative", fullscreenControl: false })
});
it("al cambiar las paradas redibuja sin crear otro mapa ni duplicar marcadores", async () => {
  // rerender con 3 paradas → creados.mapas length 1; marcadores vivos (map !== null) === 3
});
it("si se desmonta antes de que cargue Google no crea el mapa", async () => {
  // cargarGoogle devuelve promesa que se resuelve después de unmount() → creados.mapas length 0
});
it("pantalla completa se activa con el botón y se sale con Esc", async () => {
  const b = await screen.findByRole("button", { name: "Pantalla completa" });
  fireEvent.click(b);
  expect(screen.getByRole("region", { name: "Mapa de la ruta" }).className).toMatch(/completo/);
  expect(screen.getByRole("button", { name: "Salir de pantalla completa" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.getByRole("region", { name: "Mapa de la ruta" }).className).not.toMatch(/completo/);
});
```

- [ ] **Step 2: Run** `npx vitest run src/componentes/MapaRuta.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** el componente (separar en `useMapa(div, paradas)` y el JSX para cumplir ≤ 30 líneas) y el CSS (mantener `656px` / `max-width: 100%` / `440px` del contenedor normal).
- [ ] **Step 4: Run** `npm test` (toda la suite, incluye `PlanDeRuta`, `DetalleRuta`, `RutaDeHoy` que renderizan `MapaRuta`) + `npm run lint` — Expected: todo PASS, cobertura ≥ 80 %, 0 problemas. Si algún test de página buscaba `img "Mapa de la ruta"`, cambiarlo a `region`.
- [ ] **Step 5: Commit** `feat(frontend): mapa de ruta interactivo con pantalla completa`

---

### Task 4: Botón "Abrir ruta completa en Maps" del conductor

**Files:**
- Modify: `frontend/src/paginas/conductor/RutaDeHoy.tsx` (función `Vista`)
- Test: `frontend/src/paginas/conductor/RutaDeHoy.test.tsx`

**Interfaces:**
- Consumes: `urlRutaEnMaps` (Tarea 1).
- Produces: nada nuevo.

Ubicación (mi decisión): enlace con clase `estilos.secundaria` justo encima del `MapaRuta`, dentro de `paradasYMapa` (envolver mapa + enlace en un `div`). `target="_blank" rel="noopener noreferrer"`. Solo si `urlRutaEnMaps(r.paradas)` no es `null`.

- [ ] **Step 1: Write the failing tests**

```ts
it("ofrece abrir la ruta completa en Maps con las paradas pendientes", async () => {
  const a = await screen.findByRole("link", { name: "Abrir ruta completa en Maps" });
  expect(a.getAttribute("href")).toBe(urlRutaEnMaps(rutaFalsa.paradas));
  expect(a.getAttribute("target")).toBe("_blank");
});
it("sin paradas pendientes no muestra el botón de Maps", async () => {
  // ruta con todas completadaEn → queryByRole("link", { name: "Abrir ruta completa en Maps" }) === null
});
```

- [ ] **Step 2: Run** `npx vitest run src/paginas/conductor/RutaDeHoy.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** el enlace en `Vista`.
- [ ] **Step 4: Run** `npm test` + `npm run lint` — Expected: PASS, 0 problemas.
- [ ] **Step 5: Commit** `feat(frontend): abrir la ruta completa del conductor en google maps`

---

### Task 5: Verificación y entrega

- [ ] **Step 1:** Habilitar "Maps JavaScript API" para la clave en Google Cloud (si no lo está). Con `npm run dev`, revisar a mano en las 3 pantallas: marcadores, detalle de parada ajena sin dirección, parada actual más grande, pantalla completa + Esc, y en vista móvil (DevTools) que un dedo hace scroll de la página.
- [ ] **Step 2:** `git fetch && git rebase origin/main`, luego `./scripts/verificar.sh` desde `desarrollo/` — Expected: termina sin errores.
- [ ] **Step 3:** `gh pr create --fill --base main && gh pr merge --auto --rebase`, luego `gh pr checks --watch` — Expected: `verificar` en verde y PR fusionado.
