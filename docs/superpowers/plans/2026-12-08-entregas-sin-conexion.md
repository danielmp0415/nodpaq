# Recogidas y entregas sin conexión — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** El conductor confirma recogidas y entregas sin señal; se guardan en el teléfono con su hora real y se envían solas al reconectar.

**Architecture:** El backend acepta `hechaEn` opcional y validado en `/recogida` y `/entrega`. En el frontend, una cola en IndexedDB (detrás de una interfaz de almacenamiento) guarda las confirmaciones que fallan por red y un sincronizador las envía; las pantallas del conductor usan una copia local de sus rutas; un service worker propio cachea la app.

**Tech Stack:** Express 5 + zod + Prisma (backend); React 19 + Vite + vitest (frontend); Playwright (e2e). Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-08-entregas-sin-conexion-design.md`

## Global Constraints

- Sin dependencias nuevas (ni `fake-indexeddb` ni `vite-plugin-pwa`).
- `hechaEn`: ISO 8601; máximo **2 min en el futuro**, máximo **12 h** en el pasado; en la entrega, no antes de la `horaReal` de la recogida. Fuera de margen → 400.
- Solo las confirmaciones encoladas mandan `hechaEn`; el flujo en línea no.
- Error de red en el frontend = `ErrorApi` con `status === 0` (lo lanza `api()` en `src/api/cliente.ts`, también por timeout).
- Respuestas al sincronizar: 2xx y 409 → quitar; 422 y 400 → quitar + aviso persistente; 429, 5xx y 0 → dejar; 401 → detener sin borrar.
- La cola solo la ve y envía el `usuarioId` con sesión; cerrar sesión no la borra.
- ESLint del repo: funciones ≤ 30 líneas, complejidad ≤ 10, ≤ 3 parámetros, sin `any`; cero warnings. Cobertura ≥ 80 %.
- Textos de UI en español, tono de la app. Commits: `tipo(alcance): descripción en minúscula`.

## Review Focus

1. Recogida y entrega del mismo pedido, ambas en cola: la entrega debe enviarse después de la recogida (si no, 409 "no está en tránsito" la borraría como "ya registrada"). → test en Task 2.
2. Envío que vence por timeout pero sí se guardó: queda en cola y el reenvío recibe 409 → se quita sin aviso de error. → cubierto por la regla 409 (Task 2).
3. Dos sincronizaciones a la vez (evento `online` + intervalo): no debe enviarse el mismo elemento dos veces. → test en Task 2.
4. Conductor B entra en el teléfono con cola del conductor A: B no ve el contador ni envía nada de A. → test en Task 2 y Task 4.
5. Sesión vencida durante la sincronización (401): la cola queda intacta y se reanuda tras volver a entrar. → test en Task 2.

---

### Task 1: Backend — `hechaEn` en recogida y entrega

**Files:**
- Modify: `backend/src/core/pedidos/operacion.service.ts` (esquema, `confirmarRecogida`, `confirmarEntrega`)
- Modify: `backend/src/core/pedidos/pedidos.routes.ts:72-82` (rutas `/recogida` y `/entrega`)
- Test: `backend/tests/operacion.test.ts`

**Interfaces:**
- Produces: body opcional `{ hechaEn?: string }` en `POST /pedidos/:id/recogida`; campo opcional `hechaEn?: string` en `POST /pedidos/:id/entrega`. Respuesta 400 `{ error: "La hora de la confirmación no es válida" }` si está fuera de margen.

- [ ] **Step 1: Write the failing tests** en `operacion.test.ts` (usa los helpers existentes `cerrado`, `recoger`, `entregar`; `recoger` pasa a aceptar un cuerpo opcional):

```ts
it("hechaEn: la recogida y la entrega guardan la hora del teléfono, también en el correo", async () => {
  const { id } = await cerrado();
  const recogidaEn = new Date(Date.now() - 3 * 3600_000);
  const entregaEn = new Date(Date.now() - 2 * 3600_000);
  expect((await recoger(id, conductor, { hechaEn: recogidaEn.toISOString() })).status).toBe(204);
  expect((await entregar(id, { hechaEn: entregaEn.toISOString() })).status).toBe(204);
  const paradas = await prisma.paradaRuta.findMany({ where: { pedidoId: id }, orderBy: { tipo: "desc" } });
  expect(paradas.map((p) => p.horaReal?.getTime())).toEqual([recogidaEn.getTime(), entregaEn.getTime()]);
  expect((await prisma.entrega.findUniqueOrThrow({ where: { pedidoId: id } })).confirmadaEn.getTime()).toBe(entregaEn.getTime());
  // el correo de entrega dice la hora local de entregaEn (usar el helper de correos que ya usa este archivo)
});

