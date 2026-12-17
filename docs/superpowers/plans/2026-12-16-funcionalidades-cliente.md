# Funcionalidades pendientes de la empresa cliente — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar los huecos de la empresa cliente (AC/CL): ventanas de recogida y entrega flexibles, contacto y aviso al destinatario, ahorro acumulado por sucursal, editar pedidos, incidencias y reclamos visibles, facturación (lista, PDF y NCF), notificaciones dentro de la app, seguridad de la cuenta, invitaciones con su estado, sucursales con encargado y estado, y logo de la empresa.

**Architecture:** Cada fase es **una rama y un PR** (`feat/<tema>`), en el orden de abajo: `main` acepta un PR a la vez (skill `subir-a-github`). Se reutiliza lo que ya existe: la tabla `notificacion`, `pdfDeFactura`, `crearInvitado`/`invitarUsuario`, `revocarSesiones`, `guardarImagen`. También `ventanaInicio`/`ventanaFin`.

**Tech Stack:** Express + Prisma + zod (backend, `backend/tests/*.test.ts` con vitest), React + CSS Modules (frontend, pruebas junto al componente), PostgreSQL con cambios idempotentes en `db/cambios/`, Playwright en `e2e/`.

**Spec:** esta conversación (2026-12-16) más `docs/requerimientos-funcionales.md`. Cada fase agrega o cambia su RF ahí y su fila en `docs/funcionalidades.md`, en el mismo PR.

## Global Constraints

- Reglas de `CLAUDE.md`: ESLint ≤ 30 líneas por función, complejidad ≤ 10, ≤ 3 parámetros, sin `any`, cobertura ≥ 80 %, `./scripts/verificar.sh` en verde antes del PR.
- Cambios de BD: se editan `db/init/01_plataforma_logistica_3FN.sql` y `backend/prisma/schema.prisma`, y se agrega `db/cambios/2026-12-XX-<tema>.sql` con `ADD COLUMN IF NOT EXISTS` / `CREATE TABLE IF NOT EXISTS`. Las columnas nuevas de `solicitud` son *nullable* (los pedidos viejos y el seed no las llenan).
- Formatos de `src/lib/formato.ts`: horas `HH:MM` en 24 h, montos `RD$ 1,234.56`.
- La API nunca muestra a un cliente datos de otra empresa (direcciones, precios, notas del conductor).
- Mensajes de commit: `tipo(alcance): descripción en minúscula`.

## Review Focus

1. **Ventanas imposibles**: el cliente pone «entrega hasta 10:00» y «recogida desde 11:00», o ventanas de menos de 1 h. Se rechaza con 400 y un mensaje claro, sin cotizar (prueba en la Tarea 2).
2. **Reasignación de camión que rompe una ventana de entrega**: `nuevoHorario` ahora respeta las ventanas de entrega. Si no se puede cumplir, se reasigna igual y el correo de cambio de camión dice la hora nueva; no se lanza error (prueba en la Tarea 2).
3. **Editar un pedido mientras la ruta cierra** (job de cada minuto): la edición va en `serializar` y con `updateMany` condicionado a `estado = ASIGNADO` y ruta `ABIERTA`. Si la ruta cerró entretanto, responde 409 (prueba en la Tarea 4).
4. **Un enlace de seguimiento reenviado o adivinado**: el token es aleatorio de 32 bytes y se guarda con hash. La página no muestra precio, código de entrega ni otras paradas, y el enlace vence 24 h después de la entrega (prueba en la Tarea 1b).
5. **Usuario INVITADO que pide «olvidé mi contraseña»**: hoy `recuperarClave` ignora a los que no están ACTIVO. Para un INVITADO debe reenviarse la invitación, en vez de fingir que no existe (prueba en la Tarea 9).

---

## Fase 1 — El destinatario

### Task 1a: Contacto de quien recibe

