# Frontend Carga Compartida B2B — Plan de Implementación (incluye integración con el backend)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Para cada pantalla, cargar también la skill `figma:figma-design-to-code` antes de llamar a `get_design_context`.

**Goal:** Construir la aplicación web de escritorio para los cinco roles (admin de plataforma, admin de transportista, conductor, admin de cliente y cliente de sucursal) a partir de las pantallas de Figma, conectada a la API definida en `docs/plan-backend.md`.

**Architecture:** SPA React 19 + Vite + React Router. Una capa `src/api/` es lo único que habla con el backend (cliente `fetch` con JWT + tipos copiados del contrato). Las páginas viven en `src/paginas/{publico,empresa,transportista,conductor,plataforma}/` y usan componentes compartidos de `src/componentes/`. Los cálculos de pantalla (resúmenes de panel, formatos, orden de carga) son funciones puras con pruebas; las páginas se prueban con Testing Library simulando `fetch`.

**Tech Stack:** React 19, TypeScript, Vite 6, `react-router` 7, CSS Modules + variables CSS, Vitest + Testing Library + jsdom, `@googlemaps/js-api-loader` (Places Autocomplete), Google Maps Static API (mapa).

**Spec:** `docs/superpowers/specs/2026-09-23-carga-compartida-b2b-design.md`, `docs/requerimientos-funcionales.md`, `docs/requerimientos-no-funcionales.md`, y la sección **Contrato de API** de `docs/plan-backend.md`.

**Diseño:** Figma `TQ9yKuC1p2ihW8lOYngzdK` (página `Pantallas` = `2:3`, guía de estilos `0:1`, componentes `2:2`). En Figma hay pantallas duplicadas que eran pruebas de color: usar **solo** los frames con los IDs de este plan.

**Directorio de código:** `desarrollo/frontend/`. Rama: `feat/frontend` (o la misma `feat/backend` si se trabaja en serie).

**Ejecución elegida:** subagent-driven, pendiente de arrancar; no ejecutar hasta que el usuario lo indique.

> **Esquema 3FN (2026-11-25):** la BD es la del diagrama del usuario. Lo que cambia para el frontend está en la nota "Ajuste 3FN" de cada tarea y en el Contrato de API de `plan-backend.md`, que manda sobre el texto de las tareas.

## Global Constraints

- Solo escritorio: ancho de diseño 1440 px, `min-width: 1280px` en `body`. Sin responsive (spec §2).
- Idioma español de República Dominicana. Montos: `RD$ 2,369.83`. Peso: `1,200 kg`. Volumen: `4.5 m³`. Horas en 24 h: `07:55`. Fechas cortas `Vie 20 nov`, con año `Vie 20 nov 2026`. Códigos `PED-0142`, `R-0034` (id con 4 dígitos). Todo formato sale de `src/lib/formato.ts`.
- Las fechas `YYYY-MM-DD` de la API se interpretan como fecha **local**, nunca con `new Date("YYYY-MM-DD")` (en UTC−4 se mostraría el día anterior).
- Colores y tipografías solo desde las variables de `src/estilos/tokens.css` (copiadas de Figma); fuentes Archivo (texto) y JetBrains Mono (datos), cargadas desde Google Fonts.
- Ningún componente llama a `fetch` directamente: todo pasa por `src/api/`.
- Nada de `any`; funciones ≤ 30 líneas; los componentes con más de 3 props reciben un objeto; toda llamada async le muestra el error al usuario (estándares de `Documents/CLAUDE.md`).
- El precio es **fijo** (RF-04.2). Donde Figma dice "ESTIMADO / puede bajar / FINAL", se usa la insignia `FIJO` con el texto: "Precio fijo: se calculó al asignar tu pedido a la ruta y no cambia aunque se sumen más pedidos."
- Estados que muestra la UI: pedido `ASIGNADO` → "ASIGNADO A RUTA", `PROGRAMADO` → "PROGRAMADO", `EN_TRANSITO` → "EN TRÁNSITO", `ENTREGADO` → "ENTREGADO"; ruta según `estadoOperativo`: `EN_CONSOLIDACION` → "EN CONSOLIDACIÓN", `PROGRAMADA` → "PROGRAMADA" (o "MAÑANA" si la fecha es mañana), `EN_CURSO` → "EN CURSO", `COMPLETADA` → "COMPLETADA"; ruta con incidencia abierta → "INCIDENCIA"; parada → "HECHA" / "AHORA" (la primera pendiente) / "PENDIENTE"; transportista `PENDIENTE` → "PENDIENTE"; incidencia → "ABIERTA" / "RESUELTA". No existe el pedido "PENDIENTE" sin ruta.
- Roles y prefijos de ruta: `ADMIN_CLIENTE` y `CLIENTE` → `/empresa`; `ADMIN_TRANSPORTISTA` → `/transportista`; `CONDUCTOR` → `/conductor`; `ADMIN_PLATAFORMA` → `/plataforma`. Lo que un rol no puede hacer **no se muestra** (ni enlace ni botón); el backend igual lo bloquea con 403/404.
- El conductor nunca ve montos (costos, precios ni ganancias): el backend no se los envía y la UI no reserva espacio para ellos.
- Cada tarea lista sus frames de Figma (revisados el 2026-11-24). Hay variantes por rol del mismo flujo (p. ej. 06 sucursal `14:175` y 06 admin `2174:9549`): son la **misma** página con otro menú; se implementa una sola. Los frames de la sección "Repetidas" y los que terminan en `· PED-0148`, `· PED-0139`, etc., se ignoran. Lo que no tiene frame (modal de reasignar, incidencias del transportista) se arma con los componentes base y el layout de la pantalla más parecida.
- Lo que un frame muestra y está en "Fuera de alcance" se **omite** de la pantalla (no se deja deshabilitado ni con datos falsos).
- Variables: `VITE_API_URL` y `VITE_GOOGLE_MAPS_API_KEY` (ya están en `docker-compose.yml`). La clave del navegador debe tener habilitadas **Maps JavaScript API**, **Places API (New)** y **Maps Static API**, y estar restringida por referrer a `localhost`.
- Pruebas: `docker compose exec frontend npm test`.

## Fuera de alcance (decisión del equipo)

De Figma **no** se implementan:
- las variantes Hero A/B y Barra A/B;
- de 10c–10i / 14c–14i: códigos de respaldo y app autenticadora, sesiones activas y "Actividad de la cuenta" (`76:32209`, `76:32261`), "Cerrar las demás sesiones", pedidos/rutas completados con CSV (10f, 14f), notificaciones (10g, 14g), equipo y permisos (10h), privacidad y eliminar cuenta (10i, 14i). **Sí** se implementa la verificación en dos pasos por correo: 03b (con "Recordar este dispositivo durante 30 días"), 10c/10d/14c/14d y el overlay "Administrar verificación" (`76:32195`, `76:32247`);
- A2/CA4 Usuarios, "Invitar usuario" (`76:32299`), "Invitar conductor" y el estado INVITACIÓN ENVIADA: los usuarios no admin se crean por SQL;
- CA5 Facturación, 16 Ganancias y liquidaciones, A7 Configuración, la comisión y la "Actividad reciente" de A1, y los menús que llevan a ellas;
- en A3: la lista de "Revisión" y los documentos PDF de los camiones; en 13b: la ventana horaria y "Recibe" (se muestra el contacto de la sucursal) — "Cómo llegar" es un enlace a Google Maps con la dirección; en A6: la ubicación; en CA3: encargado y estado de la sucursal; en 17: "Asignar ruta" (el conductor se asigna al camión, no a la ruta);
- las insignias ESTIMADO / FINAL (se usa FIJO) y el pedido PENDIENTE sin ruta;
- las pantallas de error E0–E5 sí se usan (Tarea 2);
- 04b "correo no encontrado": el backend siempre responde 204 para no revelar qué correos existen;
- el overlay "Vista rápida";
- la descarga del recibo en PDF (se usa la función de imprimir del navegador);
- el logo de la empresa y el Toast "Logo actualizado".

## Review Focus

1. **El token vence en plena demo (8 h)** — cualquier 401 lleva al login con el mensaje "Tu sesión expiró, vuelve a iniciar sesión", sin pantalla en blanco. (Prueba en Tarea 1.)
2. **Doble clic en "Crear pedido", o el backend responde 502/409** — el botón se desactiva mientras se envía (así no se crean pedidos duplicados), el formulario conserva lo escrito y se muestra el mensaje del backend. (Prueba en Tarea 5.)
3. **Recargar la pantalla 07a "Evaluando rutas"** — la evaluación ya no está en memoria: redirige a 07b "Pedido asignado" en lugar de fallar. (Prueba en Tarea 5.)
4. **Abrir el recibo antes de que la ruta cierre** — el backend responde 409: se muestra "El recibo se emite cuando la ruta cierra" dentro de la pestaña, no un error genérico. (Prueba en Tarea 7.)
5. **Fecha `YYYY-MM-DD` mostrada un día antes por la zona horaria** — `fechaLarga("2026-11-20")` es "Vie 20 nov 2026" con `TZ=America/Santo_Domingo`. (Prueba en Tarea 1.)
6. **Un rol entra por URL a la sección de otro** (p. ej. un conductor escribe `/transportista/flota`) — `RutaProtegida` lo manda a su panel; y el menú de cada rol muestra solo sus enlaces. (Prueba en Tarea 2.)
7. **Recargar en la pantalla del código de verificación** — el `desafio` vive solo en memoria: vuelve al login sin error. (Prueba en Tarea 3.)
8. **Foto de entrega grande o subida lenta en el celular del conductor** — se reduce en el navegador a ≤ 1600 px JPEG antes de enviarla, el botón queda desactivado mientras sube y un 422 (código incorrecto) conserva la foto y lo escrito. (Prueba en Tarea 11.)
9. **"Recordar este dispositivo" en un equipo compartido** — "Cerrar sesión" no borra la cookie del dispositivo (así funciona "recordar"), pero cambiar la contraseña o desactivar los dos pasos sí lo invalida en el backend; si el backend lo rechaza, el login pide el código como siempre. (Prueba en Tarea 3.)