it("hechaEn fuera de margen → 400 y no cambia nada", async () => {
  const { id } = await cerrado();
  const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
  for (const hechaEn of [iso(3 * 60_000), iso(-13 * 3600_000), "ayer"]) {
    expect((await recoger(id, conductor, { hechaEn })).status).toBe(400);
  }
  await recoger(id, conductor, { hechaEn: iso(-60_000) });
  const r = await entregar(id, { hechaEn: iso(-5 * 60_000) }); // antes de la recogida
  expect(r.status).toBe(400);
  expect(r.body).toEqual({ error: "La hora de la confirmación no es válida" });
  expect((await prisma.pedido.findUniqueOrThrow({ where: { id } })).estado).toBe("EN_TRANSITO");
});
```

- [ ] **Step 2: Run** `cd backend && npx vitest run tests/operacion.test.ts` — Expected: FAIL (hechaEn ignorado → horas distintas; no hay 400).

- [ ] **Step 3: Implement**
  - `esquemaEntrega` gana `hechaEn: z.iso.datetime({ offset: true }).optional()` (zod 4; si el repo usa zod 3, `z.string().datetime({ offset: true })`); nuevo `esquemaRecogida = z.object({ hechaEn: <igual> }).optional()`.
  - `export function horaConfirmacion(hechaEn: string | undefined, ahora = new Date()): Date` en `operacion.service.ts`: sin `hechaEn` devuelve `ahora`; si está fuera de [ahora − 12 h, ahora + 2 min] lanza `AppError(400, "La hora de la confirmación no es válida")`.
  - Rutas: `confirmarRecogida(req.usuario, id, horaConfirmacion(esquemaRecogida.parse(req.body)?.hechaEn))` y lo mismo en entrega con `datos.hechaEn` (sin pasar `hechaEn` dentro de `DatosEntrega` al servicio de guardado).
  - En `confirmarEntrega`, antes de guardar: si la parada RECOGIDA del pedido tiene `horaReal` y `ahora < horaReal` → mismo 400.

- [ ] **Step 4: Run** `npx vitest run tests/operacion.test.ts && npm run lint` — Expected: PASS, 0 warnings.

- [ ] **Step 5: Commit** `feat(backend): recogida y entrega aceptan la hora real del teléfono (hechaEn)`

---

### Task 2: Frontend — cola de confirmaciones

**Files:**
- Modify: `frontend/src/sesion/sesion.tsx` (`Usuario` gana `id: number`, tomado de `perfil.id` en `aUsuario`)
- Modify: `frontend/src/api/operacion.ts` (`confirmarRecogida(pedidoId, hechaEn?)`, `Entrega` gana `hechaEn?: string`)
- Create: `frontend/src/lib/colaOffline.ts`
- Create: `frontend/src/lib/almacenCola.ts` (IndexedDB) 
- Test: `frontend/src/lib/colaOffline.test.ts`

**Interfaces:**
- Produces (`colaOffline.ts`):
  ```ts
  export type Pendiente = { id: string; usuarioId: number; tipo: "RECOGIDA" | "ENTREGA"; pedidoId: number; rutaId: number; etiqueta: string; hechaEn: string; cuerpo?: Entrega };
  export type Aviso = { id: string; usuarioId: number; texto: string };
  export interface Almacen { leer(): Promise<{ pendientes: Pendiente[]; avisos: Aviso[] }>; guardar(d: { pendientes: Pendiente[]; avisos: Aviso[] }): Promise<void> }
  export function crearCola(almacen: Almacen, enviar?: (p: Pendiente) => Promise<void>): {
    encolar(p: Omit<Pendiente, "id">): Promise<void>;
    sincronizar(usuarioId: number): Promise<"listo" | "sesion">;
    estado(usuarioId: number): Promise<{ pendientes: Pendiente[]; avisos: Aviso[] }>;
    cerrarAviso(id: string): Promise<void>;
    suscribir(f: () => void): () => void; // avisa cambios a la UI
  };
  export const cola: ReturnType<typeof crearCola>; // instancia con almacenCola (IndexedDB) y el envío real
  ```
  `enviar` por defecto llama `confirmarRecogida(pedidoId, hechaEn)` o `confirmarEntrega(pedidoId, { ...cuerpo, hechaEn })`.
- Produces (`almacenCola.ts`): `export const almacenIndexedDB: Almacen` — base `carga-compartida`, store `cola`, una sola clave con `{ pendientes, avisos }`.
- `etiqueta`: texto para el aviso, p. ej. `"PED-0148 · Distribuidora Ozama"`.

- [ ] **Step 1: Write the failing tests** con un `Almacen` en memoria y un `enviar` falso (`vi.fn`):

```ts
it("envía en orden de encolado, recogida antes que su entrega, y vacía la cola", ...);         // enviar llamado [RECOGIDA 7, ENTREGA 7]
it("409 se quita sin aviso; 422 y 400 se quitan con aviso que nombra la parada", ...);         // avisos[0].texto contiene "PED-0148 · Distribuidora Ozama" y "código incorrecto"
it("0 (red), 429 y 500 dejan el elemento y cortan la vuelta", ...);                              // sigue 1 pendiente; no intenta el siguiente
it("401 devuelve 'sesion' y no borra nada", ...);
it("solo ve y envía los del usuario con sesión", ...);                                          // usuario 2 → estado vacío, enviar no llamado
it("dos sincronizar a la vez no envían dos veces el mismo elemento", ...);                       // Promise.all([s(1), s(1)]) → enviar 1 vez
```
  Los errores se simulan con `new ErrorApi(status, "…")`.

- [ ] **Step 2: Run** `cd frontend && npx vitest run src/lib/colaOffline.test.ts` — Expected: FAIL (módulo no existe).

- [ ] **Step 3: Implement** `crearCola`: estado leído del almacén en cada operación; `sincronizar` protegido con una promesa en curso (si hay una, devuelve esa); `id` con `crypto.randomUUID()`. Textos de aviso: 422 → `"${etiqueta}: código incorrecto, vuelve a confirmar la entrega"`; 400 → `"${etiqueta}: pasó demasiado tiempo sin señal, vuelve a confirmar"`. `almacenIndexedDB` con `indexedDB.open` envuelto en promesas (no se prueba en jsdom; queda fuera de cobertura con un comentario `shortcut:` si hace falta excluirlo).

- [ ] **Step 4: Run** `npx vitest run src/lib/colaOffline.test.ts && npm run lint` — Expected: PASS.

- [ ] **Step 5: Commit** `feat(frontend): cola de confirmaciones del conductor sin conexión`

---

### Task 3: Frontend — rutas del conductor con copia local

**Files:**
- Create: `frontend/src/lib/rutasConCopia.ts`
- Modify: `frontend/src/paginas/conductor/RutaDeHoy.tsx`, `MisRutas.tsx`, `ConfirmarEntrega.tsx`, `ReportarIncidencia.tsx` (usar `rutasConCopia` en vez de `listarRutas`)
- Test: `frontend/src/lib/rutasConCopia.test.ts`, ajustes en tests de esas pantallas si hace falta

**Interfaces:**
- Produces:
  ```ts
  export type RutasConCopia = { rutas: RutaDTO[]; copiaDe: string | null }; // copiaDe = ISO de cuándo se guardó, solo si vino de la copia
  export async function rutasConCopia(): Promise<RutasConCopia>;
  export function marcarPendiente(pedidoId: number, tipo: "RECOGIDA" | "ENTREGA", hechaEn: string): void; // pone completadaEn en la copia
  ```
  Clave de `localStorage`: `rutas-conductor` con `{ guardadoEn, rutas }`. Solo usa la copia si `listarRutas()` falla con `ErrorApi` status 0.
- Las pantallas muestran, si `copiaDe`: `<p role="status">Sin conexión: datos de las {hora(copiaDe)}</p>` (usar `hora` de `lib/formato`).

- [ ] **Step 1: Write the failing tests**: con red guarda la copia y `copiaDe === null`; sin red (fetch rechaza) devuelve la copia y `copiaDe` = `guardadoEn`; sin red y sin copia relanza el error; `marcarPendiente` deja `completadaEn` en la parada de la copia.
- [ ] **Step 2: Run** `npx vitest run src/lib/rutasConCopia.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `rutasConCopia`/`marcarPendiente` y cambiar las cuatro pantallas a `useDatos(() => rutasConCopia(), [])` (usar `.rutas`), con el aviso de copia en `RutaDeHoy` y `ConfirmarEntrega`.
- [ ] **Step 4: Run** `npx vitest run && npm run lint` — Expected: PASS (los tests existentes de las pantallas siguen verdes).
- [ ] **Step 5: Commit** `feat(frontend): el conductor ve su última ruta guardada sin conexión`