**Files:**
- Modify: `backend/prisma/schema.prisma` (Pedido), `db/init/01_plataforma_logistica_3FN.sql` (`solicitud`), Create: `db/cambios/2026-12-XX-destinatario.sql`
- Modify: `backend/src/core/pedidos/pedidos.service.ts` (`esquemaNuevoPedido`, `datosPedido`, `aDTO`), `backend/src/core/pedidos/pedidos.consultas.ts:124-135` (`ContactoPedido`, `contactosDePedidos`), `backend/src/ruteo/rutas.consultas.ts:81-92`
- Modify: `frontend/src/api/tipos.ts`, `frontend/src/api/rutas.ts:4-10`, `frontend/src/paginas/empresa/NuevoPedido.tsx`, `frontend/src/paginas/conductor/RutaDeHoy.tsx:52-60`, `ConfirmarEntrega.tsx`
- Test: `backend/tests/pedidos-crear.test.ts`, `backend/tests/rutas.test.ts`, `NuevoPedido.test.tsx`, `RutaDeHoy.test.tsx`

**Interfaces:**
- Produces: columnas `destinatario_nombre VARCHAR(100)`, `destinatario_telefono VARCHAR(20)`, `destinatario_correo VARCHAR(120)` en `solicitud`. En zod: `destinatario: { nombre: texto(100), telefono: /^[0-9+\-() ]{7,20}$/, correo?: email }`, obligatorio en pedidos nuevos. `PedidoDTO.destinatario`. En `ContactoPedido.contacto`, para una parada ENTREGA: `{ empresa, sucursal: null, nombre, telefono }` del destinatario. Para una RECOGIDA, el encargado de la sucursal si existe (Tarea 10) y, si no, quien creó el pedido.

- [ ] Prueba: `POST /pedidos` sin `destinatario` → 400. Con él → el DTO lo devuelve.
- [ ] Prueba: la ruta del conductor muestra en la parada ENTREGA el nombre y el teléfono del destinatario, y en la RECOGIDA, la sucursal.
- [ ] Prueba frontend: «Nuevo pedido» tiene la sección «Quién recibe» (nombre y teléfono obligatorios, correo opcional). La parada de entrega muestra un enlace `tel:`.
- [ ] Implementar, correr `npm run lint && npm test` en backend y frontend, y hacer commit: `feat(backend): contacto del destinatario en el pedido` y `feat(frontend): …`.

### Task 1b: Aviso y seguimiento para el destinatario

**Files:**
- Create: `backend/src/core/seguimiento/seguimiento-publico.ts` (servicio y router), `frontend/src/paginas/publico/Seguimiento.tsx`
- Modify: `backend/src/notificaciones/notificaciones.service.ts` (recordatorio de recogida), `frontend/src/rutas.tsx` (ruta pública `/seguimiento/:token`)
- Test: `backend/tests/seguimiento-publico.test.ts`, `Seguimiento.test.tsx`

**Interfaces:**
- Consumes: `destinatario.correo` (Tarea 1a), `guardarCodigo` con un `Proposito` nuevo `"SEGUIMIENTO"` (`backend/src/core/auth/codigos.ts:6`), `enviarSinEsperar`.
- Produces: `GET /seguimiento/:token` → `{ codigo: "PED-0142", estado, empresa, horaEstimadaEntrega, ventanaEntrega, posicion?: {lat,lng,en} }`. Sin precio, sin código de entrega, sin otras paradas. Tiene límite de peticiones por IP, como `/auth`.

- [ ] Prueba: si el pedido tiene `destinatario.correo`, el recordatorio de un día antes también le llega al destinatario, con el código de entrega, la hora estimada y el enlace `/seguimiento/<token>`.
- [ ] Prueba: un token inválido responde 404, y uno vencido (entrega + 24 h) también. La respuesta no tiene `precio`, `codigoEntrega` ni `paradas`.
- [ ] Prueba frontend: la página muestra el estado, la hora y el mapa con el camión mientras el pedido está EN_TRANSITO.
- [ ] Implementar, verificar y hacer commit.

## Fase 2 — Ventanas de recogida y entrega

### Task 2: Cuatro horas opcionales en vez de una hora ± 1.5 h

**Decisión (idea del usuario):** el cliente puede dar `recogidaDesde`, `recogidaHasta`, `entregaDesde` y `entregaHasta`, todas opcionales y en el día de `fechaRecogida`. Lo que deje vacío toma el límite de la jornada: recogida 9:00–17:00 (`franjaSugerida`) y entrega hasta las 22:00 (`HORA_FIN_RUTA`). El formulario recomienda llenar **recogida desde** y **entrega hasta**, y avisa: «Cuantos menos horarios fijes, más fácil es compartir camión y más barato sale».

