# Funcionalidades del transportista y del conductor — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar ocho huecos de la operación: ganancia estimada, entrega fallida con devolución, ruta que no salió, campana de notificaciones, evidencia al recoger, días no disponibles, «no puedo hacer esta ruta» y reclamos visibles para el transportista.

**Architecture:** Cada tarea es una rama y un PR, en el orden de abajo, porque casi todas tocan `rutas.consultas.ts` y las pantallas del conductor. Se reutiliza lo que existe: la parada (`ParadaRuta`) para la devolución, `nuevoHorario`/`guardarHoras` para recalcular horas, el flujo de incidencia y reasignación para el rechazo, y la cola sin conexión para las confirmaciones nuevas.

**Tech Stack:** Express + Prisma + zod, React + CSS Modules, PostgreSQL, vitest y Playwright. Sin dependencias nuevas.

**Spec:** la conversación del 2026-12-17, resumida en «Decisiones», más `docs/requerimientos-funcionales.md`. Cada tarea agrega su RF y su fila en `docs/funcionalidades.md`.

## Decisiones

Las marcadas con **(confirmar)** son propuestas que el usuario aún no ha aprobado.

| # | Decisión |
|---|---|
| D1 | **(confirmar)** Una entrega fallida se cobra completa: el camión ya hizo el viaje. La factura no cambia y el transportista cobra su parte. |
| D2 | **(confirmar)** La carga vuelve al origen al final de la misma ruta. No se reprograma; si el cliente quiere otro intento, crea otro pedido. |
| D3 | Los kilómetros de la devolución no cambian el costo ni los precios, igual que hoy con el trasbordo. |
| D4 | Una ruta está **atrasada** si sigue `PROGRAMADA` 60 minutos después de su salida. No se cancela sola. |
| D5 | La foto al recoger es opcional. El conteo de bultos es obligatorio en la pantalla y, si no coincide, también la nota. |
| D6 | Un camión o conductor con una ruta sin completar en esas fechas no se puede marcar no disponible: primero se reasigna la ruta. |
| D7 | Solo se rechaza una ruta `PROGRAMADA`. La `ABIERTA` todavía puede cambiar sola de camión al cerrar. Rechazar no la quita: avisa a la plataforma, que la reasigna. |
| D8 | El transportista responde un reclamo una sola vez y mientras esté abierto. La respuesta la ve la plataforma, no el cliente. |
| D9 | La campana del transportista y del conductor es la misma de los clientes. Sus avisos van en una tabla aparte, una fila por usuario: `notificacion` exige un pedido y se filtra por empresa cliente, y así quien pierde una ruta conserva el aviso. |

## Global Constraints

- `CLAUDE.md`: funciones ≤ 30 líneas, complejidad ≤ 10, ≤ 3 parámetros, sin `any`, cero warnings, cobertura ≥ 80 %, `./scripts/verificar.sh` en verde antes del PR.
- Cambios de BD: `db/init/01_plataforma_logistica_3FN.sql`, `backend/prisma/schema.prisma`, `docs/diccionario-de-datos.md` y un archivo **idempotente** en `db/cambios/`. La fecha del archivo es la del día en que se hace.
- El conductor nunca recibe costos, precios ni ganancias. Un recurso ajeno responde 404.
- Un correo que falla se registra y no deshace la operación.
- Toda confirmación del conductor funciona sin señal: pasa por `enviarOEncolar` y acepta `hechaEn`.
- Las copias y colas guardadas en los teléfonos antes de cada cambio siguen siendo válidas: los campos nuevos son opcionales al leerlos.
- Commits: `tipo(alcance): descripción en minúscula`.

## Review Focus

1. **Todas las entregas de una ruta fallan:** la ruta no se completa hasta la última devolución; entonces se cobra y se liquida una sola vez (Tarea 2).
2. **Entrega fallida sin señal:** el conductor sigue con la próxima parada y ve la devolución al final, antes de sincronizar (Tarea 2).
3. **Confirmación de recogida encolada antes de actualizar la app** (sin conteo de bultos): se acepta (Tarea 4).
4. **Camión marcado no disponible mientras entra un pedido:** ambos pasan por `serializar`; nunca queda una ruta en un camión no disponible (Tarea 5).
5. **La plataforma no encuentra otro camión para una ruta rechazada:** la resuelve con una nota, el transportista la recibe y la ruta sigue siendo suya (Tarea 6).

---

## Task 1: Ganancia estimada antes de completar la ruta (RF-04.8)