## Dependencias con el backend

Las pruebas del frontend simulan `fetch`, así que cada tarea se puede hacer **antes** de que exista su endpoint. La conexión real se verifica en la Tarea 11.

| Tarea frontend | Necesita (plan-backend) |
|---|---|
| 1–2 | ninguna |
| 3 Público y dos pasos | Tareas 3, 4 |
| 4 Flota y conductores | Tarea 5 |
| 5 Nuevo pedido | Tareas 5, 9, 10 |
| 6 Pedidos y panel con ahorro | Tareas 10, 16 |
| 7 Detalle del pedido | Tareas 10, 11, 14 |
| 8 Transportista | Tareas 5, 11, 14 |
| 9 Perfil y sucursales | Tareas 4, 5 |
| 11 Conductor | Tareas 11, 14 |
| 12 Plataforma | Tareas 10, 11, 13, 14, 15, 16 |
| 13 Verificación | todas + Tarea 17 (semilla) |

---

### Task 1: Base: estilos, cliente de API, sesión, formatos y pruebas

**Files:**
- Modify: `package.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `vite.config.ts`
- Create: `src/estilos/tokens.css`, `src/estilos/base.css`, `src/api/cliente.ts`, `src/api/tipos.ts`, `src/sesion/sesion.tsx`, `src/lib/formato.ts`, `src/lib/useDatos.ts`, `src/test/setup.ts`, `src/test/fetch.ts`, `src/api/cliente.test.ts`, `src/lib/formato.test.ts`

**Interfaces:**
- Produces:
  - `tipos.ts`: `Rol` (`"ADMIN_PLATAFORMA" | "ADMIN_TRANSPORTISTA" | "CONDUCTOR" | "ADMIN_CLIENTE" | "CLIENTE"`), `PerfilDTO`, `PedidoDTO`, `Evaluacion`, `Ocupacion`, `ParadaPlan`, `PlanRuta`, `FacturaDTO`, `RutaDTO`, `CamionDTO`, `Conductor`, `Sucursal`, `IncidenciaDTO`, `PanelEmpresaDTO`, `PanelPlataformaDTO`, `TransportistaRevision`, `CamionOpcion` — copiados **literalmente** del Contrato de API y de las Tareas 5–16 de `plan-backend.md` (horas y fechas como `string`).
  - `panelDeRol(rol: Rol): string` en `sesion.tsx` (`/empresa`, `/transportista`, `/conductor`, `/plataforma`).
  - `cliente.ts`: `class ErrorApi extends Error { status: number; detalles?: unknown }`; `api<T>(ruta: string, opciones?: { metodo?: "GET" | "POST" | "PATCH"; cuerpo?: unknown; ignorar401?: boolean }): Promise<T>`; `urlConToken(ruta: string): Promise<string>` (descarga con el header y devuelve un `blob:` URL, para la foto de entrega). Usa la base `import.meta.env.VITE_API_URL` y envía las cookies (`credentials: "include"`); la app nunca ve el token. 204 → `undefined`. Error → `ErrorApi` con el campo `error` del JSON. En un 401 (sin `ignorar401`) despacha `window.dispatchEvent(new Event("sesion-expirada"))`.
  - `sesion.tsx`: `SesionProvider`, `useSesion(): { usuario: { rol: Rol; nombre: string; organizacion: string | null; sucursal: string | null; estadoTransportista: string | null } | null; iniciar(): Promise<void>; cerrar(): void; renombrar(nombre: string): void; aviso: string | null }`. El token va en una cookie `HttpOnly` que la app no puede leer; el rol, el nombre, la organización, la sucursal y el estado del transportista salen de `GET /perfil`. En `localStorage` quedan `rol` (avisa que hay una sesión que restaurar; no autoriza nada) y, solo para el conductor, `usuario` (id, nombre y organización, para abrir sin conexión y reconocer su cola). Al restaurar, un 401 es sesión expirada; un fallo de red o un 5xx no la cierra. Al recibir `sesion-expirada`: `cerrar()` y `aviso = "Tu sesión expiró, vuelve a iniciar sesión"`.
  - `cierre.ts`: `cerrar()` limpia lo local al instante y llama a `POST /auth/logout`. Sin conexión queda `localStorage["cierre-pendiente"]`, que se completa al abrir la app, al volver la señal o cada minuto, antes de restaurar ninguna sesión. Los cierres y los inicios de sesión van en fila (Web Locks, también entre pestañas) y un login correcto descarta el cierre pendiente: así no borra la sesión nueva.
  - `formato.ts`: `moneda(n: number): string`, `kg(n: number): string`, `m3(n: number): string`, `codigoPedido(id: number): string`, `codigoRuta(id: number): string`, `fechaCorta(iso: string): string`, `fechaLarga(iso: string): string`, `hora(iso: string): string`, `aFechaLocal(yyyyMmDd: string): Date`.
  - `useDatos<T>(cargar: () => Promise<T>, deps: unknown[]): { datos: T | null; error: string | null; cargando: boolean; recargar(): void }`.
  - `src/test/fetch.ts`: `simularApi(rutas: Record<string, { status?: number; cuerpo?: unknown }>)` — hace `vi.stubGlobal("fetch", …)` y responde según la clave `"METODO /ruta"`. Lo usan todas las pruebas de páginas. También `jwtFalso(rol: Rol): string` (JWT sin firmar con ese rol) y `perfilFalso(rol: Rol, extra?: Partial<PerfilDTO>): PerfilDTO`, más `conSesion(rol)` que deja token y perfil listos para renderizar una página ya logueado.

- [ ] **Step 1: Instalar dependencias y configurar las pruebas**

```bash
docker compose exec frontend npm i react-router @googlemaps/js-api-loader
docker compose exec frontend npm i -D vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom @types/google.maps
```
En `package.json`: `"test": "TZ=America/Santo_Domingo vitest run"`. En `vite.config.ts`: `test: { environment: "jsdom", setupFiles: ["src/test/setup.ts"] }`.

- [ ] **Step 2: Escribir las pruebas que fallan**

```ts
// src/lib/formato.test.ts
it("formatea como en Figma", () => {
  expect(moneda(2369.83)).toBe("RD$ 2,369.83");
  expect(kg(1200)).toBe("1,200 kg");
  expect(m3(4.5)).toBe("4.5 m³");
  expect(codigoPedido(142)).toBe("PED-0142");
  expect(codigoRuta(34)).toBe("R-0034");
  expect(fechaCorta("2026-11-20")).toBe("Vie 20 nov");
  expect(fechaLarga("2026-11-20")).toBe("Vie 20 nov 2026");   // sin correrse al 19 por UTC
  expect(hora("2026-11-18T11:55:00.000Z")).toBe("07:55");      // UTC−4
});

// src/api/cliente.test.ts
it("envía las cookies, sin Authorization, y devuelve el JSON", async () => { /* credentials: "include" */ });
it("error del backend → ErrorApi con status y mensaje", async () => { /* 409 {error:"…"} */ });
it("401 → emite sesion-expirada", async () => { /* … */ });
it("401 con ignorar401 → lanza ErrorApi sin cerrar la sesión", async () => { /* … */ });
it("204 → undefined", async () => { /* … */ });
```

- [ ] **Step 3: Ejecutar** `docker compose exec frontend npm test` → FAIL.
- [ ] **Step 4: Implementar.**
  - `tokens.css`: las variables de Figma (revisadas el 2026-11-24 con `get_variable_defs` sobre `2153:9136` y `2121:53669`). **La marca ahora es roja**: la barra lateral, los botones principales y los bordes de foco usan `--marca-600 #a60321` y `--marca-700 #82031a`. Además: `--enlace #006ecf`, `--fondo #f2f2f2`, `--blanco #ffffff`; el turquesa queda para datos e insignias: `--primary-100 #d5f6fb`, `--primary-600 #0d7482`, `--primary-700 #09535d`; `--secondary-100 #fff0d6`, `--secondary-500 #ffab1a`; neutrales `--neutral-50 #f9fafb`, `--neutral-100 #f0f1f4`, `--neutral-200 #e1e4ea`, `--neutral-300 #c4c9d4`, `--neutral-400 #8a93a8`, `--neutral-500 #636e88`, `--neutral-600 #4d566a`, `--neutral-700 #333947`, `--neutral-900 #15181e`. Tipografía como estilos de Figma: `Display/39` Archivo ExtraBold 39/1.1, `Título/31` Bold 31/1.15, `Título/20` SemiBold 20/1.3, `Texto/16`, `Texto/14`, `Texto/12` (Regular y SemiBold, 1.5), `Dato/25` JetBrains Mono Bold 25/1.2, `Dato/14` Medium, `Dato/12` Regular y Bold (1.4). Revisar la página `0:1` (Guía de estilos) por si hay más variables (p. ej. el verde de "HECHA"/"ACTIVA" y el rojo claro de "ABIERTA"/"INCIDENCIA").
  - `index.html`: cargar Archivo (400, 600, 700, 800) y JetBrains Mono (400, 500, 700) desde Google Fonts.
  - `App.tsx`: monta `SesionProvider` + `BrowserRouter` con las rutas vacías.