---

### Task 4: Frontend — confirmar sin señal, indicador y avisos

**Files:**
- Modify: `frontend/src/paginas/conductor/RutaDeHoy.tsx` (`Recoger`), `ConfirmarEntrega.tsx` (`entregar`/`Formulario`)
- Create: `frontend/src/paginas/conductor/EstadoCola.tsx` (indicador + avisos + sincronizador)
- Modify: `frontend/src/componentes/Layout.tsx` (renderizar `<EstadoCola />` sobre el `<Outlet />` cuando `usuario.rol === "CONDUCTOR"`)
- Test: `frontend/src/paginas/conductor/EstadoCola.test.tsx`, `ConfirmarEntrega.test.tsx`, `RutaDeHoy.test.tsx` (o el archivo de tests existente de la recogida)

**Interfaces:**
- Consumes: `cola` (Task 2), `marcarPendiente` (Task 3), `useSesion().usuario.id`.
- Comportamiento al confirmar: si el envío lanza `ErrorApi` status 0 → `cola.encolar({ usuarioId, tipo, pedidoId, rutaId, etiqueta, hechaEn: new Date().toISOString(), cuerpo })`, `marcarPendiente(...)`, toast `"Guardada sin conexión: se enviará al volver la señal"` y se sigue como si hubiera salido bien (navegar a `/conductor` en la entrega; `alConfirmar()` en la recogida). Otros errores se muestran como hoy.
- `EstadoCola`: sincroniza al montar, en `window` `online` y cada 60 s mientras haya pendientes; si `sincronizar` devuelve `"sesion"` no reintenta hasta el próximo montaje. Muestra `<p role="status">{n} confirmación(es) pendiente(s) de enviar</p>` si n > 0 y cada aviso como `role="alert"` con botón "Entendido" (`cola.cerrarAviso`). Al vaciarse la cola llama a la recarga de rutas (evento `window` `"cola-enviada"` que `RutaDeHoy` escucha para `recargar()`).