**Files:**
- Create: `backend/src/pagos/comision.ts`
- Modify: `backend/src/pagos/liquidaciones.service.ts` (`liquidarRuta`), `backend/src/ruteo/rutas.consultas.ts` (`RutaDTO`, `rutasDTO`), `backend/src/ruteo/rutas.routes.ts` (campos que se borran al conductor)
- Modify: `frontend/src/api/rutas.ts`, `frontend/src/paginas/transportista/DetalleRuta.tsx` (`Resumen`), `frontend/src/paginas/transportista/Ganancias.tsx` (`Metricas`)
- Test: `backend/tests/rutas.test.ts`, `backend/tests/liquidaciones.test.ts`, `frontend/src/paginas/transportista/Rutas.test.tsx`, `frontend/src/paginas/plataforma/Liquidaciones.test.tsx` (ahí se prueba Ganancias)

**Interfaces:**
- Produces: `repartir(bruto: number): { comision: number; neto: number }` en `comision.ts`, única fuente del cálculo. `RutaDTO.netoEstimado?: number | null`: suma de `precioCotizado` de sus pedidos (`resumenesDePedidos`) menos la comisión; `null` si la ruta está `COMPLETADA`, porque ya hay liquidación.

- [ ] **Step 1: Pruebas del backend**

```ts
it("el transportista ve el neto estimado y coincide con la liquidación final", async () => {
  // ruta cerrada con dos pedidos
  const estimado = ruta.netoEstimado;
  // entregar los dos pedidos → ruta COMPLETADA
  expect(liquidacion.neto).toBe(estimado);
  expect(rutaCompletada.netoEstimado).toBeNull();
});
it("el conductor no recibe netoEstimado", () => expect(rutaDelConductor).not.toHaveProperty("netoEstimado"));
```