- [ ] **Step 5: Ejecutar** → PASS.
- [ ] **Step 6: Commit** — `git commit -m "feat(frontend): base, cliente de API, sesión y formatos"`

---

### Task 2: Layout, componentes base y rutas protegidas

**Files:**
- Create: `src/componentes/Layout.tsx` (+ `.module.css`), `src/paginas/Errores.tsx` (+ `.test.tsx`), `src/componentes/Boton.tsx`, `src/componentes/Campo.tsx`, `src/componentes/Insignia.tsx`, `src/componentes/Toast.tsx`, `src/componentes/Tarjeta.tsx`, `src/componentes/Pestanas.tsx`, `src/componentes/Modal.tsx`, `src/componentes/RutaProtegida.tsx`, `src/componentes/Layout.test.tsx`, `src/componentes/RutaProtegida.test.tsx`, `src/componentes/Insignia.test.ts`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `useSesion` (Task 1).
- Produces:
  - `Layout` — la barra lateral roja de Figma (`Sidebar` de `14:61`, `2153:9136`, `2118:51863`, `2121:53378`): logo, navegación por rol y, abajo, el nombre, la organización (y la sucursal si es CLIENTE) y "Cerrar sesión". El contenido va en `<Outlet/>`. Si el usuario es ADMIN_TRANSPORTISTA y su transportista está `PENDIENTE`, una franja arriba: "Tu cuenta está pendiente de aprobación. Puedes registrar tu flota; recibirás rutas cuando la aprobemos."
  - `MENUS: Record<Rol, { texto: string; a: string }[]>` (fuente única de la navegación):
    - CLIENTE: Panel `/empresa`, Nuevo pedido `/empresa/pedidos/nuevo`, Pedidos de la sucursal `/empresa/pedidos`, Perfil `/empresa/perfil`.
    - ADMIN_CLIENTE: Panel `/empresa`, Nuevo pedido `/empresa/pedidos/nuevo`, Pedidos `/empresa/pedidos`, Sucursales `/empresa/sucursales`, Perfil y empresa `/empresa/perfil`.
    - ADMIN_TRANSPORTISTA: Panel `/transportista`, Rutas `/transportista/rutas`, Flota `/transportista/flota`, Conductores `/transportista/conductores`, Perfil y empresa `/transportista/perfil`.
    - CONDUCTOR: Ruta de hoy `/conductor`, Mis rutas `/conductor/rutas`, Perfil `/conductor/perfil`.
    - ADMIN_PLATAFORMA: Panel `/plataforma`, Aprobaciones `/plataforma/aprobaciones`, Pedidos `/plataforma/pedidos`, Rutas `/plataforma/rutas`, Incidencias `/plataforma/incidencias`, Perfil `/plataforma/perfil` (Figma no tiene Perfil para este rol, pero hace falta para la contraseña y los dos pasos).
    - Los menús siguen el orden de Figma sin los ítems fuera de alcance (Usuarios, Facturación, Ganancias, Configuración).
  - `Errores.tsx`: `NoEncontrada` (E1 `2124:52480`, ruta `*`), `SinAcceso` (E3 `2124:52574`), `ErrorGeneral` (E0 `2130:52558` / E2 `2124:52526`, como `errorElement` del router) y `ErrorAlCargar({ mensaje, reintentar })` (E5 `2124:52664`, lo usan todas las páginas con `useDatos`). El aviso de sesión vencida se muestra con el diseño de E4 `2124:52620` encima del login.
  - `RutaProtegida({ roles }: { roles: Rol[] })` — sin sesión → `/login`; con un rol que no está en `roles` → `panelDeRol(rol)`. Para rutas solo de ADMIN_CLIENTE dentro de `/empresa` (p. ej. Sucursales) se anida otra `RutaProtegida`.
  - `Insignia({ tono, texto })` con `tono: "primario" | "secundario" | "neutro" | "exito" | "peligro"` (teal, amarillo, gris, verde y rojo claro, como en Figma). `estadoPedido(e)`, `estadoRuta(r: { estadoOperativo; fechaRecogida; incidenciaAbierta? })` y `estadoParada(p, esLaSiguiente)` devuelven `{ tono, texto }` según las Global Constraints.
  - `useToast(): (mensaje: string) => void` + `ToastProvider` (abajo a la derecha, 3 s; frame `76:32042`).
  - `Boton({ variante, cargando, ...props })` — con `cargando` se desactiva y muestra "Enviando…".
  - `Campo({ etiqueta, error, ...inputProps })`, `Tarjeta`, `Pestanas({ items: { texto, a }[] })`.
  - `Modal({ titulo, abierto, alCerrar, children })` — se cierra con Esc y con clic en el fondo, y atrapa el foco.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("RutaProtegida sin sesión redirige a /login", () => { /* MemoryRouter en /empresa → se ve la pantalla de login */ });
it("RutaProtegida: CONDUCTOR en /transportista/flota va a /conductor; CLIENTE en /empresa/sucursales va a /empresa", () => { /* … */ });
it.each(Object.keys(MENUS))("Layout de %s muestra exactamente los enlaces de su menú", async rol => { /* … */ });
it("Cerrar sesión limpia la sesión", async () => { /* … */ });
it("ADMIN_TRANSPORTISTA pendiente ve la franja de aprobación", async () => { /* … */ });
it("estadoRuta PROGRAMADA con fecha de mañana → 'MAÑANA'; EN_CURSO → 'EN CURSO'", () => { /* vi.setSystemTime */ });
it("ruta inexistente muestra la página 404 (E1)", () => { /* … */ });
it("Modal se cierra con Esc", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** usando como referencia visual `get_design_context` sobre `14:61` (barra lateral) y la página `2:2` (Componentes). Adaptar a CSS Modules + tokens, sin copiar estilos en línea.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): layout por rol, componentes base y rutas protegidas"`

---

### Task 3: Pantallas públicas: login con dos pasos, registro, recuperar y restablecer (RF-01.1, 01.2, 01.3, 01.5)

> **Ajuste 3FN:** registro de empresa = razón social, nombre comercial (opcional), RNC, contacto, correo de la empresa, **sucursal principal** (nombre, provincia, municipio, dirección con `CampoDireccion`), tu nombre, teléfono, correo y contraseña. Registro de transportista = razón social, RNC, contacto, correo, provincia, dirección, camiones (placa, capacidades, costo/km) y acceso. Sin teléfono de empresa ni documento.

**Frames de Figma:** 03 Login `11:81`, 03b Verificación en dos pasos `58:42840`, 02c Registro empresa `83:39217`, 02 Registro transportista `11:3`, 02b Segundo camión `76:32477`, 04 Recuperar `11:118`, 04b Solicitud recibida `71:32106`. Restablecer no tiene frame: reutilizar el layout de 04 con dos campos de contraseña.

**Files:**
- Create: `src/api/auth.ts`, `src/api/camiones.ts`, `src/componentes/CampoCodigo.tsx` (seis casillas; la Tarea 11 lo reusa), `src/paginas/publico/Login.tsx`, `CodigoVerificacion.tsx`, `Registro.tsx`, `Recuperar.tsx`, `Restablecer.tsx` (+ `.module.css` y `.test.tsx` de cada una)
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `api`, `useSesion`, componentes base.
- Produces:
  - `auth.ts`: `login(email, password): Promise<{ token: string; rol: Rol } | { requiereCodigo: true; desafio: string }>`, `verificarCodigo(desafio, codigo): Promise<{ token: string; rol: Rol }>`, `reenviarCodigo(desafio): Promise<void>`, `registrarEmpresa(datos: RegistroEmpresa)`, `registrarTransportista(datos: RegistroTransportista)`, `recuperar(email: string): Promise<void>`, `restablecer(token: string, password: string): Promise<void>`.
  - `camiones.ts`: `listarCamiones(): Promise<Camion[]>`, `crearCamion(c: NuevoCamion): Promise<Camion>`, `editarCamion(id: number, c: Partial<NuevoCamion>): Promise<Camion>` (la Tarea 4 los reutiliza).
  - Rutas `/login`, `/login/codigo`, `/registro`, `/recuperar` y `/restablecer?token=…`. Después de iniciar sesión → `panelDeRol(rol)`.