**Files:**
- Modify: `backend/src/ruteo/horario.ts` (`limites` :15-20, `ventanaGuardada` :66, `ventanasDe` :75), `backend/src/ruteo/consolidacion.service.ts` (`planificar` :204-218, `horarioDe` :103), `backend/src/ruteo/reasignacion.service.ts:63`, `backend/src/core/pedidos/pedidos.consultas.ts:12-21,79` (`DatosRuteoPedido`), `pedidos.service.ts` (esquema, `ventanaDTO`), `backend/src/config.ts`
- Schema/BD: se reutilizan `ventanaInicio`/`ventanaFin` para la recogida y se agregan `entrega_inicio`/`entrega_fin` (Timestamp, nullable) en `solicitud`, más `db/cambios/2026-12-XX-ventanas.sql`
- Frontend: `NuevoPedido.tsx` (:17, :28, :39-43, :85, :144-157, :205), `EvaluacionRutas.tsx` (`MOTIVOS` :11-17), `ResumenPedido.tsx`, `api/tipos.ts`
- Test: `backend/tests/horario.test.ts`, `insercion.test.ts`, `pedidos-crear.test.ts`, `reasignacion.test.ts`, `NuevoPedido.test.tsx`, y el e2e de crear pedido

**Interfaces:**
- Produces: `type Ventanas = { recogida: Ventana; entrega: Ventana | null }`. `DatosRuteoPedido.ventanas: Ventanas` reemplaza a `ventana`. `limites` aplica `ventanas.entrega` a las paradas ENTREGA. `Ventana.hora` deja de existir: `ventanaGuardada` ya no supone una ventana simétrica. En zod: `horario?: { recogidaDesde?, recogidaHasta?, entregaDesde?, entregaHasta? }` en formato `"HH:MM"`, y desaparece `horaRecogida`. `PedidoDTO.ventanaRecogida` y `PedidoDTO.ventanaEntrega` son `{inicio, fin} | null`. Los pedidos viejos se leen con `ventanaInicio`/`ventanaFin` como recogida y sin ventana de entrega.

- [ ] Prueba (`horario.test.ts`): una parada ENTREGA con `entrega.fin = 15:00` y llegada estimada a las 16:00 da `factible = false`. Una entrega que llega antes de `entrega.inicio` espera hasta esa hora.
- [ ] Prueba (`pedidos-crear.test.ts`): sin horarios, el pedido se guarda con recogida 9:00–17:00 y sin ventana de entrega. `recogidaDesde 11:00` con `entregaHasta 10:00` da 400 «La entrega no puede terminar antes de que empiece la recogida». Una ventana de menos de 1 h da 400.
- [ ] Prueba: un pedido sin ventana de entrega se consolida en una ruta donde uno con `entregaHasta` temprano no cabe (motivo `HORARIO`).
- [ ] Prueba (`reasignacion.test.ts`): una reasignación que rompe una ventana de entrega se guarda igual y el correo lleva la hora nueva (Review Focus 2).
- [ ] Prueba frontend: cuatro campos `type="time"` opcionales, con el aviso de flexibilidad. El aviso de «ruta nueva al precio individual» aparece cuando hay al menos un horario puesto.
- [ ] Implementar. Actualizar RF-03.7 en `requerimientos-funcionales.md` (las cuatro horas reemplazan a ± 1.5 h) y RF-05.4. Verificar y hacer commit.

## Fase 3 — Ahorro por sucursal

### Task 3: Ahorro acumulado por sucursal en el panel del AC (RF-02.5)

**Files:** `backend/src/core/panel/panel.service.ts:71` (la fila de cada sucursal suma `ahorroTotal`, con el mismo cálculo que :102: individual menos cotizado, sin cancelados), el tipo `SucursalPanel` en `frontend/src/api/panel.ts`, y `frontend/src/paginas/empresa/PanelEmpresa.tsx:89-107` (columna «Ahorro acumulado» después de «Ahorro de {mes}»). Pruebas en `backend/tests/panel.test.ts` y `PanelEmpresa.test.tsx`.

- [ ] Prueba: con dos sucursales y pedidos en meses distintos, cada fila trae su `ahorroTotal`, la suma de las filas da el `ahorroTotal` de la empresa y los pedidos cancelados no cuentan.
- [ ] Prueba frontend: la tabla «Por sucursal» muestra la columna «Ahorro acumulado» con formato `RD$`, y no cambia al elegir otro mes.
- [ ] Implementar, verificar y hacer commit: `feat(backend): ahorro acumulado por sucursal en el panel`.