- [ ] **Step 2:** `cd backend && npx vitest run tests/rutas.test.ts tests/liquidaciones.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `repartir`, usarlo en `liquidarRuta` y en `rutasDTO`, y borrar `netoEstimado` junto a `costoTotal` para `CONDUCTOR`.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5: Pruebas del frontend.** `DetalleRuta` muestra «GANANCIA ESTIMADA» con el monto; con `EN_CONSOLIDACION` agrega «Puede cambiar hasta que la ruta cierre»; con `null` no muestra nada. `Ganancias` muestra «ESTIMADO EN RUTAS ACTIVAS» con la suma de `listarRutas()`, separado de «POR COBRAR (AHORA)».
- [ ] **Step 6:** Implementar; `cd frontend && npm test && npm run lint` → PASS.
- [ ] **Step 7:** RF-04.8, `funcionalidades.md` y commit `feat: ganancia estimada de la ruta para el transportista`.

## Task 2: Entrega fallida y devolución al origen (RF-07.6)

**Flujo:** `EN_TRANSITO` → *no se pudo entregar* → `EN_DEVOLUCION` → *devuelto al origen* → `DEVUELTO`. El intento deja hecha la parada `ENTREGA` y crea una parada `DEVOLUCION` al final de la ruta (`orden` = máximo + 1, `horaEstimada` null). Así `completarSiTermino` funciona sin cambios.

**Files:**
- BD: tabla `intento_entrega`: `id_solicitud_intento` PK y FK, `motivo_intento VARCHAR(20)`, `nota_intento VARCHAR(255) NULL`, `foto_intento VARCHAR(255) NULL`, `fecha_intento TIMESTAMP`, `recibido_devolucion_intento VARCHAR(100) NULL`, `fecha_devolucion_intento TIMESTAMP NULL`. `tipo_parada VARCHAR(10)` ya admite `DEVOLUCION`
- Create: `backend/src/core/pedidos/devolucion.service.ts`, `frontend/src/paginas/conductor/NoEntregado.tsx`, `frontend/src/paginas/conductor/ConfirmarDevolucion.tsx`, `frontend/src/paginas/conductor/CampoFoto.tsx` (`useFoto` y `CampoFoto`, extraídos de `ConfirmarEntrega.tsx`)
- Modify (estados): `backend/src/core/estados.ts`, `panel.service.ts:16`, `pedidos.factura.ts:56`, `seguimiento.ts:36`, `reasignacion.service.ts:40-41,102,121`, `incidencias.service.ts:51,89`, `sucursales.service.ts:5`, `seguimiento-publico.ts`
- Modify (paradas): `insercion.ts:1`, `horario.ts:18`, `reasignacion.service.ts:60`, `rutas.consultas.ts:15,40-41,97-99`
- Modify (API y avisos): `pedidos.routes.ts`, `pedidos.service.ts` (`aDTO`), `notificaciones.service.ts:9`
- Modify (frontend): `api/tipos.ts:89,143`, `api/rutas.ts:5`, `api/operacion.ts`, `lib/colaOffline.ts`, `lib/rutasConCopia.ts`, `lib/mapaRuta.ts:18`, `lib/pasosPedido.ts`, `componentes/Insignia.tsx`, `componentes/ListaParadas.tsx`, `componentes/GraficoPedidos.tsx`, `paginas/conductor/RutaDeHoy.tsx`, `paginas/transportista/DetalleRuta.tsx:65`, `paginas/empresa/{ResumenPedido,Pedidos,PlanDeRuta,DetallePedido}.tsx`, `paginas/publico/{Seguimiento,Terminos}.tsx`, `rutas.tsx`
- Test: `backend/tests/devolucion.test.ts` (nuevo), `operacion.test.ts`, `reasignacion.test.ts`, `colaOffline.test.ts`, `rutasConCopia.test.ts`, `NoEntregado.test.tsx`, `e2e/tests/03-operacion.spec.ts`

**Interfaces:**
- Produces, en `estados.ts`: `EstadoPedido.EN_DEVOLUCION`, `EstadoPedido.DEVUELTO` y `TERMINADOS: string[] = [ENTREGADO, DEVUELTO, CANCELADO]`, que reemplaza las listas sueltas de arriba. En `sucursales.service.ts:5`, que lista los estados en curso, se agrega `EN_DEVOLUCION`. `EN_DEVOLUCION` **no** es terminado: la carga sigue en el camión y cuenta al reasignar.
- `TipoParada = "RECOGIDA" | "ENTREGA" | "DEVOLUCION"`. Una `DEVOLUCION` usa las coordenadas y el contacto de la recogida, no tiene ventana horaria y no suma carga.
- `registrarNoEntrega(u: UsuarioSesion, d: { pedidoId: number; motivo: MotivoNoEntrega; nota?: string; foto?: Buffer }, hora?: Date): Promise<void>` → `POST /pedidos/:id/no-entrega` (multipart).
- `confirmarDevolucion(u: UsuarioSesion, d: { pedidoId: number; recibidoPor: string }, hora?: Date): Promise<void>` → `POST /pedidos/:id/devolucion`.
- `MotivoNoEntrega = "AUSENTE" | "RECHAZADO" | "DIRECCION" | "OTRO"`; con `OTRO` la nota es obligatoria.
- `PedidoDTO.intento: { motivo, nota, en, tieneFoto, devueltoEn, devueltoA } | null`. La foto sale por `GET /pedidos/:id/foto-intento`.
- Notificaciones (correo y campana): `NO_ENTREGADO` y `DEVUELTO`.
- En el frontend, `Pendiente.tipo` suma `"NO_ENTREGA" | "DEVOLUCION"`.

- [ ] **Step 1: Pruebas del backend** (`devolucion.test.ts`)

```ts
it("no entregado: EN_DEVOLUCION, parada de entrega hecha y devolución al final", async () => {
  expect(r.status).toBe(204);
  expect(pedido.estado).toBe("EN_DEVOLUCION");
  expect(ruta.paradas.at(-1)).toMatchObject({ tipo: "DEVOLUCION", pedidoId, completadaEn: null });
  expect(ruta.estado).toBe("EN_CURSO");
});
it("si fallan todas las entregas, se completa, cobra y liquida una vez tras la última devolución", async () => {
  expect(await prisma.liquidacion.count({ where: { rutaId } })).toBe(1);
  expect(factura).toMatchObject({ estado: "PAGADA", total: totalAntes });
});
it("OTRO sin nota → 400; pedido sin recoger → 409; repetir → 409; ruta de otro conductor → 404", …);
it("después de no entregado ya no se puede confirmar la entrega → 409", …);
it("la parada de devolución no duplica la carga de la ruta", () => expect(plan.ocupacion.cargas).toHaveLength(1));
it("al reasignar, un EN_DEVOLUCION cuenta como carga y un DEVUELTO no", …);
it("el enlace de seguimiento vence 24 h después del intento fallido", …);
```

- [ ] **Step 2:** `npx vitest run tests/devolucion.test.ts` → FAIL.
- [ ] **Step 3:** BD, estados y paradas. Después, `npx tsc --noEmit` para que los tipos señalen los usos que falten.
- [ ] **Step 4:** `devolucion.service.ts`, con el mismo patrón que `confirmarEntrega`: `updateMany` condicionado al estado, foto guardada antes de la transacción y borrada si no queda, `completarParada`, avisos tras el commit y `cobrarYLiquidarRuta`. La parada `DEVOLUCION` se crea **antes** de completar la `ENTREGA`; si no, la ruta se completaría sola.
- [ ] **Step 5:** `npx vitest run` completo → PASS. Commit `feat(backend): entrega fallida y devolución al origen`.
- [ ] **Step 6: Pruebas del frontend**

```ts
// rutasConCopia.test.ts
it("una no entrega sin señal deja la entrega hecha y agrega la devolución al final", () => {
  marcarPendiente(7, "NO_ENTREGA", en);
  expect(paradas.at(-1)).toMatchObject({ tipo: "DEVOLUCION", pedidoId: 7, completadaEn: null });
});
```

  Además: la parada de entrega ofrece «No se pudo entregar» debajo de «Confirmar entrega»; `NoEntregado` pide motivo y foto opcional; la parada de devolución muestra la dirección de origen y «Confirmar devolución» (quién recibe); el cliente ve «EN DEVOLUCIÓN» / «DEVUELTO», el motivo y la foto; las paradas muestran «NO ENTREGADA» en vez de «HECHA».
- [ ] **Step 7:** Implementar. En `Terminos.tsx` agregar: «Si el destinatario no está, rechaza la carga o la dirección es incorrecta, la carga vuelve al punto de recogida y el envío se cobra completo».
- [ ] **Step 8:** Caso e2e: recoger → no entregado → devolver → ruta completada y factura pagada. RF-07.6, `funcionalidades.md`, commit `feat(frontend): entrega fallida y devolución`.

## Task 3: Ruta que no salió en su día (RF-05.6)

**Files:**
- BD: `ruta.aviso_atraso_ruta TIMESTAMP NULL`
- Create: `backend/src/ruteo/atrasos.service.ts`, `backend/src/notificaciones/transportista.service.ts`
- Modify: `backend/src/config.ts` (`MINUTOS_ATRASO_RUTA`, 60), `jobs.ts`, `rutas.routes.ts` (`iniciarRuta`), `rutas.consultas.ts`, `core/transportistas/transportistas.service.ts` (`destinatarios` se mueve al archivo nuevo), `notificaciones.service.ts:9`
- Modify: `frontend/src/api/rutas.ts`, `lib/rutaDelConductor.ts`, `componentes/Insignia.tsx` (`estadoRuta`), `paginas/conductor/MisRutas.tsx` (`separar`)
- Test: `backend/tests/atrasos.test.ts` (nuevo), `seguimiento.test.ts`, `rutaDelConductor.test.ts`, `MisRutas.test.tsx`

**Interfaces:**
- Produces: `Aviso = { tipo: TipoAviso; asunto: string; texto: string; rutaId?: number }`, `avisarTransportista(transportistaId: number, aviso: Aviso): Promise<void>` y `avisarConductor(conductorId: number, aviso: Aviso): Promise<void>`. Nunca lanzan. Aquí solo mandan el correo; la Tarea 3b hace que también lleguen a la campana. Las usan las Tareas 6 y 7. `TipoAviso` empieza con `"RUTA_ATRASADA"`.
- `avisarRutasAtrasadas(ahora: Date): Promise<number>`, llamada por `ejecutarJobs`. Avisa **una vez** por ruta al transportista, al conductor, a la plataforma y a los clientes (tipo `RETRASO`).
- `RutaDTO.atrasada?: boolean`.
- Al iniciar una ruta atrasada se recalculan las horas con `nuevoHorario(pedidos, ahora)` y `guardarHoras`, y los clientes reciben la hora nueva.

- [ ] **Step 1: Pruebas del backend**

```ts
it("avisa una sola vez", async () => {
  expect(await avisarRutasAtrasadas(masMinutos(salida, 59))).toBe(0);
  expect(await avisarRutasAtrasadas(masMinutos(salida, 61))).toBe(1);
  expect(await avisarRutasAtrasadas(masMinutos(salida, 62))).toBe(0);
});
it("iniciarla al día siguiente recalcula las horas desde ese momento", () => expect(+parada.horaEstimada).toBeGreaterThanOrEqual(+ahora));
it("iniciar una ruta a tiempo no cambia sus horas", …);
```

- [ ] **Step 2:** Correr → FAIL. Implementar → PASS. Commit del backend.
- [ ] **Step 3: Pruebas del frontend**

```ts
it("sin EN_CURSO, la PROGRAMADA más vieja de un día anterior va antes que la de hoy", () =>
  expect(rutaDelConductor([ayerProgramada, hoyProgramada], hoy)?.id).toBe(ayerProgramada.id));