Login en dos pasos: el navegador envía solo la cookie del dispositivo recordado, si existe. Si responde `requiereCodigo`, navega a `/login/codigo` con `state: { desafio, email }`. Esa pantalla (03b): "Te enviamos un código de 6 dígitos a o••••••@dominio" (correo enmascarado), seis casillas de un dígito (3 + 3; pegar el código completo las llena todas; `inputMode="numeric"`, `autoComplete="one-time-code"` en la primera), "El código vence en 10 minutos.", la casilla "Recordar este dispositivo durante 30 días", "Verificar", "Reenviar código" (desactivado 30 s después de cada envío) y "Volver a iniciar sesión". Si se marcó recordar, el backend pone la cookie del dispositivo. Un 401 muestra "Código inválido o vencido" y limpia las casillas. Sin `state` (recarga) → `/login`.

Registro: radio "Tipo de cuenta". Solo crea administradores: la cuenta de empresa queda como ADMIN_CLIENTE y la de transportista como ADMIN_TRANSPORTISTA. Los clientes de sucursal y los conductores no se registran aquí (el texto de ayuda lo dice: "¿Eres conductor o usuario de una sucursal? Pide tu acceso al administrador de tu empresa.").
- Empresa (02c `83:39217`): nombre, RNC, teléfono, correo de contacto, tu nombre, correo y contraseña.
- Transportista (02 `11:3`, 02b `76:32477`): nombre, documento, teléfono, uno o más camiones (placa, capacidad kg, capacidad m³, costo RD$/km; botón "Agregar otro camión" como en 02b), tu nombre y acceso. Al terminar, toast "Tu cuenta quedó pendiente de aprobación".