- [ ] **Step 1: Write the failing tests**:
  - `ConfirmarEntrega`: fetch rechaza → toast "Guardada sin conexión…", navega a `/conductor`, `cola.estado(id)` tiene 1 pendiente con `hechaEn` y la foto en `cuerpo`; con 422 en línea se sigue mostrando "Código incorrecto…" y no encola.
  - Recogida: fetch rechaza → encola `RECOGIDA` y deshabilita el botón.
  - `EstadoCola`: con 2 pendientes muestra "2 confirmaciones pendientes de enviar"; tras `online` y respuestas 204 desaparece; un 422 deja el aviso con la etiqueta hasta pulsar "Entendido"; con otro `usuario.id` no muestra nada.
  - Usar `vi.mock("../../lib/colaOffline")` con una `crearCola` sobre almacén en memoria, o inyectar la instancia: elegir lo más simple y coherente con los tests existentes.
- [ ] **Step 2: Run** los tres archivos — Expected: FAIL.
- [ ] **Step 3: Implement** según la sección de comportamiento.
- [ ] **Step 4: Run** `npx vitest run && npm run lint && npm test` — Expected: PASS y cobertura ≥ 80 %.
- [ ] **Step 5: Commit** `feat(frontend): confirmar recogidas y entregas sin señal, con indicador y avisos`