## Fase 4 — Editar un pedido

### Task 4: Editar mientras la ruta está abierta

**Decisión:** con el pedido ASIGNADO y la ruta ABIERTA se puede cambiar todo (medidas, bultos, fecha, horarios, direcciones y destinatario). Se vuelve a planificar como si el pedido fuera nuevo y se muestra la cotización nueva antes de confirmar. Con la ruta ya cerrada (PROGRAMADO) solo se pueden cambiar el destinatario y la descripción. Editar no cobra cargo.

**Files:**
- Create: `backend/src/core/pedidos/edicion.service.ts`
- Modify: `pedidos.routes.ts` (`POST /:id/cotizacion-edicion` y `PATCH /:id`), `consolidacion.service.ts` (`planificar` recibe `excluir?: number`, reutilizando `rutaSinPedido`)
- Frontend: Create `paginas/empresa/EditarPedido.tsx`, que reutiliza los campos de `NuevoPedido.tsx` (extraer un componente `FormularioPedido`), más la ruta `/empresa/pedidos/:id/editar` y el botón «Editar» en el detalle
- Test: `backend/tests/edicion.test.ts`, `EditarPedido.test.tsx`

**Interfaces:**
- Consumes: el esquema de las Tareas 1a y 2. `cancelacion.service.ts:prepararRuta/ajustarRuta` como modelo para sacar el pedido de la ruta.
- Produces: `editarPedido(u: UsuarioSesion, id: number, cambios: CambiosPedido, ahora?: Date): Promise<PedidoDTO>`, que corre dentro de `serializar`.

- [ ] Prueba: editar el peso de un pedido ASIGNADO lo puede mover de ruta, se recotiza y los precios de la ruta vieja se recalculan.
- [ ] Prueba: editar las medidas de un pedido PROGRAMADO da 409. Cambiar el destinatario da 200.
- [ ] Prueba: si la ruta se cierra entre la cotización y la confirmación, da 409 (Review Focus 3).
- [ ] Implementar, verificar y hacer commit.

## Fase 5 — Incidencias y reclamos

### Task 5a: Incidencias en el detalle del pedido

**Decisión:** el cliente ve, del pedido y de su ruta, el **tipo**, el estado, la fecha, la hora nueva si cambió y la nota de resolución. **No** ve el `detalle` del conductor, porque puede nombrar a otros clientes.

**Files:** `pedidos.service.ts` (`PedidoDTO.incidencias: { tipo: string; estado: string; creadaEn: string; resueltaEn: string | null; notaResolucion: string | null }[]`), `ResumenPedido.tsx` (un bloque «Incidencias»), y las pruebas `pedidos-consultar.test.ts` y `ResumenPedido`.

- [ ] Prueba: una incidencia de **otro** pedido de la misma ruta aparece, pero sin `detalle`. Una de otra ruta no aparece.
- [ ] Implementar, verificar y hacer commit.

### Task 5b: Reclamo por faltante o daño

**Decisión (confirmar):** el cliente abre un reclamo hasta 72 h después de la entrega. Si el conductor marcó bultos incompletos, el reclamo se abre solo. La plataforma lo resuelve con una nota. No se hacen reembolsos: la pasarela es simulada y el reembolso queda fuera de alcance.

**Files:**
- BD: tabla `reclamo` (`id`, `pedido_id` UNIQUE, `tipo` FALTANTE|DANO|OTRO, `detalle` VARCHAR(500), `estado` ABIERTO|RESUELTO, `creado_en`, `resuelto_en`, `nota_resolucion`, `automatico` BOOLEAN)
- Create: `backend/src/core/reclamos/reclamos.service.ts` + `.routes.ts`. Los clientes usan `POST /pedidos/:id/reclamo`; la plataforma usa `GET /reclamos` y `PATCH /reclamos/:id`
- Modify: `operacion.service.ts` (`guardarEntrega` crea el reclamo automático), el panel de la plataforma («Requiere tu atención» suma los reclamos abiertos), `ResumenPedido.tsx` (el botón «Reportar un problema»)
- Create: `frontend/src/paginas/plataforma/Reclamos.tsx`, más la entrada en `MENUS`
- Test: `backend/tests/reclamos.test.ts`, `Reclamos.test.tsx`