Al enviar el registro del transportista: `registrarTransportista` → `iniciar(token)` → `crearCamion` por cada camión. Si algún camión falla, igual se entra y se navega a `/transportista/flota` con el toast "Tu cuenta se creó, pero el camión {placa} no se pudo registrar: {mensaje}".

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("login correcto de empresa navega al panel de empresa", async () => {
  simularApi({
    "POST /auth/login": { cuerpo: { token: jwtFalso("ADMIN_CLIENTE"), rol: "ADMIN_CLIENTE" } },
    "GET /perfil": { cuerpo: perfilFalso("ADMIN_CLIENTE", { organizacion: { nombre: "Distribuidora Ozama, SRL" } }) },
  });
  // escribir correo y contraseña, clic en "Iniciar sesión" → se ve /empresa
});
it("login 401 muestra 'Credenciales inválidas' y conserva el correo", async () => { /* … */ });
it.each([["CONDUCTOR", "/conductor"], ["ADMIN_PLATAFORMA", "/plataforma"], ["CLIENTE", "/empresa"]])("login de %s navega a %s", async () => { /* … */ });
it("login con requiereCodigo pasa a la pantalla del código; código correcto entra al panel", async () => { /* … */ });
it("código 401 muestra 'Código inválido o vencido' y limpia el campo", async () => { /* … */ });
it("Reenviar código llama a /auth/reenviar-codigo y se desactiva 30 s", async () => { /* vi.useFakeTimers */ });
it("/login/codigo sin state redirige a /login", async () => { /* … */ });
it("pegar '482917' llena las seis casillas", async () => { /* … */ });
it("con Recordar marcado se lo pide al backend y no guarda nada en el navegador", async () => { /* … */ });
it("registro de transportista con dos camiones llama dos veces a POST /camiones", async () => { /* … */ });
it("camión rechazado (409) entra igual y muestra el toast con la placa", async () => { /* … */ });
it("recuperar siempre muestra 'enlace enviado' (04c)", async () => { /* … */ });
it("restablecer con token inválido muestra el error del backend", async () => { /* 400 */ });
it("contraseña < 8 caracteres se valida antes de enviar", async () => { /* no se llama a fetch */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** cada pantalla a partir de `get_design_context` de su frame.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): login con dos pasos, registro y recuperación de contraseña"`

---

### Task 4: Admin de transportista: Flota y Conductores (RF-01.2)

> **Ajuste 3FN:** el conductor se asigna **por ruta**, no por camión. Flota: sin columna de conductor. Conductores (17): nombre, cédula, licencia, ruta actual y estado; la acción "Cambiar" / "Asignar ruta" abre un `Modal` con las rutas no iniciadas de su transportista y llama a `PATCH /rutas/:id {conductorId}`. Los camiones se identifican por placa (`/camiones/:placa`).

**Frames de Figma:** 12 Flota `16:402`, Overlay Editar camión `83:39317`, 17 Conductores `2153:11162`.

**Files:**
- Create: `src/api/conductores.ts`, `src/paginas/transportista/Flota.tsx`, `Conductores.tsx` (+ `.module.css`, `.test.tsx`)
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `listarCamiones`, `crearCamion`, `editarCamion` (Task 3); `Modal` (Task 2).
- Produces: `conductores.ts`: `listarConductores(): Promise<Conductor[]>`; `asignarConductor(camionId: number, conductorId: number | null)` (= `editarCamion(camionId, { conductorId })`).

Flota: la pantalla 12 con el conductor de cada camión. Conductores (17): conductor con licencia y vencimiento, camión, ruta (`rutaActual`: "R-0026 · hoy" o la fecha), estado (EN RUTA si la ruta de hoy está EN_CURSO, PROGRAMADO si tiene ruta, DISPONIBLE si no) y la acción "Cambiar" (o "Asignar camión" si no tiene) que abre un `Modal` con los camiones libres + "Sin camión"; "Ver ruta" si está en ruta. Sin el botón "Invitar conductor": en su lugar la nota "Para dar de alta un conductor, pide su acceso al equipo de la plataforma." (alta por SQL). Se conserva la nota azul de Figma sobre lo que ve el conductor.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("lista una tarjeta por camión con placa, capacidades y costo/km", async () => { /* "L-284519", "5,000 kg", "24 m³", "RD$ 64.00/km" */ });
it("registrar camión lo agrega a la lista y muestra el toast 'Camión registrado'", async () => { /* … */ });
it("editar camión abre el overlay con sus datos y guarda con PATCH", async () => { /* … */ });
it("placa duplicada (409) muestra el error en el formulario", async () => { /* … */ });
it("Flota muestra el conductor de cada camión o 'Sin conductor'", async () => { /* … */ });
it("Conductores: asignar camión llama a PATCH /camiones/:id con conductorId y actualiza la fila", async () => { /* … */ });
it("Conductores muestra EN RUTA, PROGRAMADO o DISPONIBLE según rutaActual", async () => { /* … */ });
it("409 (conductor ya asignado) muestra el mensaje del backend y deja el select como estaba", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): flota y conductores del transportista"`

---

### Task 5: Empresa (AC y CL): nuevo pedido, evaluación de rutas y pedido asignado (RF-02.1, RF-03.x, RNF-02)

> **Ajuste 3FN:** sin selector de sucursal: el pedido es de la sucursal del usuario (también para el Cliente Administrador, que pertenece a la principal). El origen viene precargado con la dirección de la sucursal y se puede cambiar. `CampoDireccion` devuelve también la `provincia` (de `administrative_area_level_1`, o de las zonas de demo). Campo opcional "Descripción de la carga".

**Frames de Figma:** 06 Nuevo pedido `14:175` (sucursal) / `2174:9549` (admin), 07a0 Evaluando (cargando) `44:38806` / `2174:9683`, 07a Evaluando rutas `14:253` / `2174:9821`, 07b Pedido asignado `14:390` / `2174:9991`.

**Files:**
- Create: `src/api/pedidos.ts`, `src/lib/google.ts`, `src/datos/zonas-demo.ts`, `src/componentes/CampoDireccion.tsx`, `src/componentes/CamionCarga.tsx` (+ `.module.css`), `src/paginas/empresa/NuevoPedido.tsx`, `EvaluacionRutas.tsx`, `PedidoAsignado.tsx` (+ `.module.css`, `.test.tsx`), `src/componentes/CamionCarga.test.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `api`, `formato`, componentes base.
- Produces:
  - `pedidos.ts`: `crearPedido(p: NuevoPedido): Promise<{ pedido: PedidoDTO; evaluacion: Evaluacion }>`, `listarPedidos(): Promise<PedidoDTO[]>`, `obtenerPedido(id: number): Promise<PedidoDTO>`, `obtenerRuta(id: number): Promise<PlanRuta>`, `obtenerFactura(id: number): Promise<FacturaDTO>` (las usan las Tareas 6 y 7).
  - `google.ts`: `cargarGoogle(): Promise<typeof google | null>` — devuelve `null` si no hay `VITE_GOOGLE_MAPS_API_KEY`; carga una sola vez con `@googlemaps/js-api-loader` (`importLibrary("places")`).
  - `CampoDireccion({ etiqueta, valor, alCambiar })` con `valor: { direccion: string; lat: number; lng: number } | null`. Con Google: `PlaceAutocompleteElement` con `includedRegionCodes: ["do"]`; en el evento `gmp-select`: `placePrediction.toPlace()` → `fetchFields({ fields: ["formattedAddress", "location"] })`. Sin clave: un `<select>` con `zonas-demo.ts` (8 zonas de Santo Domingo con coordenadas: Zona Industrial de Herrera, Villa Mella, Parque Industrial de Haina, Zona Franca Las Américas, Los Alcarrizos, San Isidro, Zona del aeropuerto, Santo Domingo Este).
  - `CamionCarga({ ocupacion }: { ocupacion: Ocupacion })` — el camión de Figma (07b): dos barras (KG y M³) con un segmento por carga (`TÚ` con relleno primario, otras empresas con trama) y `LIBRE` = capacidad − suma. Se reutiliza en la Tarea 7.

Flujo:
1. **Formulario (06):** origen, destino, peso kg, volumen m³, **bultos** (campo nuevo junto a peso y volumen: Figma no lo tiene, pero el conductor confirma la cantidad al entregar) y fecha, con la "Vista previa en vivo" de Figma. ADMIN_CLIENTE elige además la sucursal (`GET /sucursales`, obligatoria); al CLIENTE se le muestra su sucursal como texto fijo y no se envía `sucursalId`. La fecha mínima es mañana, o pasado mañana si ya pasaron las 18:00.
2. **Envío:** mientras espera la respuesta, la misma página muestra el estado 07a0. Si sale bien, navega a `/empresa/pedidos/:id/evaluacion` con `state: { evaluacion, pedido }`.
3. **Evaluación (07a):** una fila por ruta candidata con su motivo:
   - `DESCARTADA` por capacidad: "Excede volumen disponible · Libre: x m³ · tu pedido: y m³";
   - `DESCARTADA` por desvío: "Desvío mayor al umbral · Insertarlo añade +x km";
   - `GANADORA`: "+x km · +RD$ y de costo de inserción";
   - si `rutaNueva`: "Creamos una ruta nueva para tu pedido".

   Abajo: "Evaluación completada en x s". El botón "Continuar" lleva a `/empresa/pedidos/:id/asignado`.
4. **Pedido asignado (07b):** `CamionCarga` (con `obtenerRuta`), precio con insignia FIJO, envío individual, ahorro, fecha de recogida y "La hora se calcula al cerrar la ruta. Te la enviamos por correo un día antes.". Toast "Pedido PED-xxxx creado".

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("envío correcto: muestra 07a0 mientras espera y luego la evaluación", async () => { /* … */ });
it("doble clic en Crear pedido envía una sola vez", async () => {
  // fetch que resuelve tarde; dos clics → expect(fetch).toHaveBeenCalledTimes(1)
});
it("error 502 conserva lo escrito y muestra el mensaje del backend", async () => { /* … */ });
it("pesoKg 0 o sin origen no envía y marca el campo", async () => { /* … */ });
it("07a muestra DESCARTADA por volumen y GANADORA con costo de inserción", async () => { /* … */ });
it("07a sin state (recarga) redirige a 07b", async () => { /* … */ });
it("07b muestra precio con insignia FIJO, envío individual y ahorro", async () => { /* RD$ 1,612.80 / RD$ 2,176.00 / RD$ 563.20 */ });
it("CamionCarga calcula LIBRE = capacidad − cargas", () => { /* 5000 kg, cargas 800 + 1100 + 2200 → LIBRE 900 */ });
it("sin clave de Google, CampoDireccion ofrece las zonas de demo", async () => { /* … */ });
it("ADMIN_CLIENTE debe elegir sucursal; CLIENTE ve la suya y no envía sucursalId", async () => { /* … */ });
it("bultos vacío o 0 no envía y marca el campo", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): nuevo pedido con evaluación de rutas"`

---

### Task 6: Empresa: Pedidos y Panel con ahorro (RF-02.2, RF-02.3)

**Frames de Figma:** 05 Panel (sucursal) `14:61`, CA1 Panel de la empresa `2153:9136`, 08 Pedidos de la sucursal `15:129`, CA2 Pedidos de la empresa `2153:9537`, 08b Sin pedidos `66:32092`, Overlay Acciones de fila `44:38769`.

**Files:**
- Create: `src/api/panel.ts`, `src/paginas/empresa/Pedidos.tsx`, `PanelEmpresa.tsx` (+ `.module.css`, `.test.tsx`), `src/lib/texto.ts`, `src/lib/texto.test.ts`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `listarPedidos` (Task 5), `Insignia`/`estadoPedido` (Task 2).
- Produces:
  - `panel.ts`: `obtenerPanelEmpresa(): Promise<PanelEmpresaDTO>` (los cálculos los hace el backend, Tarea 16).
  - `texto.ts`: `nombreCorto(direccion: string): string` (el texto antes de la primera coma; "Herrera – Villa Mella"); la Tarea 12 lo reusa.

Panel:
- **CLIENTE (05):** "Pedidos de la sucursal {nombre}: activos, próxima recogida y ahorro."; tarjetas Pedidos activos (con "x asignados a ruta · y en tránsito"), Próxima recogida (con "Ver plan de ruta") y **Ahorro acumulado** (`ahorroTotal`, "vs. envío individual · n pedidos"); y Pedidos recientes con la insignia FIJO junto al precio.
- **ADMIN_CLIENTE (CA1):** "Todas las sucursales de {empresa} en un vistazo."; tarjetas Pedidos activos ("En n sucursales"), Gasto de {mes} (con "Ahorro: RD$ x"), Ocupación media y Usuarios; la tabla **Por sucursal** (usuarios, pedidos activos, gasto del mes, ahorro, "Ver pedidos" → `/empresa/pedidos?sucursal=id`, "Administrar sucursales") y Pedidos recientes con la columna Sucursal. La tarjeta Usuarios muestra solo el número (sin enlace: la pantalla Usuarios está fuera de alcance).

Pedidos: el título es "Pedidos de la sucursal {nombre}" para CLIENTE (08) y "Pedidos" para ADMIN_CLIENTE (CA2, con la columna Sucursal y un filtro por sucursal que lee `?sucursal=`). Tabla con código, ruta origen–destino, fecha, peso, volumen, precio y estado; búsqueda por código o dirección; filtro por estado con casillas; menú de acciones por fila (Ver resumen / Ver plan de ruta / Ver recibo). Sin pedidos → 08b con el botón "Crear pedido".

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("nombreCorto toma el texto antes de la primera coma", () => { /* … */ });
```
```tsx
it("Panel de CLIENTE muestra activos, próxima recogida y ahorro acumulado, sin tabla por sucursal", async () => { /* PanelEmpresaDTO simulado */ });
it("Panel de ADMIN_CLIENTE muestra gasto y ahorro del mes, ocupación, usuarios y una fila por sucursal", async () => { /* … */ });
it("'Ver pedidos' de una sucursal abre Pedidos filtrado por esa sucursal", async () => { /* … */ });
it("Pedidos filtra por estado y por texto; CLIENTE no ve la columna ni el filtro de sucursal", async () => { /* … */ });
it("sin pedidos muestra el estado vacío con 'Crear pedido'", async () => { /* … */ });
it("acciones de fila navegan a resumen, plan de ruta y recibo", async () => { /* … */ });
it("error al cargar muestra ErrorAlCargar con 'Reintentar'", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): pedidos y paneles de empresa con ahorro"`

---

### Task 7: Empresa: detalle del pedido: resumen, plan de ruta y recibo (RF-02.2, RF-02.4, RF-04.3)

> **Ajuste 3FN:** el recibo muestra subtotal, ITBIS y total (`FacturaDTO`); el código de entrega viene en `PedidoDTO`.

**Frames de Figma:** 09a Resumen `15:383` / `2174:10142` (admin), 09b Plan de ruta `15:870` / `2174:10296`, 09c Recibo `15:989` / `2174:10459`. Los frames con sufijo `PED-0148`, `PED-0139`, … son el mismo diseño con otros datos: ignorarlos.

**Files:**
- Create: `src/paginas/empresa/DetallePedido.tsx` (encabezado + `Pestanas` + `<Outlet/>`), `ResumenPedido.tsx`, `PlanDeRuta.tsx`, `Recibo.tsx` (+ `.module.css`, `.test.tsx`), `src/componentes/MapaRuta.tsx`, `src/componentes/ListaParadas.tsx`, `src/componentes/MapaRuta.test.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `obtenerPedido`, `obtenerRuta`, `obtenerFactura`, `CamionCarga` (Task 5).
- Produces:
  - Rutas `/empresa/pedidos/:id` (resumen), `/empresa/pedidos/:id/ruta` y `/empresa/pedidos/:id/recibo`.
  - `urlMapaEstatico(paradas: ParadaPlan[], clave: string): string` en `MapaRuta.tsx` — `https://maps.googleapis.com/maps/api/staticmap?size=640x400&scale=2&key=…`, un `markers=color:0x{color}|label:{n}|{lat},{lng}` por parada (propias `ffab1a`, ajenas `09535d`) y `path=color:0x0d7482ff|weight:4|…` en orden. Sin clave: el mensaje "Mapa no disponible: falta VITE_GOOGLE_MAPS_API_KEY" (la lista de paradas sigue visible). Comentario `shortcut: las etiquetas de Static Maps son de un carácter; con más de 9 paradas se usan letras`.
  - `ListaParadas({ paradas })` — número; "Recogida de tu pedido" / "Recogida · otra empresa" / "Entrega · otra empresa" / "Entrega de tu pedido"; dirección (solo en las propias); y la hora, o "—" si la ruta no ha cerrado. Nota final: "Las paradas de otras empresas no muestran datos comerciales." La Tarea 8 la reutiliza.

Contenido:
- **Encabezado común:** código, insignia de estado, origen–destino y precio con insignia FIJO.
- **Resumen:** estado; **código de entrega** en grande con "Entrégale este código a quien reciba la mercancía" (oculto si ya está entregado); si está `EN_TRANSITO`: "Recogido a las HH:mm"; si está `ENTREGADO`: fecha y hora, quién recibió, bultos completos o no, la nota y la foto si hay (`urlConToken`); capacidad de la ruta (`CamionCarga` + "Peso x % · Volumen y %"); datos del pedido; tu ton-km; participación; envío individual y ahorro.
- **Recibo:** los datos de `FacturaDTO` y el botón "Imprimir" → `window.print()`, con un `@media print` que oculta la barra lateral.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("urlMapaEstatico pone las paradas en orden con colores propio/ajeno", () => {
  const url = new URL(urlMapaEstatico(paradas, "K"));
  expect(url.searchParams.getAll("markers")[0]).toBe("color:0xffab1a|label:1|18.4,-70.1");
  expect(url.searchParams.get("path")).toMatch(/^color:0x0d7482ff\|weight:4\|18\.4,-70\.1\|/);
});
it("Resumen muestra ton-km, participación (38.57 %) y ahorro", async () => { /* … */ });
it("Plan de ruta oculta la dirección de las paradas ajenas y muestra '—' sin horas", async () => { /* … */ });
it("Recibo con 409 muestra 'El recibo se emite cuando la ruta cierra'", async () => { /* … */ });
it("Recibo emitido muestra REC-0142, el desglose y el botón Imprimir", async () => { /* … */ });
it("pedido de otra empresa o sucursal (404) muestra 'Pedido no encontrado' con enlace a Pedidos", async () => { /* … */ });
it("Resumen muestra el código de entrega; ENTREGADO muestra hora, quién recibió, bultos, nota y foto en lugar del código", async () => { /* … */ });
it("Plan de ruta marca las paradas hechas", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): detalle del pedido con plan de ruta y recibo"`

---

### Task 8: Admin de transportista: panel, rutas y detalle de ruta (RF-05.2–05.4)

**Frames de Figma:** 11 Panel `16:262`, 11b Rutas de la empresa `76:32337`, 13 Ruta asignada `16:521`. (El menú de Figma no tiene incidencias para este rol: las ve el admin de plataforma; `ListaIncidencias` se crea aquí porque la usan las Tareas 11 y 12.)

**Files:**
- Create: `src/api/rutas.ts`, `src/api/incidencias.ts`, `src/paginas/transportista/PanelTransportista.tsx`, `RutasAsignadas.tsx`, `DetalleRuta.tsx`, `src/componentes/ListaIncidencias.tsx` (+ `.module.css`, `.test.tsx`), `src/lib/ordenCarga.ts`, `src/lib/ordenCarga.test.ts`
- Create también: `src/lib/resumenes.ts`, `src/lib/resumenes.test.ts`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `listarCamiones` (Task 3); `ListaParadas` (Task 7); `estadoRuta` (Task 2).
- Produces:
  - `rutas.ts`: `listarRutas(fecha?: string): Promise<RutaDTO[]>`. El detalle toma la ruta de esa lista por `id` (no hay endpoint por id).
  - `incidencias.ts`: `listarIncidencias(abiertas?: boolean)`, `reportarIncidencia(i: NuevaIncidencia)`, `resolverIncidencia(id: number)`.
  - `ListaIncidencias({ incidencias, seleccionada, alSeleccionar })` — la lista de A6 (ID `INC-0012`, qué pasó, ruta · transportista, hace cuánto, estado); el detalle lo arma cada página.
  - `DetalleRuta` muestra el conductor del camión, el estado operativo, el progreso, el estado de cada parada (HECHA/PENDIENTE) y los costos solo si vienen en la `RutaDTO` (así la Tarea 12 lo reutiliza; el conductor tiene su propia vista, Tarea 11).
  - `ordenCarga(paradas: ParadaPlan[]): { pedidoId: number; seCarga: number; sale: number }[]` — `seCarga` es la posición entre las RECOGIDAS y `sale` la posición entre las ENTREGAS (ambas desde 1), en el orden "FONDO → PUERTA" de Figma.
  - `resumenTransportista(rutas: RutaDTO[], camiones: Camion[], hoy: Date): { rutas: number; abiertas: number; programadas: number; proximaSalida: RutaDTO | null; camiones: number; disponibles: number }`. Un camión está disponible si no tiene ninguna ruta con fecha ≥ hoy.

Detalle de ruta: encabezado ("Mié 18 nov 2026 · salida 07:30 · L-284519 · 6 paradas · 96 km"); costo de la ruta ("96 KM × RD$ 64.00" = `costoTotal`); paradas con pedido, kg y m³; el bloque "Carga en orden inverso a la entrega" (`ordenCarga`); y la capacidad final. Si la ruta está `ABIERTA`: "Las horas se calculan al cerrar la ruta".

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("ordenCarga: lo último que se carga es lo primero que se entrega", () => {
  // R142, R140, R144, E144, E140, E142
  expect(ordenCarga(paradas)).toEqual([
    { pedidoId: 142, seCarga: 1, sale: 3 },
    { pedidoId: 140, seCarga: 2, sale: 2 },
    { pedidoId: 144, seCarga: 3, sale: 1 },
  ]);
});
it("resumenTransportista cuenta camiones disponibles y la próxima salida", () => { /* … */ });
```
```tsx
it("Rutas asignadas muestra MAÑANA, PROGRAMADA y EN CONSOLIDACIÓN según estado y fecha", async () => { /* … */ });
it("Detalle de ruta muestra costo, paradas con kg/m³ y el orden de carga", async () => { /* … */ });
it("ruta que no está en la lista → 'Ruta no encontrada'", async () => { /* … */ });
it("DetalleRuta sin costoTotal (conductor) no muestra el bloque de costo", async () => { /* … */ });
it("Rutas muestra EN CURSO con el progreso 'x de y paradas'", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): panel y rutas del transportista"`

---

### Task 9: Perfil, verificación en dos pasos y sucursales (RF-01.4)

> **Ajuste 3FN:** sucursales con nombre, provincia, municipio, dirección (`CampoDireccion`) y estado; perfil de la organización con contacto y correo (y provincia/dirección para el transportista); el RNC no se edita. El conductor ve su cédula y licencia.

**Frames de Figma:** 10 Perfil (admin cliente) `58:39946`, 10b Seguridad `58:40028`, 10c Dos pasos desactivada `58:40110`, 10d Activar verificación `58:40192`, 14 Perfil (admin transportista) `58:40688`, 14b `58:40759`, 14c `58:40830`, 14d `58:40901`, Overlay Administrar verificación `76:32195` / `76:32247`, 10u Mi perfil (sucursal) `2153:10908`, C2 Perfil (conductor) `2153:11708`, CA3 Sucursales `2153:9922`. De 10b/14b solo "Cambiar contraseña" y "Verificación en dos pasos" (solo por correo). Toasts `76:32042` "Cambios guardados" y "Contraseña actualizada" (sin "Cerramos las demás sesiones").

**Files:**
- Create: `src/api/perfil.ts`, `src/api/sucursales.ts`, `src/paginas/Perfil.tsx`, `src/paginas/empresa/Sucursales.tsx` (+ `.module.css`, `.test.tsx`)
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `useSesion` (`renombrar`), `useToast`, `Campo`, `Boton`.
- Produces:
  - `perfil.ts`: `obtenerPerfil(): Promise<PerfilDTO>`, `actualizarPerfil(c: CambiosPerfil): Promise<PerfilDTO>`, `cambiarPassword(actual: string, nueva: string): Promise<void>` (guarda el `token` nuevo de la respuesta; el viejo ya no vale) y `cambiarDosPasos(activo: boolean, password: string): Promise<void>` (ambas con `ignorar401: true`).
  - `sucursales.ts`: `listarSucursales()`, `crearSucursal(s)`, `editarSucursal(id, s)` (la Tarea 5 usa `listarSucursales`).
  - Una sola página `Perfil` para los cinco roles (`/{prefijo}/perfil`). Todos editan su nombre y teléfono, cambian su contraseña y activan/desactivan la verificación en dos pasos (interruptor que abre un `Modal` pidiendo la contraseña; texto: "Al iniciar sesión te enviaremos un código a {email}"). Solo ADMIN_CLIENTE edita la empresa (nombre, teléfono, correo de contacto; RNC visible, no editable) y solo ADMIN_TRANSPORTISTA el transportista (nombre, teléfono; documento y estado visibles). CLIENTE y CONDUCTOR ven su organización (y sucursal) como texto. Al guardar se actualiza el nombre de la barra lateral con `renombrar`.
  - `Sucursales` (CA3, `/empresa/sucursales`, solo ADMIN_CLIENTE): tabla sucursal ("Recoge en {dirección}"), usuarios, pedidos del mes y "Editar"; "+ Agregar sucursal" y editar en `Modal` (nombre, dirección, teléfono); 409 muestra "Ya existe una sucursal con ese nombre". Sin las columnas Encargado y Estado. Se conserva la nota azul de Figma.
  - Activar dos pasos (10c → 10d): el `Modal` pide la contraseña; al desactivar avisa "Los dispositivos recordados tendrán que volver a pedir el código".

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("empresa edita el teléfono, ve 'Cambios guardados' y el RNC no es editable", async () => { /* … */ });
it("al cambiar el nombre se actualiza la barra lateral", async () => { /* … */ });
it("contraseña actual errónea (401) muestra el error junto al campo y NO cierra la sesión", async () => { /* … */ });
it("si la nueva y la confirmación son distintas no se envía", async () => { /* … */ });
it("activar dos pasos pide la contraseña, llama a PATCH /perfil/dos-pasos y muestra el interruptor encendido", async () => { /* … */ });
it("contraseña errónea al activar dos pasos (401) muestra el error en el modal y no cierra la sesión", async () => { /* … */ });
it("CLIENTE y CONDUCTOR no ven campos editables de la organización", async () => { /* … */ });
it("Sucursales: crear agrega la fila; nombre repetido (409) muestra el mensaje", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): perfil, verificación en dos pasos y sucursales"`

---

### Task 10: Landing pública

**Frame de Figma:** 01 Landing `12:57` (las variantes Hero A/B y Barra A/B están fuera de alcance).

**Files:**
- Create: `src/paginas/publico/Landing.tsx` (+ `.module.css`, `.test.tsx`)
- Modify: `src/App.tsx` (ruta `/`; con sesión redirige a `panelDeRol(rol)`)

- [ ] **Step 1: Prueba que falla** — "Crear cuenta" lleva a `/registro` e "Iniciar sesión" a `/login`; con sesión, `/` redirige a `panelDeRol(rol)`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** a partir de `get_design_context` de `12:57` (contenido estático).
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): landing"`