---

### Task 5: Service worker (la app abre sin señal)

**Files:**
- Create: `frontend/public/sw.js`
- Modify: `frontend/src/main.tsx` (registro solo si `import.meta.env.PROD && "serviceWorker" in navigator`)
- Modify: `frontend/nginx.conf` (`location = /sw.js { add_header Cache-Control "no-cache"; ... }` — recordar que un `add_header` en un `location` reemplaza los de `server`: repetir allí las cabeceras de seguridad)
- Modify: `frontend/vite.config.ts` solo si hace falta inyectar la versión de build en `sw.js` (alternativa sin config: `CACHE = "app-" + self.registration.scope + fecha de build` vía query `?v=` al registrar con `import.meta.env` / `__BUILD__` de `define`)

**Interfaces:**
- `sw.js`: `install` → `cache.addAll(["/"])` + `skipWaiting()`; `activate` → borra caches con otro nombre + `clients.claim()`; `fetch`: solo `GET` de mismo origen; `request.mode === "navigate"` → red, y si falla `caches.match("/")`; `/assets/` → cache primero, si no red y guardar.

- [ ] **Step 1: Implement** `sw.js` y el registro (no hay test unitario razonable para el SW en jsdom; el registro queda tras `import.meta.env.PROD`, que vitest no activa).
- [ ] **Step 2: Verify a mano** con el build de producción: `docker compose -p carga-verificar-prod -f docker-compose.prod.yml --env-file .env.example up -d --build`, abrir `http://localhost:8180` (o el puerto que use), entrar como `juan.perez@transduarte.do` / `demo1234`, abrir `/conductor`, en DevTools → Network marcar "Offline" y recargar: la app abre y muestra "Sin conexión: datos de las HH:MM". Bajar con `down -v`.
- [ ] **Step 3: Run** `cd frontend && npm run lint && npm run build` — Expected: build OK, `dist/sw.js` presente.
- [ ] **Step 4: Commit** `feat(frontend): service worker para abrir la app del conductor sin señal`

---

### Task 6: E2E — entrega sin conexión de punta a punta

**Files:**
- Modify: `e2e/tests/03-operacion.spec.ts` (nuevo caso al final, siguiendo su estilo y helpers: `paginaMovil`, `entrar`, `conductorDeRuta`, `crearPedidoApi`, `cerrarRutasDe`)

- [ ] **Step 1: Write the test** `E2E-xx entrega sin conexión: se guarda en el teléfono y se envía al volver la señal`: crear y cerrar un pedido, recoger con señal, `context.setOffline(true)`, confirmar la entrega con el código correcto → ve "Guardada sin conexión" y "1 confirmación pendiente de enviar"; `context.setOffline(false)` → el contador desaparece; por API el pedido está `ENTREGADO` y `entrega.confirmadaEn` es la hora del toque (± 5 s), no la de la reconexión (esperar ≥ 10 s offline antes de reconectar para distinguirlas).
- [ ] **Step 2: Run** `cd e2e && npx playwright test tests/03-operacion.spec.ts` — Expected: PASS.
- [ ] **Step 3: Run** `./scripts/verificar.sh` — Expected: `OK: todo funciona`.
- [ ] **Step 4: Commit** `test(e2e): entrega sin conexión de punta a punta`