- [ ] Prueba: una entrega con `bultosCompletos=false` crea un reclamo `automatico=true`. Un reclamo a las 73 h da 409. Un segundo reclamo del mismo pedido da 409.
- [ ] Prueba: la plataforma lo resuelve, y el cliente ve la nota en el detalle.
- [ ] Implementar, agregar el RF-02.9, verificar y hacer commit.

## Fase 6 — Facturación

### Task 6a: Recibo de un cancelado sin cargo y descarga del PDF

**Files:** `pedidos.routes.ts` (`GET /:id/factura.pdf`, que reutiliza `facturaDelPedido` y `pdfDeFactura`, siguiendo el patrón de `/:id/foto-entrega` :76), `Recibo.tsx:64,70`, y las pruebas `factura-pdf.test.ts` y `Recibo`.

- [ ] Prueba: `GET /pedidos/:id/factura.pdf` responde `application/pdf` con `Content-Disposition: attachment; filename="Factura REC-0001 PED-0001.pdf"`. Otra empresa recibe 404.
- [ ] Prueba frontend: un pedido CANCELADO sin factura muestra «Cancelado sin cargo: no hay recibo». El botón «Descargar PDF» usa `urlConToken` (`api/cliente.ts`).
- [ ] Implementar, verificar y hacer commit.

### Task 6b: Página de Facturación

**Files:**
- Create: `backend/src/pagos/facturas.routes.ts`, `GET /facturas?estado&desde&hasta`. El AC ve las de toda la empresa y el CL las de su sucursal. Excluye las ANULADA. Se basa en la consulta de `facturasPorCobrar` (`cobros.service.ts:56`) con un `where` por empresa o sucursal
- Create: `frontend/src/paginas/empresa/Facturacion.tsx`, que reutiliza `FiltroEstado`, `Paginacion` y el patrón de `plataforma/Cobros.tsx`. Ruta `/empresa/facturacion` e ítem «Facturación» (icono `Receipt`) en `MENUS` para CLIENTE y ADMIN_CLIENTE
- Test: `backend/tests/facturas.test.ts`, `Facturacion.test.tsx`

**Interfaces:** `FacturaListada = { id, numero, ncf: string | null, pedidoId, sucursal, total, estado, emitidaEn }`. Arriba de la tabla, «Pendiente de pago» y «Pagado este mes».

- [ ] Prueba: el CL no ve las facturas de otra sucursal y otra empresa ve 0 filas. Los filtros por estado y por fecha funcionan.
- [ ] Prueba frontend: cada fila lleva a `/empresa/pedidos/:id/recibo`, y las pestañas muestran su contador.
- [ ] Implementar, verificar y hacer commit.

### Task 6c: NCF (comprobante fiscal)

**Decisión:** NCF de crédito fiscal `B01` + 8 dígitos, porque todos los clientes tienen RNC. La secuencia es simulada; el e-CF real de la DGII queda fuera de alcance y así se documenta.

**Files:**
- BD: `factura.ncf VARCHAR(13) UNIQUE` y la tabla `secuencia_ncf (tipo PK, siguiente INT, hasta INT, vence DATE)`, con la semilla `('B01', 1, 99999999, '2027-12-31')`
- Modify: `backend/src/ruteo/cierre.service.ts` (`datosFactura`, que ahora recibe `tx` y toma el número con `UPDATE … RETURNING`) y sus dos llamadores (el cierre y `cancelacion.service.ts:facturarCargo`). También `rutas.consultas.ts:162`, `Factura.tsx` (Encabezado) y `factura.pdf.ts`
- Test: `backend/tests/factura.test.ts`, `cierre.test.ts`, `cancelacion.test.ts`

- [ ] Prueba: dos facturas emitidas en paralelo reciben NCF distintos y consecutivos (`B0100000001`, `B0100000002`). Una secuencia agotada o vencida da un error registrado, y la factura se emite sin NCF y queda marcada.
- [ ] Prueba: el recibo y el PDF muestran «NCF B0100000001» junto al RNC.
- [ ] Implementar, verificar y hacer commit.

## Fase 7 — Notificaciones dentro de la app

### Task 7: Campana con lo que hoy llega por correo

**Decisión:** se reutiliza la tabla `notificacion`, que ya guarda una fila por cada correo. Lo leído se marca por usuario con una columna nueva `usuario_cliente.notificaciones_leidas_hasta TIMESTAMP`: no leídas = `enviadaEn > leidasHasta`. Se agregan los tipos `CANCELACION`, `COBRO_RECHAZADO` y `RECLAMO_RESUELTO`.