---

### Task 11: Conductor: ruta de hoy, mis rutas, recogidas, entregas e incidencias

> **Ajuste 3FN:** "Reportar incidencia": los tipos vienen de `GET /tipos-incidencia` (Retraso, Avería del vehículo, Carga dañada, Dirección incorrecta, Destinatario ausente); "Parada afectada" es **obligatoria** (por defecto, la parada actual) y se envía su `pedidoId`; se envía la ubicación del navegador (`navigator.geolocation`) si el conductor la permite.

**Frames de Figma:** 13b Ruta en curso `2121:53378`, 13c Confirmar entrega `2121:53669`, 13d Reportar incidencia `2121:53916`, C1 Mis rutas `2153:11444`. Aunque la app es de escritorio, estas pantallas deben poder usarse en un teléfono (el conductor está en la calle): solo aquí se relaja el `min-width` con una clase `.movil` en el layout del conductor.

**Files:**
- Create: `src/api/operacion.ts`, `src/lib/reducirFoto.ts`, `src/lib/paradaActual.ts`, `src/paginas/conductor/RutaDeHoy.tsx`, `MisRutas.tsx`, `ConfirmarEntrega.tsx`, `ReportarIncidencia.tsx` (+ `.module.css`, `.test.tsx`), `src/lib/reducirFoto.test.ts`, `src/lib/paradaActual.test.ts`
- Modify: `src/App.tsx`, `src/componentes/Layout.tsx`

