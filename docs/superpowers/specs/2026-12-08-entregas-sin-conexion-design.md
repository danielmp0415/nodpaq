# Recogidas y entregas sin conexión (conductor)

## Por qué

El conductor recorre zonas sin cobertura. Hoy, sin señal, no puede confirmar una recogida o entrega y, si el navegador recarga la pestaña, la app ni siquiera abre. Queremos que pueda seguir su ruta: la confirmación se guarda en el teléfono y se envía sola al volver la señal; el código de entrega se valida entonces.

## Objetivos

- La app del conductor abre sin señal (si ya la abrió antes en ese teléfono) y muestra su última ruta conocida.
- Confirmar **recogida** y **entrega** sin señal: queda en una cola del teléfono y se envía sola al reconectar o al abrir la app.
- Se registra la **hora real** de la confirmación (la del teléfono), no la de sincronización: en la parada, en la entrega y en el correo al cliente.
- El conductor ve cuántas confirmaciones están pendientes de enviar y se entera si alguna falló.

## No objetivos

- Reportar incidencias, ver fotos o usar otras pantallas sin señal.
- Envío con la app cerrada (Background Sync): solo existe en Chrome Android.
- Modo sin conexión para otros roles.

## Anti-objetivos (sería un fracaso aunque "funcione")

- Perder una entrega en silencio (se borra de la cola sin que el conductor lo sepa).
- Registrar una entrega dos veces o cobrar dos veces.
- Que un conductor pueda fechar entregas a su antojo (más allá del margen acordado).
- Que la cola de un conductor la envíe otro usuario que entre en el mismo teléfono.

## Restricciones

- Sin dependencias nuevas (CLAUDE.md). React 19 + Vite; backend Express 5 + Prisma.
- El API está en otro origen (`VITE_API_URL`, puerto 3000): el service worker solo cachea la app (mismo origen).
- La sesión dura 8 h (`expiresIn: "8h"`); el margen sin conexión es de 12 h, así que la cola debe sobrevivir a una sesión vencida.
- El código de entrega tiene 5 intentos por pedido cada 15 min (en memoria del backend).
- ESLint del proyecto (funciones ≤ 30 líneas, etc.) y cobertura ≥ 80 %.

## Enfoques considerados

- **A. Service worker propio + cola en IndexedDB, sin dependencias** — **elegido** por el equipo: cumple todo sin librerías; el código de cache es nuestro (~40 líneas).
- B. `vite-plugin-pwa` (Workbox): más robusto con cache y versiones, pero dependencia nueva y su ventaja extra (envío en segundo plano) solo aplica a Chrome Android.
- C. Solo la cola, sin service worker: descartado; si el navegador recarga sin señal la app no abre.

## Decisiones del equipo

- Encolar y validar el código al reconectar (si es incorrecto, el conductor debe volver).
- Hora registrada = hora real del teléfono, validada por el backend.
- Enfoque A.

## Diseño

### Backend

- `POST /pedidos/:id/recogida` y `POST /pedidos/:id/entrega` aceptan un campo opcional `hechaEn` (ISO 8601). Si viene, se usa como `ahora` en `confirmarRecogida` / `confirmarEntrega` (ya reciben `ahora`): llega a `parada.horaReal`, `entrega.confirmadaEn`, la foto, el cierre de la ruta y el texto del correo.
- Validación de `hechaEn` (400 si falla):
  - no más de **2 min en el futuro** respecto al servidor (relojes desfasados);
  - no más de **12 h** en el pasado;
  - en la entrega, no antes de la `horaReal` de la recogida de ese pedido.
- Sin `hechaEn`, todo sigue como hoy (hora del servidor). Solo las confirmaciones que pasan por la cola mandan `hechaEn`; el flujo en línea no, para que un teléfono con el reloj adelantado no impida confirmar con señal.
- La recogida hoy no tiene cuerpo: pasa a aceptar `{ hechaEn? }` opcional.

### Frontend: app disponible sin señal

- `frontend/public/sw.js` (service worker propio), registrado en `main.tsx` solo en producción (`import.meta.env.PROD`):
  - navegación (`mode: "navigate"`): red primero; sin red, `index.html` de la cache;
  - `/assets/*` (con hash): cache primero;
  - al instalar cachea `/` (index.html); los assets se cachean al pedirse;
  - versión de cache por build; al activar borra las caches viejas.
- `nginx.conf`: `sw.js` con `Cache-Control: no-cache` para que una versión nueva se detecte.
- La lista de rutas del conductor (`listarRutas`) se guarda en `localStorage` en cada carga exitosa; si falla por red, las pantallas del conductor usan la copia guardada y muestran "Sin conexión: datos de las HH:MM".

### Frontend: cola de confirmaciones

- Módulo `src/lib/colaOffline.ts` sobre IndexedDB (API nativa, sin librería): cada elemento = `{ id, usuarioId, tipo: "RECOGIDA" | "ENTREGA", pedidoId, rutaId, cuerpo, hechaEn, intentos }`. La foto (data URL reducida, ~1 MB) va dentro de `cuerpo`.
- Al confirmar: si el envío falla **por red** (fetch rechaza / sin `navigator.onLine`), se encola y se muestra "Guardada sin conexión: se enviará al volver la señal". La parada se marca localmente como "pendiente de enviar" en la copia de la ruta para que el conductor siga a la siguiente.
- Sincronización: al evento `online`, al abrir la app con sesión y cada 60 s mientras haya pendientes. Se envía en orden (recogida antes que su entrega), uno a la vez, solo los del `usuarioId` con sesión.
- Respuestas al sincronizar:
  - 2xx → se quita de la cola.
  - 409 ("ya fue recogido" / "no está en tránsito") → se quita: ya estaba registrada (p. ej. se perdió la respuesta de un envío anterior).
  - 422 (código incorrecto) o 400 (hora fuera de margen) → se quita y se guarda un **aviso persistente** con la parada y el motivo ("PED-0148 · Distribuidora Ozama: código incorrecto, vuelve a confirmar"), visible hasta que el conductor lo cierre.
  - 429 → se deja en cola y se reintenta luego.
  - 401 → se detiene; la cola queda guardada y se reanuda cuando entra el mismo conductor.
  - error de red / 5xx → se deja en cola.
- Indicador en el layout del conductor: "N confirmaciones pendientes de enviar" (y estado sin conexión).
- Cerrar sesión no borra la cola; si entra otro usuario, no ve ni envía la cola ajena.

### Pruebas

- Backend: `hechaEn` aceptado y usado (horaReal, confirmadaEn, correo); rechazos por futuro, > 12 h y antes de la recogida; sin `hechaEn` igual que hoy.
- Frontend (vitest): cola (encolar, orden, cada código de respuesta, usuario distinto, 401), copia de rutas sin red, indicador y aviso. IndexedDB en jsdom: `fake-indexeddb` sería dependencia nueva; en su lugar la cola tiene una interfaz de almacenamiento pequeña con implementación en memoria para los tests.
- E2E (Playwright): `context.setOffline(true)`, confirmar entrega, volver en línea y comprobar que el pedido queda ENTREGADO con la hora del toque. Los e2e corren contra el servidor de desarrollo, donde el service worker no se registra: la apertura sin señal se prueba a mano con el build de producción (`docker-compose.prod.yml`).

## A criterio del constructor

- Nombres exactos de módulos y textos de UI (español, tono de la app).
- Estructura interna del service worker dentro de lo descrito.
- Cómo marcar visualmente la parada "pendiente de enviar".