**Files:**
- Create: `backend/src/notificaciones/bandeja.routes.ts`: `GET /notificaciones` (las últimas 30 más `noLeidas`; el CL ve las de los pedidos de su sucursal y el AC las de toda la empresa) y `POST /notificaciones/leidas`
- Modify: `notificaciones.service.ts:8` (`TipoNotificacion`), `cancelacion.service.ts`, `cobros.service.ts` (cobro rechazado), el servicio de reclamos (Tarea 5b)
- Create: `frontend/src/componentes/Campana.tsx` en `Layout.tsx` para los roles de cliente: un contador, una lista desplegable con enlaces al pedido y refresco cada 60 s mientras la pestaña está visible, igual que el panel de la plataforma
- Test: `backend/tests/notificaciones.test.ts`, `Campana.test.tsx`

- [ ] Prueba: un cobro rechazado crea una notificación `COBRO_RECHAZADO`. `POST /notificaciones/leidas` deja `noLeidas = 0` para ese usuario y no para otro de la misma empresa.
- [ ] Prueba: un CL no ve las notificaciones de otra sucursal.
- [ ] Prueba frontend: el contador se muestra, se abre la lista, y al abrirla se marcan como leídas.
- [ ] Implementar, verificar y hacer commit.

## Fase 8 — Seguridad de la cuenta (todos los roles)

### Task 8: «Cerrar las demás sesiones» y actividad de la cuenta

**Decisión (confirmar):** se guarda la IP con el último octeto en 0 (minimización de datos) y el navegador resumido (por ejemplo «Chrome · macOS»). Se conserva 90 días y se borra con el job de limpieza.

**Files:**
- BD: tabla `actividad_cuenta (id, tabla VARCHAR(20), usuario_id INT, tipo VARCHAR(30), en TIMESTAMP, navegador VARCHAR(60), ip VARCHAR(45))` con índice en `(tabla, usuario_id, en)`
- Create: `backend/src/core/auth/actividad.ts`: `registrarActividad(ref: UsuarioRef, tipo: TipoActividad, req: Request): Promise<void>`. Los tipos son `LOGIN`, `LOGIN_FALLIDO`, `CLAVE_CAMBIADA`, `DOS_PASOS_ACTIVADO`, `DOS_PASOS_DESACTIVADO` y `SESIONES_CERRADAS`. Se llama donde hoy está `registrarSeguridad` (`auth.service.ts:74-76`, perfil y recuperación)
- Modify: `perfil.routes.ts`: `GET /perfil/actividad` (las últimas 20) y `POST /perfil/sesiones/cerrar-otras`, que llama a `revocarSesiones` (`usuarios.ts:48`) y a `olvidarDispositivos`, y vuelve a firmar la cookie actual con la versión nueva
- Modify: `frontend/src/paginas/Perfil.tsx` (la sección «Seguridad»)
- Test: `backend/tests/perfil.test.ts`, `auth.test.ts`, `Perfil.test.tsx`

- [ ] Prueba: después de `cerrar-otras`, un token viejo da 401 y la cookie de la respuesta sigue sirviendo.
- [ ] Prueba: un login fallido y uno correcto aparecen en `GET /perfil/actividad` con la IP terminada en `.0`. Un usuario no ve la actividad de otro.
- [ ] Implementar, verificar y hacer commit.

## Fase 9 — Usuarios, sucursales y marca

### Task 9: Estado «INVITACIÓN ENVIADA»

**Files:** `backend/src/core/estados.ts` (`EstadoUsuario.INVITADO`), `backend/src/core/auth/invitacion.ts:14` (crea con INVITADO), `recuperacion.service.ts` (`restablecerClave` :53 pasa de INVITADO a ACTIVO; `recuperarClave` :37 reenvía la invitación a un INVITADO), `operadores.service.ts:40` (`cambiarOperador` no activa a un INVITADO), `operadores.routes.ts` (`POST /:id/invitacion`, que reenvía), `conductores.service.ts:25` (le aplica lo mismo, porque comparte `crearInvitado`), `frontend/src/componentes/Insignia.tsx:11` (`estadoUsuario(estado: string)` con «INVITACIÓN ENVIADA»), `Usuarios.tsx` y `Conductores.tsx` (botón «Reenviar invitación»). Pruebas en `usuarios.test.ts`, `recuperacion.test.ts`, `Usuarios.test.tsx`.