**Interfaces:**
- Consumes: `listarRutas`, `reportarIncidencia` (Task 8); `MapaRuta` (Task 7); `estadoParada` (Task 2); `Modal`, `CampoCodigo` (Task 3).
- Produces:
  - `operacion.ts`: `confirmarRecogida(pedidoId: number): Promise<void>`; `confirmarEntrega(pedidoId: number, e: { codigo; recibidoPor; bultosCompletos; nota?; foto? }): Promise<void>`.
  - `reducirFoto(archivo: File, maxLado = 1600): Promise<string>` — `createImageBitmap` + `<canvas>` → `toDataURL("image/jpeg", 0.8)`.
  - `paradaActual(paradas): number | null` — índice de la primera parada sin `completadaEn` (la que va con "AHORA").

Rutas:
- **Ruta de hoy** (`/conductor`, 13b): `listarRutas(hoy)`; sin rutas → "No tienes rutas para hoy". Si hay: "Ruta R-0026 · en curso", "Jue 12 nov · salió 08:04 · L-256038 · 8 paradas · 74 km", botón "Reportar incidencia"; la tarjeta de la parada actual (tipo y empresa, dirección, hora estimada, carga en kg · m³ · bultos, pedido, contacto de la sucursal con enlace `tel:`, y "Cómo llegar" como enlace a `https://www.google.com/maps/dir/?api=1&destination=lat,lng`). En una RECOGIDA el botón es **"Confirmar recogida"** (llama directo, con toast "Recogida de PED-xxxx confirmada"); en una ENTREGA es "Confirmar entrega" (abre 13c). Debajo, la lista de paradas con HECHA / AHORA / PENDIENTE y el mapa (`MapaRuta`).
- **Mis rutas** (`/conductor/rutas`, C1): la ruta de hoy con barra de progreso ("2 de 8 paradas hechas · próxima: …"), "Continuar ruta" y "Ver paradas"; **Próximas** (salida, camión, recorrido con `nombreCorto` del primer y último punto, paradas · km); **Completadas** de los últimos 7 días (entregas x de y, COMPLETADA).
- **Confirmar entrega** (`/conductor/rutas/:rutaId/paradas/:pedidoId/entrega`, 13c): "Recibido por" (obligatorio), el código en `CampoCodigo`, la casilla "Se entregaron los {n} bultos completos" (marcada por defecto), "Agregar foto del recibido (opcional)" con `<input type="file" accept="image/jpeg,image/png" capture="environment">` y vista previa, "Nota para el cliente (opcional)", "Cancelar" y "Confirmar entrega"; a la derecha el resumen de la parada y la nota "Al confirmar, el cliente recibe un correo con la hora, quién recibió y la foto." 422 → "Código incorrecto, pídelo de nuevo a quien recibe" (se conserva todo lo escrito y la foto); 409 → mensaje del backend. Al confirmar: toast "Entrega de PED-xxxx confirmada" y vuelve a Ruta de hoy.
- **Reportar incidencia** (`/conductor/rutas/:rutaId/incidencia`, 13d): "Qué pasó" (Retraso por tráfico o clima, Avería del camión, El cliente no está en la dirección, Carga dañada o incompleta, Otro motivo → `RETRASO`, `AVERIA`, `CLIENTE_AUSENTE`, `CARGA_DANADA`, `OTRO`), "Parada afectada" (paradas pendientes, opcional), "Detalle" (obligatorio), "Necesito que pasen la carga a otro camión" y el panel "Qué pasa después". Al enviar: toast "Reporte enviado" y vuelve a Ruta de hoy.

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("Ruta de hoy pide /rutas?fecha=hoy, marca la parada actual con AHORA y no muestra montos", async () => { /* ningún 'RD$' en pantalla */ });
it("en una recogida el botón es 'Confirmar recogida' y llama a POST /pedidos/:id/recogida", async () => { /* … */ });
it("sin rutas hoy muestra el estado vacío", async () => { /* … */ });
it("Mis rutas separa hoy, próximas y completadas", async () => { /* … */ });
it("confirmar entrega envía código, recibidoPor, bultosCompletos, nota y foto reducida", async () => { /* reducirFoto simulado */ });
it("confirmar entrega sin foto también se envía; sin 'Recibido por' no", async () => { /* … */ });
it("doble clic en Confirmar envía una sola vez", async () => { /* … */ });
it("código incorrecto (422) muestra el mensaje y conserva lo escrito y la foto", async () => { /* … */ });
it("reportar incidencia exige detalle y envía tipo, paradaId y requiereTrasbordo", async () => { /* … */ });
```
```ts
it("reducirFoto deja el lado mayor en 1600 px y devuelve JPEG", async () => { /* createImageBitmap y canvas simulados */ });
it("paradaActual devuelve la primera sin completadaEn, o null si están todas", () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): vistas del conductor con recogidas, entregas e incidencias"`

---

### Task 12: Admin de plataforma: panel, aprobaciones, pedidos, rutas e incidencias

> **Ajuste 3FN:** A3 muestra razón social, RNC, contacto, correo, provincia, dirección y camiones. Reasignar elige un camión por placa (con el conductor libre que propone el backend). "Marcar resuelta" pide una nota de resolución opcional. El estado EN PROCESO aparece cuando se reasignó.

**Frames de Figma:** A1 Panel `2118:51863`, A3 Aprobar transportista `2120:52301`, A4 Pedidos `2121:52016`, A5 Rutas `2121:52408`, A6 Incidencias `2121:52779`. La lista de aprobaciones no tiene frame: usar la tabla de A4 con las columnas de abajo.

**Files:**
- Create: `src/api/admin.ts`, `src/paginas/plataforma/PanelPlataforma.tsx`, `Aprobaciones.tsx`, `AprobarTransportista.tsx`, `Pedidos.tsx`, `Rutas.tsx`, `Incidencias.tsx`, `src/componentes/ModalReasignar.tsx` (+ `.module.css`, `.test.tsx`)
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `Pedidos` y `DetallePedido` (Tasks 6–7, reutilizados con otra ruta base); `RutasAsignadas`, `DetalleRuta`, `ListaIncidencias` (Task 8); `nombreCorto` (Task 6).
- Produces: `admin.ts`: `obtenerPanelPlataforma(): Promise<PanelPlataformaDTO>`, `listarTransportistas(estado?: string)`, `revisarTransportista(id, estado)`, `camionesParaReasignar(incidenciaId): Promise<CamionOpcion[]>`, `reasignar(incidenciaId, camionId)`.