```

  Además: `MisRutas` muestra junto a la ruta de hoy toda ruta anterior sin completar; `estadoRuta({ atrasada: true })` da «ATRASADA» en tono `peligro`, después de «INCIDENCIA» en prioridad.
- [ ] **Step 4:** Implementar → PASS. RF-05.6, `funcionalidades.md`, commit `feat: aviso y recuperación de rutas atrasadas`.

**Límite aceptado:** si la primera recogida inicia la ruta sin tocar «Iniciar ruta», las horas no se recalculan. La ruta atrasada tampoco reserva el camión en el día nuevo.

## Task 3b: Campana del transportista y del conductor (RF-06.7)

**Qué avisa**

| Tipo | Transportista | Conductor | Correo |
|---|---|---|---|
| `RUTA_ASIGNADA`: la ruta cerró y es suya, o le cambiaron el conductor | Sí, al cerrar | Sí | No |
| `RUTA_QUITADA`: pasó a otro conductor o a otro camión | Solo si cambia de transportista | Sí | Tarea 6, al reasignar |
| `RUTA_ATRASADA` | Sí | Sí | Sí (Tarea 3) |
| `PEDIDO_CANCELADO`: salió un pedido de su ruta ya cerrada | Sí | Sí | No |
| `INCIDENCIA`: el conductor la reportó o la plataforma la resolvió | Sí | Solo al resolverse | No |
| `LIQUIDACION`: pagada o con la transferencia fallida | Sí | No | El de pago ya existe |
| `RECHAZO` y `RECLAMO` | Sí | No | Los agregan las Tareas 6 y 7 |

**Files:**
- BD: tabla `aviso_transportista`: `id_aviso`, `id_usuario_transportista_aviso` FK, `tipo_aviso VARCHAR(30)`, `mensaje_aviso VARCHAR(255)`, `id_ruta_aviso INT NULL` FK, `fecha_aviso TIMESTAMP`, con índice en `(id_usuario_transportista_aviso, fecha_aviso)`; y `usuario_conductor.notificaciones_leidas_hasta TIMESTAMP NULL`
- Modify (backend): `notificaciones/transportista.service.ts`, `notificaciones/bandeja.service.ts`, `bandeja.routes.ts`, `ruteo/cierre.service.ts`, `ruteo/rutas.routes.ts` (`reasignarConductor`), `ruteo/reasignacion.service.ts`, `ruteo/incidencias.service.ts`, `core/pedidos/cancelacion.service.ts`, `pagos/liquidaciones.service.ts`
- Modify (frontend): `api/notificaciones.ts`, `componentes/Campana.tsx`, `componentes/Layout.tsx`
- Test: `backend/tests/bandeja.test.ts`, `frontend/src/componentes/Campana.test.tsx` (el caso «los roles de transporte no la tienen» pasa a ser solo la plataforma)

**Interfaces:**
- `dejarAviso(para: { transportistaId: number } | { conductorId: number }, a: Pick<Aviso, "tipo" | "asunto" | "rutaId">): Promise<void>`: solo campana, nunca lanza. Con `transportistaId` crea una fila por cada `Transportista Admin`. `avisarTransportista` y `avisarConductor` la llaman además de mandar el correo.
- `GET /notificaciones` y `POST /notificaciones/leidas` aceptan también `ADMIN_TRANSPORTISTA` y `CONDUCTOR`; la plataforma sigue en 403. `Notificacion` pasa a `{ id, tipo, mensaje, pedidoId: number | null, rutaId: number | null, enviadaEn }`.
- `enlaceDe(n: Notificacion, rol: Rol): string` en `Campana.tsx`: cliente → su pedido, como hoy; `LIQUIDACION` → `/transportista/ganancias`; `RECLAMO` → `/transportista/reclamos`; `RUTA_QUITADA` → la lista de rutas del rol, porque el detalle ya no es suyo; los demás → el detalle de la ruta.

- [ ] **Step 1: Pruebas del backend**

```ts
it("al cerrar la ruta avisa una vez al admin del transportista y al conductor, no a otro transportista", …);
it("al cambiar el conductor, el nuevo recibe RUTA_ASIGNADA y el anterior RUTA_QUITADA", …);
it("cada usuario marca las suyas: leer una no marca las del otro", () => expect(delConductor.noLeidas).toBe(1));
it("el aviso al conductor no lleva montos", () => expect(aviso.mensaje).not.toMatch(/RD\$/));
it("si guardar el aviso falla, el cierre de la ruta queda hecho", …);
it("los clientes siguen viendo solo las de sus pedidos; la plataforma → 403", …);
```

- [ ] **Step 2:** `npx vitest run tests/bandeja.test.ts` → FAIL. Implementar → PASS. Todos los avisos se dejan **después** del commit de su operación.
- [ ] **Step 3: Pruebas del frontend.** El transportista y el conductor ven la campana con su contador; cada tipo enlaza a donde dice `enlaceDe`; la plataforma no la ve; sin señal, la pantalla del conductor funciona igual y no muestra error. En 360 px no tapa el menú del conductor ni `EstadoCola`.
- [ ] **Step 4:** Implementar, RF-06.7, `funcionalidades.md`, commit `feat: campana de notificaciones para el transportista y el conductor`.

## Task 4: Evidencia al recoger (RF-07.7)

**Files:**
- BD: tabla `confirmacion_recogida`: `id_solicitud_recogida` PK y FK, `bultos_recogida INT`, `nota_recogida VARCHAR(255) NULL`, `foto_recogida VARCHAR(255) NULL`, `fecha_recogida_confirmada TIMESTAMP`
- Create: `frontend/src/paginas/conductor/ConfirmarRecogida.tsx`
- Modify: `operacion.service.ts` (`esquemaRecogida`, `confirmarRecogida`), `pedidos.routes.ts` (multer en `/:id/recogida`, `GET /:id/foto-recogida`), `pedidos.service.ts` (`aDTO`), `api/operacion.ts`, `colaOffline.ts`, `RutaDeHoy.tsx` (`Recoger` pasa a ser un enlace), `ResumenPedido.tsx`, `rutas.tsx`
- Test: `backend/tests/operacion.test.ts`, `ConfirmarRecogida.test.tsx`, `RutaDeHoy.test.tsx`, `colaOffline.test.ts`, los e2e que tocan «Confirmar recogida»

**Interfaces:**
- Consumes: `useFoto` y `CampoFoto` (Tarea 2).
- `confirmarRecogida(u: UsuarioSesion, d: { pedidoId: number; bultos?: number; nota?: string; foto?: Buffer }, ahora?: Date): Promise<void>`. Cambia el segundo parámetro, que hoy es `pedidoId: number`.
- `PedidoDTO.recogida: { bultos: number; nota: string | null; tieneFoto: boolean } | null`.
- Ruta nueva: `/conductor/rutas/:rutaId/paradas/:pedidoId/recogida`.

- [ ] **Step 1: Pruebas del backend**

```ts
it("guarda bultos, nota y foto, y el cliente los ve", () => expect(pedido.recogida).toEqual({ bultos: 3, nota: "falta una caja", tieneFoto: true }));
it("un conteo distinto sin nota → 400 «Explica la diferencia de bultos»", …);
it("sin bultos (cola de una versión anterior) → 204 y recogida null", …);
it("la foto de la recogida de otra empresa → 404", …);
it("si el pedido ya fue recogido → 409 y no queda el archivo de la foto", …);
```

- [ ] **Step 2:** Correr → FAIL. Implementar → PASS. El correo de recogida agrega «Bultos recogidos: 3 de 4» y la nota cuando no coinciden.
- [ ] **Step 3: Pruebas del frontend.** El conteo viene lleno con `p.bultos`; si se cambia, la nota pasa a ser obligatoria; sin señal se encola con foto y conteo; con la ruta `EN_CONSOLIDACION` el enlace sigue sin aparecer.
- [ ] **Step 4:** Implementar, actualizar los e2e, RF-07.7, `funcionalidades.md`, commit `feat: evidencia al recoger`.

## Task 5: Días no disponibles del camión y del conductor (RF-05.7)

**Files:**
- BD: tabla `indisponibilidad`: `id_indisponibilidad`, `placa_indisponibilidad NULL` FK, `id_conductor_indisponibilidad NULL` FK, `desde_indisponibilidad DATE`, `hasta_indisponibilidad DATE NULL` (null = hasta nuevo aviso), `motivo_indisponibilidad VARCHAR(100) NULL`, `CHECK (num_nonnulls(placa_indisponibilidad, id_conductor_indisponibilidad) = 1)`
- Create: `backend/src/core/camiones/indisponibilidad.service.ts` y `.routes.ts`, `frontend/src/api/indisponibilidad.ts`, `frontend/src/paginas/transportista/ModalNoDisponible.tsx`
- Modify: `app.ts`, `camiones.service.ts` (`camionOcupado` y `conductorLibre`), `rutas.routes.ts` (`reasignarConductor`, que pasa a correr dentro de `serializar`), `Flota.tsx`, `Conductores.tsx`
- Test: `backend/tests/indisponibilidad.test.ts` (nuevo), `Flota.test.tsx`, `Conductores.test.tsx`

**Interfaces:**
- `POST /indisponibilidades { placa? | conductorId?, desde, hasta?, motivo? }`, `GET /indisponibilidades` (vigentes y futuras), `DELETE /indisponibilidades/:id`. Todo solo `ADMIN_TRANSPORTISTA` y solo lo suyo.
- `fueraDeServicio(dia: Date): Prisma.IndisponibilidadWhereInput`, usada por las tres consultas de asignación.

- [ ] **Step 1: Pruebas del backend**

```ts
it("un camión no disponible ese día no recibe la ruta; al día siguiente sí", …);
it("un conductor no disponible no se asigna solo ni a mano", () => expect(r.body.error).toBe("El conductor no está disponible ese día"));
it("con una ruta sin completar en esas fechas → 409 y nombra la ruta", () => expect(r.body.error).toContain("R-0001"));
it("sin hasta, queda fuera hasta que se borre", …);
it("un pedido y la indisponibilidad a la vez no dejan una ruta en un camión no disponible", …); // Promise.all; crear pasa por serializar
it("camión de otro transportista → 404; hasta anterior a desde → 400; placa y conductor a la vez → 400", …);
```

- [ ] **Step 2:** Correr → FAIL. Implementar → PASS. Commit del backend.
- [ ] **Step 3: Pruebas del frontend.** Flota y Conductores tienen «Días no disponibles», que abre el modal con la lista, el alta y «Quitar». Hoy no disponible → insignia «NO DISPONIBLE» en tono `neutro`. El error 409 se muestra en el modal.
- [ ] **Step 4:** Implementar, RF-05.7, `funcionalidades.md`, commit `feat: días no disponibles de camiones y conductores`.

## Task 6: «No puedo hacer esta ruta» (RF-05.8)

**Files:**
- BD: tipo de incidencia `Transportista no disponible` en `db/cambios/` (`ON CONFLICT (nombre_tipo_incidencia) DO NOTHING`), el seed, `db/produccion/02_catalogos.sql` y `backend/tests/catalogos.sql`
- Create: `backend/src/ruteo/rechazo.service.ts`, `frontend/src/paginas/transportista/RechazarRuta.tsx`
- Modify: `estados.ts` (`TIPO_RECHAZO`), `rutas.routes.ts`, `rutas.consultas.ts`, `incidencias.service.ts` (`tiposIncidencia`, `resolverIncidencia`), `reasignacion.service.ts` (avisos), `pedidos.service.ts` (`incidenciasDe`), `DetalleRuta.tsx`, `ReportarIncidencia.tsx:97` (`PASOS`)
- Test: `backend/tests/rechazo.test.ts` (nuevo), `reasignacion.test.ts`, `incidencias.test.ts`, `Rutas.test.tsx`

**Interfaces:**
- Consumes: `avisarTransportista`, `avisarConductor` (Tareas 3 y 3b: correo y campana). Agrega el tipo `RECHAZO`; al reasignar usa `RUTA_ASIGNADA` y `RUTA_QUITADA`, sin repetir el aviso que deja la 3b.
- `rechazarRuta(u: UsuarioSesion, d: { rutaId: number; motivo: string }, ahora?: Date): Promise<void>` → `POST /rutas/:id/rechazo { motivo }` (1–500), solo `ADMIN_TRANSPORTISTA`. Crea una incidencia `TIPO_RECHAZO` con `requiereReasignacion: true` sobre el primer pedido de la ruta; la plataforma la atiende en la pantalla que ya existe.
- `RutaDTO.rechazoPendiente?: boolean`.

- [ ] **Step 1: Pruebas del backend**

```ts
it("crea la incidencia, avisa a la plataforma y no a los clientes", …);
it("ABIERTA o EN_CURSO → 409; ya rechazada → 409; ruta ajena → 404; conductor → 403", …);
it("el cliente no ve el rechazo entre las incidencias de su pedido", () => expect(pedido.incidencias).toEqual([]));
it("el conductor no ve el tipo entre los que puede reportar", …);
it("al reasignar se avisa a los dos transportistas y a los dos conductores", …);
it("si la plataforma la resuelve sin reasignar, el transportista recibe la nota y conserva la ruta", …);
```

- [ ] **Step 2:** Correr → FAIL. Implementar → PASS. Los avisos al reasignar valen para **toda** reasignación: así se cumple lo que hoy promete `ReportarIncidencia` y no pasa. Commit del backend.
- [ ] **Step 3: Pruebas del frontend.** `DetalleRuta` del transportista con `PROGRAMADA` muestra «No puedo hacer esta ruta» y pide el motivo. Con `rechazoPendiente`: «Avisaste que no puedes hacerla. Sigue a tu cargo hasta que la plataforma la reasigne», sin el botón. La plataforma no ve el botón.
- [ ] **Step 4:** Implementar, RF-05.8, `funcionalidades.md`, commit `feat: el transportista avisa que no puede hacer una ruta`.

## Task 7: Reclamos visibles para el transportista (RF-02.11)

**Files:**
- BD: `reclamo.respuesta_transportista_reclamo VARCHAR(500) NULL`, `reclamo.fecha_respuesta_reclamo TIMESTAMP NULL`
- Create: `frontend/src/paginas/transportista/ReclamosTransportista.tsx`
- Modify: `reclamos.service.ts`, `reclamos.routes.ts`, `frontend/src/api/reclamos.ts`, `plataforma/Reclamos.tsx` (`Resolver`), `Layout.tsx` (`MENUS`), `rutas.tsx`
- Test: `backend/tests/reclamos.test.ts`, `ReclamosTransportista.test.tsx`, `Reclamos.test.tsx`

**Interfaces:**
- Consumes: `PedidoDTO.recogida` (Tarea 4), `avisarTransportista` (Tareas 3 y 3b). Agrega el tipo `RECLAMO`.
- `GET /reclamos`: plataforma, todos; transportista, los de pedidos cuya ruta va en un camión suyo. Agrega `respuesta: { texto, en } | null`, `recogida` y `entrega` (bultos, nota, `tieneFoto`).
- `PATCH /reclamos/:id/respuesta { texto }`: solo `ADMIN_TRANSPORTISTA`.
- `GET /reclamos/:id/foto/:momento`, con `momento` `recogida` o `entrega`: plataforma y transportista dueño.

- [ ] **Step 1: Pruebas del backend**

```ts
it("el transportista ve solo los reclamos de sus rutas", …);
it("responde una vez; la segunda → 409; un reclamo resuelto → 409; uno ajeno → 404", …);
it("la respuesta no llega al cliente", () => expect(pedido.reclamo).not.toHaveProperty("respuesta"));
it("al abrir un reclamo se avisa por correo al transportista", …);
it("la foto de un reclamo ajeno → 404", …);
```

- [ ] **Step 2:** Correr → FAIL. Implementar → PASS. `respuesta` se agrega en `listarReclamos`, no en `reclamoDTO`, porque ese lo recibe el cliente.
- [ ] **Step 3: Pruebas del frontend.** El menú del transportista tiene «Reclamos»; la lista muestra bultos al recoger y al entregar, fotos, y «Responder» solo en los abiertos sin respuesta. La plataforma ve la respuesta y las dos evidencias antes de resolver.
- [ ] **Step 4:** Implementar, RF-02.11, `funcionalidades.md`, commit `feat: el transportista ve y responde los reclamos de sus rutas`.

---

## Orden y PRs

| PR | Tarea | Depende de |
|---|---|---|
| `feat/ganancia-estimada` | 1 | — |
| `feat/entrega-fallida` | 2 | D1 y D2 confirmadas |
| `feat/rutas-atrasadas` | 3 | — |
| `feat/campana-transportista` | 3b | 3 |
| `feat/evidencia-recogida` | 4 | 2 (`CampoFoto`) |
| `feat/dias-no-disponibles` | 5 | — |
| `feat/rechazar-ruta` | 6 | 3, 3b |
| `feat/reclamos-transportista` | 7 | 3, 3b, 4 |

Un PR a la vez (skill `subir-a-github`). Si falta tiempo antes del 29 de enero, se corta desde el final: 7, luego 6.

## Fuera de este plan

Base o zona del camión, botón «Llegué», foto en la incidencia, varios administradores por transportista, seguro y licencias, y PDF de la liquidación.