- [ ] Prueba: un invitado no puede iniciar sesión. Después de usar el enlace queda ACTIVO y entra.
- [ ] Prueba: `recuperarClave` con el correo de un INVITADO manda una invitación nueva y anula la anterior (Review Focus 5).
- [ ] Prueba: reenviar la invitación a un usuario ACTIVO da 409.
- [ ] Implementar, verificar y hacer commit.

### Task 10: Encargado y estado de la sucursal

**Decisión:** el encargado es un usuario ACTIVO de esa sucursal, y su teléfono es el contacto de recogida que ve el conductor (Tarea 1a). Una sucursal se puede desactivar si no es la principal, no tiene usuarios ACTIVO o INVITADO y sus usuarios no tienen pedidos ASIGNADO, PROGRAMADO o EN_TRANSITO. Si no se cumple, responde 409 y dice qué falta. Una sucursal inactiva no se puede asignar a usuarios.

**Files:** BD `sucursal.encargado_id INT NULL REFERENCES usuario_cliente`, `estados.ts` (`EstadoSucursal.INACTIVA`), `sucursales.routes.ts` (:13 esquema con `encargadoId?`, más `PATCH /:id/estado`), `operadores.service.ts:23` (`exigirSucursal` rechaza las inactivas), `pedidos.consultas.ts` (contacto de recogida), `Sucursales.tsx` (columnas Encargado y Estado, y la acción Desactivar/Activar con `Confirmar`). Pruebas en `sucursales.test.ts` y `Sucursales.test.tsx`.

- [ ] Prueba: desactivar la principal da 409. Con un pedido PROGRAMADO, 409 «Tiene 1 pedido en curso». Sin usuarios ni pedidos, 200.
- [ ] Prueba: un encargado de otra sucursal da 400.
- [ ] Implementar, verificar y hacer commit.

### Task 11: Logo de la empresa

**Files:** BD `cliente.logo VARCHAR(60) NULL`, `backend/src/lib/archivos.ts` (`guardarImagen(buf, maxBytes = MAX_BYTES_FOTO)`), `perfil.routes.ts` (`PUT /perfil/logo` solo para el AC con multer, como `pedidos.routes.ts:93` y 1 MB máximo; `GET /perfil/logo`; `DELETE /perfil/logo` borra el archivo anterior con `borrarImagen`), `Perfil.tsx` (sección «Organización»), `Layout.tsx:70` (`PieUsuario` muestra el logo si existe) y `Factura.tsx` (`Partes`). Pruebas en `perfil.test.ts` y `Perfil.test.tsx`.

- [ ] Prueba: un PNG de 1.2 MB da 400 y un GIF da 400. Subir otro logo borra el archivo anterior. Un CL recibe 403 en el PUT y puede hacer el GET.
- [ ] Implementar, verificar y hacer commit.

---

## Fuera de alcance (decisión del usuario, 2026-12-16)

- **Tipo de carga** (frágil, refrigerada, peligrosa): se descarta porque separar cargas incompatibles dificulta juntar pedidos en una ruta. Se mantiene la descripción libre. Se anota en «Fuera de alcance» de `funcionalidades.md` en el PR de la Fase 3.

## Orden de ejecución y PRs

| PR | Tareas | Depende de |
|---|---|---|
| `feat/destinatario` | 1a, 1b | — |
| `feat/ventanas-horarias` | 2 | 1a (esquema del pedido) |
| `feat/ahorro-por-sucursal` | 3 | — |
| `feat/editar-pedido` | 4 | 1a, 2 |
| `feat/incidencias-reclamos-cliente` | 5a, 5b | — |
| `feat/facturacion-cliente` | 6a, 6b, 6c | — |
| `feat/notificaciones-app` | 7 | 5b, 6 |
| `feat/seguridad-cuenta` | 8 | — |
| `feat/usuarios-sucursales` | 9, 10, 11 | 1a (contacto de recogida) |

Cada PR sigue `CLAUDE.md`: rebase sobre `main`, `./scripts/verificar.sh`, `gh pr create --fill` con auto-merge y `gh pr checks --watch`. Se actualizan `funcionalidades.md` y `requerimientos-funcionales.md` en el mismo PR.