Contenido:
- **Panel (A1):** tarjetas Pedidos activos, Rutas de hoy (en curso · programadas), Ocupación promedio y **Ahorro generado** (`ahorroTotal`, en lugar de la comisión, que está fuera de alcance); "Requiere tu atención" (transportistas pendientes con "Revisar", incidencias abiertas con "Ver incidencias"; sin el ítem de pedidos sin ruta); la tabla "Rutas de hoy" (ruta, transportista, camión, paradas · km, ocupación con barra, estado con INCIDENCIA si tiene una abierta). Sin "Actividad reciente".
- **Aprobaciones** (`/plataforma/aprobaciones`): pestañas Pendientes / Aprobados / Rechazados; por fila nombre, documento, teléfono, camiones y fecha de solicitud → abre A3.
- **Aprobar transportista (A3):** "Datos de la cuenta" (razón social, documento, persona de contacto, correo, teléfono), "Camiones (n)" (placa, peso, volumen, costo/km) y la nota del correo; "Rechazar" (con `Modal` de confirmación) y "Aprobar cuenta". Al decidir: toast y vuelve a la lista. Sin el panel "Revisión" ni documentos.
- **Pedidos (A4) / Rutas (A5):** las tablas de empresa y transportista con columnas extra Empresa y Transportista; el detalle de pedido muestra todas las direcciones.
- **Incidencias (A6):** `ListaIncidencias` a la izquierda ("n abiertas · m resueltas este mes") y el detalle a la derecha: tipo, ruta, quién reportó y hace cuánto, paradas pendientes, clientes afectados ("ya recibieron un correo"), si pidió trasbordo, el mensaje, y los botones **"Reasignar pedidos"** (abre `ModalReasignar`: lista de `camionesParaReasignar` con placa, transportista, capacidad y conductor; "Confirmar" → `reasignar`; sin opciones → "No hay camiones libres con capacidad para esa fecha") y "Marcar resuelta"; "Para responder, usa el correo del transportista: …".

- [ ] **Step 1: Escribir las pruebas que fallan**

```tsx
it("Panel muestra pendientes, incidencias abiertas, ahorro y rutas de hoy con INCIDENCIA", async () => { /* … */ });
it("Aprobaciones lista pendientes y abre el detalle A3", async () => { /* … */ });
it("A3: Aprobar llama a PATCH con APROBADO y vuelve a la lista; Rechazar pide confirmación", async () => { /* … */ });
it("Pedidos muestra la columna Empresa y abre el detalle", async () => { /* … */ });
it("Incidencias: al elegir una se ve su detalle; Marcar resuelta la pasa a RESUELTA", async () => { /* … */ });
it("Reasignar pedidos lista camiones, confirma y muestra la placa nueva en el detalle", async () => { /* … */ });
it("Reasignar sin camiones disponibles muestra el aviso y no deja confirmar", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(frontend): panel del administrador de plataforma con aprobaciones e incidencias"`

---

### Task 13: Verificación de punta a punta (integración real)

Requiere todo el backend y la semilla (plan-backend, Tarea 17). No hay código nuevo salvo correcciones, y cada corrección lleva su prueba en la tarea dueña.

- [ ] **Step 1: Levantar** `docker compose up --build`, correr `docker compose exec backend npm run seed` y abrir `http://localhost:5173`.
- [ ] **Step 2: Recorrer el guion de la demo** (con el navegador de Playwright MCP o a mano), anotando cualquier diferencia entre la respuesta real y `src/api/tipos.ts`. Todas las cuentas usan `demo1234` (son las del seed del usuario; ver Tarea 17 del backend):
  1. Login `andrea.cabrera@plataformalog.do` → Aprobaciones → aprobar Transportes del Cibao → correo de aprobación en Mailtrap.
  2. Login `kelvin.sosa@districaribe.do` (Almacén Herrera) → Nuevo pedido Herrera → Villa Mella, 800 kg, 3 m³, pasado mañana → 07a con "ruta nueva" → 07b.
  3. Login `maria.rodriguez@districaribe.do` (Cliente Administrador) y pedido en el camino con la misma fecha → 07a con la ruta anterior como GANADORA → 07b con "Comparte camión con 1 pedido" y un precio menor que el envío individual.
  4. Pedidos → Plan de ruta: mapa con 4 paradas, sin la dirección de la otra empresa. Con un Cliente Operador de otra sucursal (crear uno con `crear-usuario.sql` en Sede Central) el pedido del paso 2 no aparece y su URL da "Pedido no encontrado".
  5. Recibo → "El recibo se emite cuando la ruta cierra".
  6. `curl -X POST localhost:3000/admin/jobs/ejecutar -H 'Content-Type: application/json' -d '{"ahora":"<corte de la fecha>"}'` → recibo emitido y paradas con hora; correo en Mailtrap con el asunto de la pantalla 15 y el código de entrega.
  7. Login `ramon.duarte@transduarte.do` → Rutas → detalle con el conductor, costos y el orden de carga LIFO.
  8. Login con el conductor de ese camión → Mis rutas (la fecha de la ruta) → ninguna cifra en RD$; confirmar la recogida → correo "Recogimos tu pedido" con el código y el pedido sale EN TRÁNSITO; confirmar la entrega con ese código, quién recibió, una nota y una foto → correo "fue entregado" con la foto; el cliente ve ENTREGADO con esos datos.
  9. En otra ruta, el conductor reporta "Avería del camión" pidiendo trasbordo → correos a la plataforma y a los clientes con pedidos sin entregar. `andrea.cabrera@plataformalog.do` → Incidencias → la de frenos de la ruta 6 → Reasignar pedidos al camión del conductor libre → correo de cambio de camión con la nueva hora; el conductor nuevo ve la ruta. Marcar resuelta.
  10. Panel de `maria.rodriguez@districaribe.do` (CA1) → gasto, ahorro y la tabla por sucursal; panel de `kelvin.sosa@districaribe.do` (05) → ahorro acumulado de su sucursal.
  11. Perfil → activar verificación en dos pasos → cerrar sesión → login pide el código → entrar con el código de Mailtrap marcando "Recordar este dispositivo" → cerrar sesión → el login ya no pide código → cambiar la contraseña → lo vuelve a pedir.
  12. Borrar la cookie `sesion_5173` a mano (DevTools → Application → Cookies) → la siguiente acción lleva al login con el aviso de sesión expirada.
- [ ] **Step 3: Corregir** las diferencias (en el lado que no cumpla el Contrato de API) y volver a correr `npm test` en ambos proyectos → PASS.
- [ ] **Step 4: Commit** — `git commit -m "test: verificación de punta a punta de la demo"`

---

### Task 14: Seguimiento del camión: última ubicación conocida (RF-07.5)

Consume `PUT /rutas/:id/posicion`, `GET /rutas/:id/posicion` y `GET /pedidos/:id/posicion` (plan-backend, Tarea 18). Sin dependencias nuevas ni WebSockets.

**Files:**
- Create: `src/api/seguimiento.ts`, `src/lib/useCompartirUbicacion.ts`, `src/lib/usePosicionCamion.ts`, `src/lib/ubicacionCamion.ts`, `src/paginas/conductor/AvisoUbicacion.tsx` y sus pruebas
- Modify: `src/componentes/MapaRuta.tsx` (prop opcional `camion`), `src/paginas/conductor/RutaDeHoy.tsx`, `src/paginas/empresa/PlanDeRuta.tsx` (quita «sin seguimiento en vivo»), `src/paginas/transportista/DetalleRuta.tsx`, `src/paginas/publico/Privacidad.tsx`

- Conductor: con la ruta `PROGRAMADA`, botón «Iniciar ruta» (`POST /rutas/:id/iniciar`) que lo deja con el foco en la tarjeta de la primera recogida; sin señal muestra el error y la recogida sigue disponible. Con la ruta `EN_CURSO`, `watchPosition` guarda la última lectura y cada 10 s se envía; Screen Wake Lock mientras la app está abierta (se vuelve a pedir al mostrarse). Aviso `role="status"`: compartiendo / sin permiso / sin señal; nunca bloquea recogidas ni entregas y no se encola. Se detiene al salir de la pantalla o al terminar la ruta.
- Cliente (plan de ruta, hasta que su pedido se entrega), transportista y plataforma (detalle de ruta): consulta cada 10 s, se pausa con `visibilitychange` y consulta al volver. Texto «Camión: última ubicación hace 8 s»; pasados 2 min añade «· puede haber cambiado». Marcador del camión en el mapa, sin redibujar la ruta.
- [x] **Pruebas**: «Iniciar ruta» inicia y enfoca la primera recogida, sin señal avisa, en curso no aparece; envío cada 10 s, sin lectura no envía, se detiene al salir y al terminar la ruta, sin permiso, sin geolocalización, sin señal, Wake Lock; consulta cada 10 s, pausa con la pestaña oculta, fallo conserva la última; textos de la hora; marcador en el mapa; plan de ruta y detalle de ruta por rol. E2E-45 con ubicación simulada en Playwright.
- [x] **Commit** — `feat(frontend): el conductor comparte su ubicación y el cliente ve la última conocida del camión`
