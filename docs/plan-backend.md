# Backend Carga Compartida B2B — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir la API REST del prototipo: cinco roles con autenticación en dos pasos por correo, sucursales, pedidos, consolidación por inserción más barata, pricing ton-km congelado, cierre de rutas con horarios, facturas, recogidas, entregas e incidencias del conductor, reasignación de camión por incidencia, aprobación de transportistas, paneles con ahorro y notificaciones por correo.

**Architecture:** Monolito modular Express 5 + Prisma sobre una única BD PostgreSQL. Dos módulos con frontera de código: `src/core/` (Empresas, Sucursales, Usuarios, Transportistas, Camiones, Pedidos, Entregas) y `src/ruteo/` (Rutas, Paradas, Facturas, Incidencias, Google Maps, pricing). `src/admin/` solo monta rutas del administrador de plataforma que llaman a servicios de los dos módulos. Un módulo solo lee/escribe las tablas del otro llamando a las funciones exportadas por su `*.consultas.ts` / `*.service.ts` (RNF-05). Los algoritmos (inserción, pricing) son funciones puras con pruebas unitarias; los endpoints tienen pruebas de integración contra una BD de pruebas.

**Tech Stack:** Node 22, TypeScript (strict, ESM `NodeNext`), Express 5, Prisma 6, PostgreSQL 16, zod, bcryptjs, jsonwebtoken, nodemailer, Vitest + supertest. Google Maps **Routes API** (`computeRouteMatrix`).

**Spec:** `docs/superpowers/specs/2026-09-23-carga-compartida-b2b-design.md` + `docs/requerimientos-funcionales.md` + `docs/requerimientos-no-funcionales.md`.

**Directorio de código:** `/Users/danielmartinez/Documents/proyecto-de-grado-prototipo/desarrollo` (repo propio, remoto GitHub). Todas las rutas de este plan son relativas a `desarrollo/backend/` salvo que digan otra cosa. Antes de la Tarea 1: `git checkout -b feat/backend`.

> **Nota sobre Figma:** el archivo `TQ9yKuC1p2ihW8lOYngzdK` ya tiene pantallas para los cinco roles (revisadas el 2026-11-24). El plan del frontend mapea cada tarea a sus frames y lista lo que de Figma **no** se implementa; este plan solo expone lo que esas pantallas necesitan.

> **Nota sobre la BD:** el esquema es el del usuario: diagrama Lucid "Plataforma Digital de Optimización Logística", hoja **3FN** (manda el diagrama) y su script `desarrollo/backend/plataforma_logistica_3FN.sql`. El código usa nombres de dominio (`Pedido`, `Camion`, …) y Prisma los mapea a las tablas reales con `@@map`/`@map`. La sección **"Adaptación al esquema 3FN"** (abajo) **manda sobre cualquier tarea** que diga otra cosa.

## Adaptación al esquema 3FN (revisado el 2026-11-25)

**Correspondencia de nombres** (modelo Prisma → tabla):

| Modelo | Tabla | Notas |
|---|---|---|
| `TipoUsuario` | `tipo_usuario` | 1 Administrador → `ADMIN_PLATAFORMA`; 2 Cliente Administrador → `ADMIN_CLIENTE`; 3 Cliente Operador → `CLIENTE`; 4 Transportista Admin → `ADMIN_TRANSPORTISTA`; 5 Conductor → `CONDUCTOR` (`rolDeTipo(nombre)` en `src/core/auth/roles.ts`) |
| `Empresa` | `cliente` | `nombre` = `razon_social_cliente`, `rnc`, `contacto`, `correo` |
| `Sucursal` | `sucursal` | `provincia`, `municipio`, `direccion` = `direccion_recogida_sucursal`, `lat`/`lng`, `esPrincipal`, `estado` |
| `Transportista` | `transportista` | `nombre` = `razon_social_transportista`, `rnc`, `contacto`, `correo`, `provincia`, `direccion`, `estado` (PENDIENTE/APROBADO/RECHAZADO) |
| `Conductor` | `conductor` | `nombre`, `cedula`, `licencia` |
| `Camion` | `vehiculo` | **id = `placa_vehiculo` (texto)**, capacidades, `costoPorKm` = `costo_km_vehiculo` (nueva) |
| `UsuarioCliente` / `UsuarioTransportista` / `UsuarioAdmin` | `usuario_cliente` / `usuario_conductor` / `usuario_admin` | tres tablas de usuario; `UsuarioTransportista.conductorId` enlaza al conductor |
| `Ruta` | `ruta` | `camionPlaca`, `conductorId`, provincias, `fechaSalida`, `llegadaEstimada`, `llegadaReal`, ocupación, tarifas, `distanciaTotalKm`, `costoTotal`, `estado` |
| `Pedido` | `solicitud` | `creadoPorId` = `id_usuario_cliente_solicitud`, origen/destino con provincia, fechas, carga, `bultos`, `distanciaCompartidaKm`, `precioCotizado`, `precioIndividual` (nueva), `estado` |
| `ParadaRuta` | `parada` | PK (`pedidoId`, `tipo`); la ruta se llega por `solicitud.id_ruta_solicitud`; `horaReal` = parada hecha |
| `Entrega` / `FotoEntrega` | `confirmacion_entrega` / `foto_entrega` | |
| `Notificacion` | `notificacion` | reemplaza `notificadoEn`: tipo `RECORDATORIO_RECOGIDA`, `RECOGIDA`, `ENTREGA`, `INCIDENCIA`, `CAMBIO_CAMION` |
| `Factura` | `factura` | se crea **al cerrar la ruta**: `subtotal` = precio cotizado, `itbis` = subtotal × `ITBIS` (env, 0.18), `total`, estado `EMITIDA` |
| `Incidencia` / `TipoIncidencia` | `incidencia` / `tipo_incidencia` | catálogo del usuario (Retraso, Avería del vehículo, Carga dañada, Dirección incorrecta, Destinatario ausente) |
| `Codigo` | `codigo_verificacion` | propósitos `LOGIN_2FA`, `RECUPERAR_CLAVE`, `DISPOSITIVO` |
| — | `pago`, `liquidacion` | se crean pero el prototipo no las usa |

**Decisiones que cambian el plan:**
1. **Usuarios en tres tablas.** El login busca el correo en `usuario_cliente`, `usuario_conductor` y `usuario_admin` (una consulta por tabla, en paralelo); el registro rechaza un correo que ya exista en cualquiera de las tres. `usuario_*` (nombre de usuario, único) = el correo. Estado `INACTIVO` → 401 igual que credenciales malas. `UsuarioSesion = { id, tabla: "cliente" | "transportista" | "admin", rol, clienteId, sucursalId, transportistaId, conductorId }`.
2. **Sucursal del pedido = la del usuario que lo crea.** El Cliente Administrador también tiene sucursal (la principal), así que `POST /pedidos` **no** lleva `sucursalId`. `filtroPedidos`: AP `{}`; AC `{ creadoPor: { clienteId } }`; CL `{ creadoPor: { sucursalId } }`. El origen del formulario viene precargado con la dirección de la sucursal y se puede cambiar.
3. **Conductor por ruta, no por camión.** Al crear una ruta, el sistema elige el camión (como antes) y un **conductor libre** de ese transportista (sin otra ruta ese día); si el transportista no tiene conductor libre, se prueba el siguiente camión. El admin del transportista lo puede cambiar con `PATCH /rutas/:id { conductorId }` mientras la ruta no esté en curso. Se elimina `conductorId` de `Camion`. El conductor ve las rutas con su `conductorId` (vía `usuario_conductor.id_conductor_transportista`).
4. **Precio (RF-04.1/04.2) con lo que hay en el diagrama:** `costo_total_ruta` = `distancia_km_ruta` × `costo_km_vehiculo`; el pedido guarda `precio_cotizado_solicitud` y `precio_individual_solicitud` (km directo × costo/km, para el ahorro); `distancia_compartida_km_solicitud` = km que el pedido viaja dentro de la ruta (para ton-km). `tarifa_kg_ruta` y `tarifa_m3_ruta` (obligatorias en el diagrama) se guardan como costo total ÷ peso y ÷ volumen ocupados, a modo informativo. La participación y el ton-km del recibo se calculan al leer con esos datos.
5. **Código de entrega sin columna:** `codigoEntrega(pedidoId) = HMAC-SHA256(CODIGO_ENTREGA_SECRET, pedidoId)` reducido a 6 dígitos; se recalcula para mostrarlo al cliente y para validarlo al entregar (`src/lib/codigoEntrega.ts`, con prueba). `shortcut: el código no se puede cambiar por pedido; si hace falta, guardarlo en codigo_verificacion`.
6. **Estados guardados** (VARCHAR): solicitud `ASIGNADO` → `PROGRAMADO` → `EN_TRANSITO` → `ENTREGADO`; ruta `ABIERTA` → `PROGRAMADA` (al cerrar) → `EN_CURSO` (primera parada hecha) → `COMPLETADA` (todas); se actualizan en la misma transacción que la parada. `estadoOperativo` del DTO = `estado_ruta` (ABIERTA → EN_CONSOLIDACION). Incidencia `ABIERTA` → `EN_PROCESO` (reasignada) → `RESUELTA`.
7. **Incidencia ligada a un pedido:** la "parada afectada" es **obligatoria** (por defecto, la parada actual); la ruta y el conductor se deducen de `solicitud → ruta → conductor`. El reporte de un conductor deja `id_admin_incidencia` vacío; al resolver se llenan el admin, `fecha_resolucion` y `nota_resolucion`.
8. **Códigos y dispositivos:** todo en `codigo_verificacion` con hash `sha256`, `fecha_expiracion`, `fecha_uso` (un solo uso / revocado) e `intentos_codigo`. "Recordar dispositivo" = propósito `DISPOSITIVO`, 30 días. Recuperar contraseña = propósito `RECUPERAR_CLAVE`, 1 h (el token del enlace se guarda como hash).
9. **Horas de parada:** `hora_estimada_parada` admite vacío hasta que la ruta cierra (cambio aprobado por el usuario). `fecha_llegada_estimada_ruta` (obligatoria) se recalcula en cada inserción con la misma regla de horas.
10. **Campos obligatorios del diagrama que la UI no pide:** `fecha_entrega_requerida_solicitud` = fecha de recogida; provincias de origen y destino salen de Places (`administrative_area_level_1`) o de las zonas de demo; `origen/destino_provincia_ruta` = provincia de la primera recogida y de la última entrega.
11. **Ids:** las placas son texto (`/camiones/:placa`); el resto, enteros.

**Columnas:** el script `plataforma_logistica_3FN.sql` ya fue corregido (2026-11-25) para coincidir con el diagrama 3FN: tiene las columnas del diagrama que le faltaban, las dos nuevas (`vehiculo.costo_km_vehiculo`, `solicitud.precio_individual_solicitud`, a agregar también al diagrama), `hora_estimada_parada` admite NULL y hay índices para las consultas del backend. `precio_cotizado_solicitud` admite NULL solo para solicitudes sin ruta (como la #8 del seed del usuario, en estado `PENDIENTE`); la app siempre lo llena al asignar.

## Roles

Cada usuario tiene **un** rol y pertenece a lo sumo a una organización.

| Rol | Pertenece a | Puede |
|---|---|---|
| `ADMIN_PLATAFORMA` | ninguna (equipo del proyecto) | aprobar/rechazar transportistas; ver todos los pedidos, rutas e incidencias; resolver incidencias y pasar la ruta a otro camión; ver el panel de la plataforma |
| `ADMIN_TRANSPORTISTA` | `Transportista` | gestionar camiones (flota), asignar conductores a camiones, ver todas las rutas de su flota con costos |
| `CONDUCTOR` | `Transportista` | ver solo las rutas del camión que tiene asignado (paradas, carga y contactos, **sin** costos); confirmar recogidas y entregas (código, quién recibió, bultos, nota y foto opcional); reportar incidencias |
| `ADMIN_CLIENTE` | `Empresa` | ver todo lo de su empresa (todas las sucursales); gestionar sucursales y datos de la empresa; crear pedidos para cualquier sucursal; ver el ahorro |
| `CLIENTE` | `Empresa` + una `Sucursal` | crear y ver solo los pedidos de su sucursal (estado, plan de ruta, recibo, ahorro) |

Altas: `ADMIN_CLIENTE` y `ADMIN_TRANSPORTISTA` se registran desde pantalla (crean la organización). `CLIENTE`, `CONDUCTOR` y `ADMIN_PLATAFORMA` **no tienen interfaz de alta**: se crean con SQL (plantilla en la Tarea 17). El transportista nuevo queda `PENDIENTE`: puede entrar y registrar su flota, pero sus camiones no se usan para consolidar hasta que un `ADMIN_PLATAFORMA` lo aprueba.

## Correos

Todos pasan por `enviarCorreo` (Tarea 4); un fallo de SMTP se registra en log y nunca deja datos a medio guardar.

| Correo | Para | Cuándo | Tarea |
|---|---|---|---|
| Código de verificación (6 dígitos, vence en 10 min) | el usuario | login con dos pasos activo, o "reenviar código" | 4 |
| Enlace de recuperación (vence en 1 h) | el usuario | `POST /auth/recuperar` | 4 |
| Transportista aprobado / rechazado | admins del transportista | el admin de plataforma decide | 13 |
| Recordatorio de recogida con hora estimada y **código de entrega** | quien creó el pedido | el día anterior, ruta cerrada | 12 |
| Recogimos tu pedido (va en camino) con el código de entrega | quien creó el pedido | el conductor confirma la recogida | 14 |
| Pedido entregado: hora, quién recibió, bultos completos o no, nota y foto (adjunta si hay) | quien creó el pedido | el conductor confirma la entrega | 14 |
| Incidencia en tu ruta | admins de plataforma + quien creó cada pedido aún no entregado de la ruta | el conductor reporta una incidencia | 14 |
| Cambio de camión con nueva hora estimada | quien creó cada pedido aún no entregado | el admin de plataforma reasigna | 15 |

**Ejecución elegida:** superpowers:subagent-driven-development (pendiente de arrancar; no ejecutar hasta que el usuario lo indique).

## Global Constraints

- Imports relativos con extensión `.js` (ESM `NodeNext`): `import { prisma } from "../db.js"`.
- Nada de `any`; funciones ≤ 30 líneas; toda operación async con manejo de error (estándares de `Documents/CLAUDE.md`).
- Express 5 propaga errores de handlers async: no usar wrappers `asyncHandler`.
- Toda entrada HTTP se valida con zod en la ruta. Errores de negocio: `throw new AppError(status, mensaje)`.
- Formato de error JSON: `{ "error": string, "detalles"?: unknown }`.
- Nombres de dominio en español (como el spec): `Empresa`, `Sucursal`, `Pedido`, `Ruta`, `ParadaRuta`, `Factura`, `Camion`, `Incidencia`. Roles en mayúsculas como en el enum (`ADMIN_CLIENTE`, …).
- Contraseñas con bcrypt (cost 10); login < 2 s (RNF-01).
- Fechas de recogida: string `YYYY-MM-DD` en la API, `@db.Date` en BD. Horas locales con `TZ=America/Santo_Domingo` (la demo es en República Dominicana: montos en RD$, identificador fiscal RNC, formato `es-DO`). Convertir siempre con `src/lib/fechas.ts`, nunca con `new Date("YYYY-MM-DD")` suelto.
- Dinero: `Decimal(12,2)` en BD, `number` redondeado a 2 decimales en la API.
- La API de Google Maps solo se llama desde el backend con `GOOGLE_MAPS_API_KEY`. Si la variable está vacía se usa el proveedor haversine (útil para quien no tenga clave y para las pruebas).
- Pruebas: `docker compose exec backend npm test` (BD `${POSTGRES_DB}_test`, creada desde `db/init/01_…sql`; nunca la de desarrollo).
- Parámetros de ruteo por variables de entorno con estos valores por defecto: `MAX_DESVIO_KM=30`, `UMBRAL_CIERRE_CAPACIDAD=0.9`, `HORA_CORTE=18`, `HORA_SALIDA=7`, `MINUTOS_POR_PARADA=20`, `MINUTOS_TRASBORDO=60`, `ITBIS=0.18`, `CODIGO_ENTREGA_SECRET` (obligatoria).

## Review Focus

1. **Dos pedidos simultáneos para la misma ruta** — ambos caben solos pero no juntos: ninguna ruta debe superar la capacidad del camión. (Prueba en Tarea 9: `Promise.all` de dos pedidos.)
2. **Google Maps falla o expira** al crear un pedido — respuesta 502 y **ningún** pedido/ruta a medio guardar. (Prueba en Tarea 9 con proveedor que lanza.)
3. **Fecha de recogida en el pasado o después del corte** (`HORA_CORTE` del día anterior) — 422, no se crea una ruta que ya debió cerrar. Incluye el desfase UTC de `@db.Date`. (Pruebas en Tareas 9 y 11.)
4. **Una empresa consulta el pedido, ruta o factura de otra** — 404, y el plan de ruta no expone direcciones de pedidos ajenos. (Pruebas en Tareas 10 y 11.)
5. **SMTP caído** al notificar — se registra en log, la ruta sigue cerrada y el correo se reintenta en la siguiente ejecución. (Prueba en Tarea 12.)
6. **Un `CLIENTE` consulta un pedido de otra sucursal de su misma empresa** — 404 (no 403, para no revelar que existe). Todo filtro de pedidos sale de `filtroPedidos(usuario)`, nunca de un `where` armado a mano. (Pruebas en Tarea 10.)
7. **Fuerza bruta del código de dos pasos** — a los 5 intentos fallidos el código se invalida y hay que pedir otro; el código se guarda como hash y se compara en tiempo constante. (Prueba en Tarea 4.)
8. **Un conductor confirma la entrega de un pedido que no va en su camión, o con el código equivocado** — 404 / 422 y el pedido no cambia. El conductor nunca recibe costos ni el código de entrega en sus respuestas. (Pruebas en Tareas 11 y 14.)
9. **Transportista `PENDIENTE` o `RECHAZADO`** — sus camiones nunca se eligen al consolidar. (Prueba en Tarea 5.)
10. **Token de "recordar dispositivo" robado o viejo** — se guarda como hash, vence a los 30 días, es de un solo usuario y se revoca al cambiar o restablecer la contraseña y al desactivar los dos pasos. (Pruebas en Tarea 4.)
11. **Reasignar a un camión que no tiene espacio o ya tiene ruta ese día** — 409 y la ruta no cambia; los pedidos ya entregados no se tocan. (Prueba en Tarea 15.)

## Contrato de API (para el frontend)

Abreviaturas de rol: `AP` = ADMIN_PLATAFORMA, `AT` = ADMIN_TRANSPORTISTA, `CO` = CONDUCTOR, `AC` = ADMIN_CLIENTE, `CL` = CLIENTE. Rol no permitido → 403; recurso fuera del alcance del usuario → 404.

| Método | Ruta | Rol | Cuerpo / respuesta |
|---|---|---|---|
| GET | `/health` | — | `{status, database}` |
| POST | `/errores-cliente` | — (abierto; 10 por minuto por IP, cuerpo de 8 KB como mucho) | `{tipo, mensaje, stack?, ruta}` → 204; queda en el log como error, sin alerta por correo |
| POST | `/auth/registro/empresa` | — | `{razonSocial, nombreComercial?, rnc, contacto, correoEmpresa, sucursal: {nombre, provincia, municipio?, direccion, lat?, lng?}, nombreUsuario, telefono?, email, password}` → 201 `{rol: "ADMIN_CLIENTE"}` + cookie de sesión; crea el cliente, su sucursal principal y el usuario Cliente Administrador en ella |
| POST | `/auth/registro/transportista` | — | `{razonSocial, rnc, contacto, correoEmpresa, provincia, direccion, nombreUsuario, telefono?, email, password}` → 201 `{rol: "ADMIN_TRANSPORTISTA"}` + cookie de sesión; queda `PENDIENTE` |
| POST | `/auth/login` | — | `{email, password}` → `{rol}` + cookie de sesión o, con dos pasos activo y sin una cookie de dispositivo válida, `{requiereCodigo: true, desafio}` (y envía el código por correo) |
| POST | `/auth/verificar-codigo` | — | `{desafio, codigo, recordar?: boolean}` → `{rol}` + cookie de sesión (y la del dispositivo si `recordar`; vale 30 días); 401 `"Código inválido o vencido"` |
| POST | `/auth/logout` | — | → 204; borra la cookie de sesión aunque el token esté vencido. No borra la del dispositivo ni cierra las sesiones de otros dispositivos |
| POST | `/auth/reenviar-codigo` | — | `{desafio}` → 204 |
| POST | `/auth/recuperar` | — | `{email}` → 204 |
| POST | `/auth/restablecer` | — | `{token, password}` → 204 |
| GET / PATCH | `/perfil` | todos | `PerfilDTO`; PATCH: `{nombre?, telefono?}` del usuario y, solo AC/AT, `organizacion: {contacto?, correo?}` (AT también `provincia?`, `direccion?`) |
| PATCH | `/perfil/password` | todos | `{actual, nueva}` → 204 + cookie de sesión renovada (las demás sesiones y los dispositivos recordados mueren; 401 si `actual` no coincide) |
| PATCH | `/perfil/dos-pasos` | todos | `{activo, password}` → 204 (401 si la clave no coincide) |
| GET | `/sucursales` | AC, CL | `{id, nombre, provincia, municipio, direccion, lat, lng, esPrincipal, estado, usuarios, pedidosMes}[]` — AC: todas las de su empresa; CL: solo la suya |
| POST / PATCH | `/sucursales`, `/sucursales/:id` | AC | `{nombre, provincia, municipio?, direccion, lat?, lng?}` (409 nombre repetido en la empresa) |
| POST / GET | `/camiones` | AT | `{placa, capacidadVolumenM3, capacidadPesoKg, costoPorKm}` → `CamionDTO` |
| PATCH | `/camiones/:placa` | AT | mismos campos opcionales salvo la placa (404 si es ajeno) |
| GET | `/conductores` | AT | `{id, nombre, cedula, licencia, usuario: {email, telefono} \| null, rutaActual: {id, placa, fechaSalida, estadoOperativo} \| null}[]` (`rutaActual` = la de hoy o la próxima) |
| PATCH | `/rutas/:id` | AT | `{conductorId}` → `RutaDTO` (404 conductor o ruta ajenos; 409 si la ruta ya está `EN_CURSO`/`COMPLETADA` o el conductor tiene otra ruta ese día) |
| POST | `/rutas/:id/iniciar` | CO | → 204; `PROGRAMADA` → `EN_CURSO` (repetirlo da 204); 404 si la ruta no es suya; 409 si está abierta, completada o cancelada. Confirmar la primera recogida sigue iniciándola (Tarea 18) |
| PUT | `/rutas/:id/posicion` | CO | `{lat, lng}` (−90…90, −180…180) → 204; guarda la última posición de la ruta (Tarea 18). 404 si la ruta no es suya; 409 si no está `EN_CURSO`; 429 desde el 9.º envío del minuto |
| GET | `/rutas/:id/posicion` | AT, AP | `{lat, lng, actualizada} \| null` (null si la ruta no está `EN_CURSO` o aún no hay posición); 404 ruta ajena |
| GET | `/rutas` | AT, CO, AP | `RutaDTO[]` — AT: su flota; CO: las que tienen su `conductorId`, sin `costoPorKm`/`costoTotal`; AP: todas. `?fecha=YYYY-MM-DD` filtra ("Ruta de hoy") |
| POST | `/pedidos` | AC, CL | `{origen:{direccion,provincia,lat,lng}, destino:{…}, volumenM3, pesoKg, bultos, fechaRecogida, descripcion?}` → 201 `{pedido: PedidoDTO, evaluacion: Evaluacion}`. La sucursal es la del usuario |
| GET | `/pedidos` | AC, CL, AP | `PedidoDTO[]` dentro de su alcance (más reciente primero); `?sucursalId=` para AC y AP |
| GET | `/pedidos/:id` | AC, CL, AP | `PedidoDTO` |
| GET | `/pedidos/:id/ruta` | AC, CL, AP | `{rutaId, estado, distanciaTotalKm, paradas[], ocupacion}` para el mapa y el camión |
| GET | `/pedidos/:id/posicion` | AC, CL, AP | `{lat, lng, actualizada} \| null`: solo con la ruta `EN_CURSO` y el pedido sin entregar ni cancelar (Tarea 18); 404 pedido ajeno |
| GET | `/pedidos/:id/factura` | AC, CL, AP | `FacturaDTO` (409 si la ruta no ha cerrado) |
| GET | `/pedidos/:id/foto-entrega` | AC, CL, AP | la imagen (`image/jpeg` o `image/png`); 404 si no hay |
| POST | `/pedidos/:id/recogida` | CO | → 204; pedido `EN_TRANSITO`; 409 si la ruta no está cerrada o ya se recogió |
| POST | `/pedidos/:id/entrega` | CO | `{codigo, recibidoPor, bultosCompletos: boolean, nota?, foto?: "data:image/jpeg;base64,…"}` (foto ≤ 10 MB) → 204; 422 código incorrecto; 409 si no está `EN_TRANSITO` |
| GET | `/tipos-incidencia` | CO, AP | `{id, nombre, descripcion}[]` (catálogo) |
| POST | `/incidencias` | CO | `{pedidoId, tipoId, detalle, requiereReasignacion: boolean, lat?, lng?}` → 201 `IncidenciaDTO` (404 si el pedido no va en una ruta suya) |
| GET | `/incidencias` | AP, AT, CO | AP: todas; AT: las de su flota; CO: las que reportó. `?abiertas=true` |
| PATCH | `/incidencias/:id` | AP | `{resuelta: true, nota?}` → `IncidenciaDTO` |
| GET | `/incidencias/:id/camiones` | AP | camiones aprobados libres esa fecha y con capacidad para lo que falta entregar: `{placa, transportista, capacidadPesoKg, capacidadVolumenM3, conductorLibre: {id, nombre}}[]` |
| POST | `/incidencias/:id/reasignar` | AP | `{placa}` → `IncidenciaDTO` (409 sin capacidad o ocupado) |
| GET | `/panel/empresa` | AC, CL | `PanelEmpresaDTO` (CL: su sucursal; AC: toda la empresa, con `porSucursal`) |
| GET | `/panel/plataforma` | AP | `PanelPlataformaDTO` |
| GET | `/admin/transportistas` | AP | `?estado=PENDIENTE` → `{id, razonSocial, rnc, contacto, correo, provincia, direccion, estado, camiones, creadoEn}[]` |
| PATCH | `/admin/transportistas/:id` | AP | `{estado: "APROBADO" \| "RECHAZADO"}` → 204 y correo |

Tipos que consume el frontend (se definen en las tareas indicadas; el frontend los copia a `src/api/tipos.ts`):
- `PerfilDTO` (Tarea 5): `{ id, nombre, email, telefono, rol, dosPasosActivo, organizacion: { tipo: "EMPRESA" | "TRANSPORTISTA"; id; nombre; rnc; contacto; correo; provincia?; direccion?; estado? } | null, sucursal: { id, nombre } | null, conductor: { cedula, licencia } | null }`.
- `PedidoDTO` (Tareas 9–10, 14): `{ id, estado: "ASIGNADO"|"PROGRAMADO"|"EN_TRANSITO"|"ENTREGADO", sucursal: {id, nombre}, creadoPor: {id, nombre}, origen: {direccion,provincia,lat,lng}, destino, volumenM3, pesoKg, bultos, fechaRecogida: "YYYY-MM-DD", rutaId, precioCotizado, precioIndividual, ahorro, tonKm, participacion, horaRecogidaEstimada: string|null, codigoEntrega /* solo AC, CL y AP */, recogidoEn: string|null, entrega: { en, recibidoPor, bultosCompletos, nota, tieneFoto } | null, creadoEn }`.
- `RutaDTO` (Tarea 11, 14): además de lo de la Tarea 11, `estadoOperativo: "EN_CONSOLIDACION"|"PROGRAMADA"|"EN_CURSO"|"COMPLETADA"` (= `estado_ruta` guardado, decisión 6; `ABIERTA` → EN_CONSOLIDACION), `progreso: { hechas, total }` y `paradas[].completadaEn`.
- `IncidenciaDTO` (Tarea 14): `{ id, tipo: {id, nombre}, pedidoId, rutaId, placa, transportista, conductor: {nombre, email} | null, detalle, requiereReasignacion, estado: "ABIERTA"|"EN_PROCESO"|"RESUELTA", paradasPendientes, clientesAfectados, creadaEn, resueltaEn: string|null, notaResolucion: string|null }`.
- `PanelEmpresaDTO` (Tarea 16): `{ pedidosActivos, asignados, enTransito, proximaRecogida: PedidoDTO | null, gastoMes, ahorroMes, ahorroTotal, individualTotal, ocupacionMedia, usuarios?, porSucursal?: { id, nombre, direccion, usuarios, pedidosActivos, gastoMes, ahorroMes }[], recientes: PedidoDTO[] }` (`usuarios` y `porSucursal` solo para AC).
- `PanelPlataformaDTO` (Tarea 16): `{ pedidosActivos, enRuta, rutasHoy, enCursoHoy, programadasHoy, ocupacionPromedio, transportistasPendientes, pendienteMasAntiguo: string|null, incidenciasAbiertas, ultimaIncidencia: IncidenciaDTO | null, rutasConIncidencia: number[], liquidacionesSinCuenta, montoSinCuenta, ahorroTotal, rutasDeHoy: RutaDTO[] }`.
- `Evaluacion` (Tarea 9): `{ candidatas: { opcion /* ordinal 1, 2, … en orden de evaluación; no se exponen ids de rutas ajenas */, resultado: "GANADORA"|"VALIDA"|"DESCARTADA", motivo: "CAPACIDAD_PESO"|"CAPACIDAD_VOLUMEN"|"PARADAS"|"DESVIO"|null, deltaKm: number|null /* 2 decimales */, costoInsercion: number|null, libreVolumenM3, librePesoKg }[]; rutaNueva: boolean; duracionMs: number }`.
- `ocupacion` (Tarea 10): `{ capacidadPesoKg, capacidadVolumenM3, cargas: { etiqueta: "TÚ"|"B"|"C"|…, pesoKg, volumenM3 }[] }`.
- Montos en RD$ como `number` con 2 decimales; horas como ISO 8601. Los códigos `PED-0142`, `R-0034`, `REC-0142` los arma el frontend a partir del `id` (4 dígitos), salvo `FacturaDTO.numero`, que ya viene armado.

Solo para la demo (no se monta con `NODE_ENV=production`): `POST /admin/jobs/ejecutar` `{ahora?: ISO}` → `{rutasCerradas, enviadas, fallidas}`, sin autenticación.

**Autenticación:** JWT de 8 h con payload `UsuarioSesion`. Viaja en una cookie y nunca en el JSON; `requireAuth` acepta también `Authorization: Bearer <token>` (Postman y tests) y, si llegan los dos, manda el Bearer.

| Cookie | Contenido | Vence |
|---|---|---|
| `sesion_<puerto>` | el JWT | 8 h, igual que el JWT |
| `dispositivo_<puerto>` | token de «Recordar este dispositivo» | 30 días |

- Las dos son `HttpOnly`, `SameSite=Strict` y `Path=/`. Llevan `Secure` cuando `FRONTEND_URL` es https; en `http://localhost` no, porque Safari las descartaría.
- El puerto es el de `FRONTEND_URL` (sin él si la dirección no lo lleva): las cookies no separan puertos, y desarrollo (5173) y producción local (8080) se cerrarían la sesión entre sí.
- CORS permite credenciales solo a `FRONTEND_URL`.
- **Qué protege:** un script inyectado (XSS) no puede leer el token ni llevárselo. **Qué no:** no elimina el XSS; mientras la página esté abierta, ese script puede hacer peticiones con la sesión del usuario. Contra eso están la CSP y que React escapa los textos.
- Cerrar sesión borra la cookie, pero no invalida el JWT: una copia hecha antes vale hasta vencer o hasta que se cambie la contraseña.

El `desafio` del login en dos pasos es otro JWT de 10 min con `proposito: "2fa"`, que `requireAuth` rechaza. Lat/lng los envía el frontend (Places Autocomplete con la clave de navegador); el backend no geocodifica.

---

### Task 1: Base de la app, configuración y entorno de pruebas

**Files:**
- Modify: `package.json`, `src/index.ts`, `../.env.example`
- Create: `src/config.ts`, `src/db.ts`, `src/app.ts`, `src/http/errores.ts`, `vitest.config.ts`, `tests/global-setup.ts`, `tests/setup.ts`, `tests/health.test.ts`

**Interfaces:**
- Produces:
  - `config` (`src/config.ts`): `{ port: number; jwtSecret: string; frontendUrl: string; googleMapsApiKey: string; smtp: { host: string; port: number; user: string; pass: string; from: string }; ruteo: { maxDesvioKm: number; umbralCierreCapacidad: number; horaCorte: number; horaSalida: number; minutosPorParada: number; minutosTrasbordo: number } }` — parseado con zod desde `process.env`; falla al arrancar si falta `JWT_SECRET`.
  - `prisma: PrismaClient` (`src/db.ts`).
  - `class AppError extends Error { constructor(readonly status: number, message: string) }` y `manejadorErrores: ErrorRequestHandler` (`src/http/errores.ts`): `AppError` → su status; `ZodError` → 400 `{error:"Datos inválidos", detalles: issues}`; resto → log + 500 `{error:"Error interno"}`.
  - `createApp(): Express` (`src/app.ts`) — cors, json, `/health`, routers, 404 `{error:"Ruta no encontrada"}`, `manejadorErrores`.
  - `limpiarBD(): Promise<void>` en `tests/setup.ts` (`TRUNCATE ... RESTART IDENTITY CASCADE` de todas las tablas), ejecutado en `beforeEach`.

- [ ] **Step 1: Instalar dependencias**

```bash
docker compose exec backend npm i zod bcryptjs jsonwebtoken nodemailer
docker compose exec backend npm i -D vitest supertest @types/supertest @types/jsonwebtoken @types/nodemailer
```
Agregar a `package.json` → `"test": "TZ=America/Santo_Domingo vitest run"`.

- [ ] **Step 2: Configurar Vitest**

`vitest.config.ts`: `fileParallelism: false` (BD compartida), `globalSetup: "tests/global-setup.ts"`, `setupFiles: ["tests/setup.ts"]`, `env` con `JWT_SECRET="test-secret"`, `GOOGLE_MAPS_API_KEY=""`, `NODE_ENV="test"` y `DATABASE_URL` = la `DATABASE_URL` del contenedor con el nombre de BD sustituido por `${POSTGRES_DB}_test`.
`tests/global-setup.ts`: por ahora solo verifica la conexión; la Tarea 2 lo completa (crea la BD de pruebas desde `db/init`).

- [ ] **Step 3: Escribir la prueba que falla** — `tests/health.test.ts`

```ts
import request from "supertest";
import { createApp } from "../src/app.js";

const app = createApp();

it("GET /health responde ok con BD conectada", async () => {
  const res = await request(app).get("/health");
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ status: "ok", database: "connected" });
});

it("ruta inexistente responde 404 JSON", async () => {
  const res = await request(app).get("/no-existe");
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ error: "Ruta no encontrada" });
});
```

- [ ] **Step 4: Ejecutar y ver que falla** — `docker compose exec backend npm test` → FAIL (`createApp` no existe).

- [ ] **Step 5: Implementar** `config.ts`, `db.ts`, `errores.ts`, `app.ts` y reducir `index.ts` a `createApp().listen(config.port)`. Mover el `/health` actual a `app.ts` sin cambiar su lógica.

- [ ] **Step 6: Agregar a `../.env.example`**: `JWT_SECRET=`, `FRONTEND_URL=http://localhost:5173`, `TZ=America/Santo_Domingo`, `UPLOADS_DIR=/app/uploads` (fotos de entrega; en `docker-compose.yml` montarlo como volumen nombrado) y las 6 variables de ruteo con sus valores por defecto (Global Constraints). `config` gana `uploadsDir: string`.

- [ ] **Step 7: Ejecutar** `docker compose exec backend npm test` → PASS (2 pruebas).

- [ ] **Step 8: Commit**

```bash
git add backend .env.example && git commit -m "feat(backend): app factory, config, manejo de errores y entorno de pruebas"
```

---

### Task 2: Esquema de base de datos (desde el SQL 3FN del usuario)

**Dónde vive el esquema (2026-11-25):** `desarrollo/db/init/01_plataforma_logistica_3FN.sql` (tablas) y `02_plataforma_logistica_seed.sql` (datos), en git. Docker los carga al crear el volumen; `scripts/desarrollo/db-exportar.sh` y `scripts/desarrollo/db-reiniciar.sh` sirven para compartir datos (ver `db/README.md`). **No se usan migraciones de Prisma**: Prisma solo lee el esquema (`db pull`) y genera el cliente. Un cambio de esquema = editar `01_…sql` (y el diagrama) + `db-reiniciar.sh` + `prisma db pull`.

**Files:**
- Create: `tests/schema.test.ts`, `src/core/estados.ts`, `src/core/auth/roles.ts`
- Modify: `prisma/schema.prisma` (generado con `db pull` y renombrado), `tests/global-setup.ts`, `tests/setup.ts`, `package.json` (script `"db:pull": "prisma db pull && prisma generate"`)

`tests/global-setup.ts` (completa el de la Tarea 1): borra y crea la BD `${POSTGRES_DB}_test` y le aplica `../db/init/01_plataforma_logistica_3FN.sql` con `npx prisma db execute --file … --url <url de pruebas>`, más los `INSERT` de `tipo_usuario` y `tipo_incidencia` (en `tests/catalogos.sql`, copiados del seed). `limpiarBD()` trunca todas las tablas menos esas dos. Para que el contenedor del backend vea `db/init`, en `docker-compose.yml` se agrega al servicio `backend` el volumen `./db:/db:ro` y la ruta se toma de `DB_INIT_DIR=/db/init`.

**Interfaces:**
- Produces: modelos Prisma con los nombres de la tabla de correspondencia de "Adaptación al esquema 3FN" (vía `@@map`/`@map`); todas las tareas usan esos nombres. Los estados son `String` en Prisma; sus valores válidos son uniones de TypeScript en `src/core/estados.ts` (`EstadoPedido`, `EstadoRuta`, `EstadoTransportista`, `EstadoIncidencia`), y solo se escriben a través de constantes de ese archivo.
- `tests/setup.ts`: `limpiarBD()` trunca todas las tablas **menos** los catálogos (`tipo_usuario`, `tipo_incidencia`).

- [ ] **Step 1: Escribir la prueba que falla** — `tests/schema.test.ts`

```ts
it("crea transportista con vehículo y rechaza placa duplicada", async () => {
  const t = await prisma.transportista.create({ data: { nombre: "T", rnc: "131000001", estado: "PENDIENTE" } });
  const camion = { placa: "L000001", transportistaId: t.id, capacidadPesoKg: 10000, capacidadVolumenM3: 30, costoPorKm: 50 };
  await prisma.camion.create({ data: camion });
  await expect(prisma.camion.create({ data: camion })).rejects.toThrow();
});
it("los catálogos tienen los 5 tipos de usuario y rolDeTipo los traduce", async () => { /* … */ });
it("codigo_verificacion rechaza un código sin usuario o con dos (CHECK num_nonnulls)", async () => { /* … */ });
it("parada acepta hora estimada vacía", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Generar el esquema** — con la BD de desarrollo cargada desde `db/init`: `docker compose exec backend npm run db:pull`, renombrar modelos y campos con `@@map`/`@map` según la tabla de correspondencia (los renombres se conservan en los siguientes `db pull`) y `npx prisma generate`.
- [ ] **Step 4: Ajustar** `tests/global-setup.ts` y el volumen `./db:/db:ro` del backend.
- [ ] **Step 5: Crear** `src/core/estados.ts` y `src/core/auth/roles.ts` (`rolDeTipo`), agregar las tablas a `limpiarBD()` y ejecutar `npm test` → PASS.
- [ ] **Step 6: Commit** — `git commit -m "feat(backend): esquema 3FN del usuario"`

---

### Task 3: Registro, login, roles y alcance (RF-01.1, 01.2, 01.3, RNF-01)

> **Ajuste 3FN (manda sobre lo de abajo):** el registro crea `cliente` + `sucursal` principal + `usuario_cliente` (tipo Cliente Administrador), o `transportista` (PENDIENTE) + `usuario_conductor` (tipo Transportista Admin, sin conductor); el login busca en las tres tablas de usuario (decisión 1). `UsuarioSesion` y `filtroPedidos` como en las decisiones 1 y 2. `camionesVisibles` se reemplaza por `rutasVisibles(u)`: AP todas, AT las de vehículos de su transportista, CO las de su `conductorId`. Los helpers de prueba crean usuarios con prisma en la tabla que corresponda al rol. Prueba extra: "correo repetido en otra tabla de usuarios → 409" y "usuario INACTIVO → 401".

**Files:**
- Create: `src/core/auth/auth.service.ts`, `src/core/auth/auth.routes.ts`, `src/http/autenticacion.ts`, `src/core/alcance.ts`, `src/types/express.d.ts`, `tests/helpers.ts`, `tests/auth.test.ts`, `tests/alcance.test.ts`
- Modify: `src/app.ts`

**Interfaces:**
- Produces:
  - `type UsuarioSesion = { id: number; rol: Rol; empresaId: number | null; sucursalId: number | null; transportistaId: number | null }`; `req.usuario: UsuarioSesion` (augment en `express.d.ts`).
  - `requireAuth(...roles: Rol[]): RequestHandler` — sin token, token inválido o token con `proposito` (el desafío 2FA) → 401 `"No autenticado"`; rol no permitido → 403 `"No autorizado"`. Sin roles = cualquier usuario autenticado.
  - `firmarToken(u: UsuarioSesion): string` (JWT con `config.jwtSecret`, `expiresIn: "8h"`); `sesionDe(u: Usuario): UsuarioSesion`.
  - `iniciarSesion(email, password): Promise<{ token: string; rol: Rol } | { requiereCodigo: true; desafio: string }>` — en esta tarea siempre devuelve el token; la Tarea 4 agrega la rama de dos pasos.
  - `src/core/alcance.ts` — **la única fuente de filtros por rol**:
    `filtroPedidos(u: UsuarioSesion): Prisma.PedidoWhereInput` → AP `{}`, AC `{ empresaId }`, CL `{ sucursalId }`; cualquier otro rol lanza `AppError(403, "No autorizado")`.
    `camionesVisibles(u: UsuarioSesion): Promise<number[] | null>` → AP `null` (sin filtro), AT `idsCamionesDeTransportista` (Task 5), CO `[su camión]` o `[]`.
  - `tests/helpers.ts`: `crearEmpresa(app, datos?)` → `{ token, empresaId, sucursalId }` (por la API); `crearTransportista(app, { aprobado = true } = {})` → `{ token, transportistaId }` (por la API y, si `aprobado`, `estado = APROBADO` directo con prisma); `crearUsuario(rol, org: { empresaId?, sucursalId?, transportistaId? })` → `{ token, id }` (con prisma + `firmarToken`, igual que el alta por SQL); `auth(token)` → `{ Authorization: "Bearer …" }`.
  - El registro crea organización + `Usuario` (+ sucursal "Principal" para empresas) en una sola `prisma.$transaction`.

- [ ] **Step 1: Escribir las pruebas que fallan** — `tests/auth.test.ts` y `tests/alcance.test.ts`

```ts
const empresa = { nombre: "Distribuidora Ozama, SRL", rnc: "1-31-45678-9", telefono: "300", emailContacto: "compras@ozama.do", nombreUsuario: "Ana Pérez", email: "a@ozama.do", password: "secreta123" };

it("registra empresa con sucursal Principal, guarda hash y permite login", async () => {
  const r = await request(app).post("/auth/registro/empresa").send(empresa);
  expect(r.status).toBe(201);
  expect(r.body.rol).toBe("ADMIN_CLIENTE");
  const u = await prisma.usuario.findUniqueOrThrow({ where: { email: empresa.email }, include: { empresa: { include: { sucursales: true } } } });
  expect(u.passwordHash).not.toBe(empresa.password);
  expect(u.empresa!.sucursales.map(s => s.nombre)).toEqual(["Principal"]);
  const l = await request(app).post("/auth/login").send({ email: empresa.email, password: empresa.password });
  expect(l.status).toBe(200);
  expect(l.body.token).toEqual(expect.any(String));
});

it("registra transportista → 201 ADMIN_TRANSPORTISTA y queda PENDIENTE", async () => { /* … */ });
it("email duplicado → 409", async () => { /* registrar dos veces → 409 */ });
it("password < 8 caracteres → 400", async () => { /* … */ });
it("login con clave errónea o email inexistente → 401 'Credenciales inválidas' (mismo mensaje)", async () => { /* … */ });
it("usuario creado como por SQL (crypt de pgcrypto) puede iniciar sesión", async () => {
  // INSERT con $executeRaw usando crypt('demo1234', gen_salt('bf', 10)) → login 200
});
it("requireAuth: sin token 401, rol equivocado 403, varios roles permitidos", async () => {
  // montar en la prueba un express() con GET /x protegido por requireAuth("ADMIN_TRANSPORTISTA", "CONDUCTOR")
});

// tests/alcance.test.ts
it("filtroPedidos según rol", () => {
  expect(filtroPedidos({ id: 1, rol: "ADMIN_PLATAFORMA", empresaId: null, sucursalId: null, transportistaId: null })).toEqual({});
  expect(filtroPedidos({ id: 1, rol: "ADMIN_CLIENTE", empresaId: 7, sucursalId: null, transportistaId: null })).toEqual({ empresaId: 7 });
  expect(filtroPedidos({ id: 1, rol: "CLIENTE", empresaId: 7, sucursalId: 3, transportistaId: null })).toEqual({ sucursalId: 3 });
  expect(() => filtroPedidos({ id: 1, rol: "CONDUCTOR", empresaId: null, sucursalId: null, transportistaId: 2 })).toThrow("No autorizado");
});
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** servicio, rutas (`/auth/registro/empresa`, `/auth/registro/transportista`, `/auth/login`), `requireAuth`, `alcance.ts` (`camionesVisibles` se completa en la Tarea 5) y helpers. Email duplicado: capturar `Prisma.PrismaClientKnownRequestError` con código `P2002` → `AppError(409, "El email ya está registrado")`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(core): registro, login JWT, roles y filtros de alcance"`

---

### Task 4: Correo, recuperación de contraseña y verificación en dos pasos (RF-01.5)

> **Ajuste 3FN:** los códigos de 2FA, los enlaces de recuperación y los dispositivos recordados se guardan en `codigo_verificacion` (decisión 8): una fila por código con el FK de la tabla del usuario, `proposito_codigo`, `codigo_hash_codigo` (sha256), `correo_destino_codigo`, `fecha_expiracion_codigo`, `fecha_uso_codigo` (un solo uso / revocado) e `intentos_codigo`. Pedir un código nuevo marca como usados los vigentes del mismo propósito. No hay columnas de código en las tablas de usuario.

**Files:**
- Create: `src/lib/correo.ts`, `src/core/auth/dos-pasos.service.ts`, `tests/recuperacion.test.ts`, `tests/dos-pasos.test.ts`
- Modify: `src/core/auth/auth.service.ts`, `src/core/auth/auth.routes.ts`

**Interfaces:**
- Produces:
  - `enviarCorreo(msg: { para: string; asunto: string; texto: string }): Promise<void>` (nodemailer con `config.smtp`; el transporte se crea una sola vez). En las pruebas se reemplaza con `vi.mock("../src/lib/correo.js")`.
  - `dos-pasos.service.ts`: `enviarCodigo(usuarioId: number): Promise<void>` — genera `crypto.randomInt(0, 1_000_000)` con 6 dígitos, guarda `sha256` en `codigoHash`, `codigoExpira = ahora + 10 min`, `codigoIntentos = 0`, y envía el correo `"Tu código de verificación: 123456"`. `verificarCodigo(usuarioId: number, codigo: string): Promise<boolean>` — compara con `crypto.timingSafeEqual`; si falla suma un intento y al 5.º borra el código; si acierta lo borra (un solo uso).
  - `iniciarSesion` (Task 3): si `dosPasosActivo` y no llega una cookie de dispositivo válida, llama a `enviarCodigo` y devuelve `{ requiereCodigo: true, desafio }` (`desafio` = JWT `{ sub: id, proposito: "2fa" }`, 10 min).
  - Dispositivos confiables: `recordarDispositivo(usuarioId, ahora): Promise<string>` — token `crypto.randomBytes(32)` en hex; en BD solo `sha256` con `expira = ahora + 30 días`. `dispositivoValido(usuarioId, token, ahora): Promise<boolean>` (hash, dueño y vencimiento). `olvidarDispositivos(usuarioId)` — se llama al cambiar o restablecer la contraseña y al desactivar los dos pasos. El navegador guarda el token en `localStorage` (`shortcut: con XSS se podría leer; si importa, pasar a cookie httpOnly con el backend en el mismo dominio`).
  - Rutas: `POST /auth/verificar-codigo`, `POST /auth/reenviar-codigo`, `POST /auth/recuperar`, `POST /auth/restablecer`, `PATCH /perfil/dos-pasos` (`requireAuth()`; pide `password` para activar **y** desactivar).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

// tests/recuperacion.test.ts
it("recuperar envía enlace y restablecer cambia la clave una sola vez", async () => {
  await crearEmpresa(app, { email: "a@ozama.do" });
  expect((await request(app).post("/auth/recuperar").send({ email: "a@ozama.do" })).status).toBe(204);
  const texto = vi.mocked(enviarCorreo).mock.calls[0][0].texto;
  const token = new URL(texto.match(/https?:\S+/)![0]).searchParams.get("token")!;
  expect((await request(app).post("/auth/restablecer").send({ token, password: "nueva12345" })).status).toBe(204);
  expect((await request(app).post("/auth/login").send({ email: "a@ozama.do", password: "nueva12345" })).status).toBe(200);
  expect((await request(app).post("/auth/restablecer").send({ token, password: "otra12345" })).status).toBe(400);
});
it("email inexistente → 204 y no envía correo", async () => { /* … */ });
it("token vencido (resetExpira en el pasado) → 400 'Token inválido o vencido'", async () => { /* … */ });

// tests/dos-pasos.test.ts
const codigoEnviado = () => vi.mocked(enviarCorreo).mock.lastCall![0].texto.match(/\d{6}/)![0];

it("activar dos pasos pide la clave; el siguiente login exige el código del correo", async () => {
  const { token } = await crearEmpresa(app, { email: "a@ozama.do" });
  expect((await request(app).patch("/perfil/dos-pasos").set(auth(token)).send({ activo: true, password: "mala" })).status).toBe(401);
  expect((await request(app).patch("/perfil/dos-pasos").set(auth(token)).send({ activo: true, password: "secreta123" })).status).toBe(204);
  const l = await request(app).post("/auth/login").send({ email: "a@ozama.do", password: "secreta123" });
  expect(l.body).toEqual({ requiereCodigo: true, desafio: expect.any(String) });
  expect((await request(app).patch("/perfil/dos-pasos").set(auth(l.body.desafio)).send({ activo: false, password: "secreta123" })).status).toBe(401); // el desafío no es una sesión
  const v = await request(app).post("/auth/verificar-codigo").send({ desafio: l.body.desafio, codigo: codigoEnviado() });
  expect(v.body).toEqual({ token: expect.any(String), rol: "ADMIN_CLIENTE" });
});
it("el código sirve una sola vez", async () => { /* segundo verificar con el mismo código → 401 */ });
it("5 códigos erróneos invalidan el código aunque luego llegue el correcto", async () => { /* … → 401 */ });
it("código vencido (codigoExpira en el pasado) → 401", async () => { /* … */ });
it("reenviar-codigo manda un código nuevo y el anterior deja de servir", async () => { /* … */ });
it("SMTP caído al enviar el código → 502 'No pudimos enviar el código, intenta de nuevo'", async () => { /* … */ });
it("verificar con recordar envía la cookie del dispositivo; el siguiente login con ese dispositivo entra sin código", async () => { /* … */ });
it("dispositivo vencido, de otro usuario o inventado → vuelve a pedir código", async () => { /* … */ });
it("restablecer la contraseña y desactivar los dos pasos invalidan los dispositivos", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** Recuperación: token `crypto.randomBytes(32).toString("hex")`; en BD solo `sha256(token)` en `resetTokenHash`, con `resetExpira = ahora + 1 h`. Enlace: `${config.frontendUrl}/restablecer?token=<token>`. Si `enviarCorreo` falla: `console.error` y aun así 204 (no revela si el email existe). Restablecer limpia `resetTokenHash` y `resetExpira`. Dos pasos: a diferencia de la recuperación, si el correo del código falla se responde 502 (el usuario ya probó su clave y necesita saber que no llegará).
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(core): correo, recuperación de contraseña y verificación en dos pasos"`

---

### Task 5: Perfil, sucursales, camiones y conductores (RF-01.2, RF-01.4)

> **Ajuste 3FN:** el camión es `vehiculo` con la placa como id; no tiene conductor (decisión 3). `buscarCamionDisponible` devuelve `{ camion, conductorId }` con un conductor libre ese día del mismo transportista, o salta al siguiente camión. `GET /conductores` lista la tabla `conductor` con su usuario (si tiene) y su ruta actual; no hay asignación conductor-camión en esta tarea. `PATCH /rutas/:id {conductorId}` va en la Tarea 11. Sucursales con `provincia`, `municipio`, `direccion`, `lat`, `lng`, `esPrincipal`, `estado`.

**Files:**
- Create: `src/core/perfil/perfil.routes.ts`, `src/core/sucursales/sucursales.routes.ts`, `src/core/camiones/camiones.routes.ts`, `src/core/camiones/camiones.service.ts`, `src/core/camiones/conductores.routes.ts`, `tests/perfil.test.ts`, `tests/sucursales.test.ts`, `tests/camiones.test.ts`
- Modify: `src/app.ts`, `src/core/alcance.ts`, `tests/helpers.ts`

**Interfaces:**
- Produces (`camiones.service.ts`, lo usa `ruteo`):
  - `type CamionRuteo = { id: number; placa: string; transportistaId: number; capacidadVolumenM3: number; capacidadPesoKg: number; costoPorKm: number }`
  - `obtenerCamion(id: number): Promise<CamionRuteo>`
  - `buscarCamionDisponible(carga: { pesoKg: number; volumenM3: number }, excluirIds: number[]): Promise<CamionRuteo | null>` — el de mayor `capacidadPesoKg` (desempate: mayor volumen) que cumpla ambas capacidades, no esté en `excluirIds` y cuyo transportista esté `APROBADO`.
  - `idsCamionesDeTransportista(transportistaId: number): Promise<number[]>`; `camionDeConductor(usuarioId: number): Promise<number | null>` (completan `camionesVisibles` de la Tarea 3).
  - `contactoDeCamion(camionId: number): Promise<{ conductor: string | null; telefono: string | null }>` (lo usa `RutaDTO`, Tarea 11).
  - Rutas HTTP: `GET/PATCH /perfil` (`PerfilDTO`), `PATCH /perfil/password` `{actual, nueva}` (401 `"La contraseña actual no es correcta"`; `nueva` mín. 8), `GET/POST/PATCH /sucursales`, `POST/GET /camiones`, `PATCH /camiones/:id`, `GET /conductores` — roles como en el Contrato de API.
  - `tests/helpers.ts`: `crearCamion(app, token: string, datos?: Partial<NuevoCamion>): Promise<{ id: number }>` (por defecto 10000 kg, 30 m³, 5000/km); `crearSucursal(app, token, nombre): Promise<{ id: number }>`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("admin transportista registra y lista sus camiones", async () => {
  const { token } = await crearTransportista(app);
  const c = { placa: "ABC123", capacidadVolumenM3: 30, capacidadPesoKg: 10000, costoPorKm: 5000 };
  expect((await request(app).post("/camiones").set(auth(token)).send(c)).status).toBe(201);
  const l = await request(app).get("/camiones").set(auth(token));
  expect(l.body).toEqual([expect.objectContaining({ placa: "ABC123", costoPorKm: 5000, conductor: null })]);
});
it("placa duplicada → 409; capacidad ≤ 0 → 400; ADMIN_CLIENTE o CONDUCTOR → 403", async () => { /* … */ });
it("PATCH /camiones/:id edita su camión; camión ajeno → 404", async () => { /* … */ });
it("no lista camiones de otro transportista", async () => { /* … */ });

it("asignar conductor: aparece en /conductores con su camión; conductor ajeno → 404; ya asignado a otro camión → 409; null lo libera", async () => {
  // crearUsuario("CONDUCTOR", { transportistaId }) y PATCH /camiones/:id { conductorId }
});

it("buscarCamionDisponible elige el más grande que cabe y respeta excluirIds", async () => {
  // camiones de 5000 kg y 10000 kg: carga 3000 kg → el de 10000; excluyéndolo → el de 5000; carga 12000 → null
});
it("buscarCamionDisponible ignora camiones de transportistas PENDIENTE o RECHAZADO", async () => { /* … */ });

// tests/sucursales.test.ts
it("ADMIN_CLIENTE crea y edita sucursales; nombre repetido → 409", async () => { /* … */ });
it("CLIENTE ve solo su sucursal en GET /sucursales y no puede crear → 403", async () => { /* … */ });
it("PATCH de sucursal de otra empresa → 404", async () => { /* … */ });

// tests/perfil.test.ts
it("GET /perfil de ADMIN_CLIENTE trae organización EMPRESA con RNC; PATCH actualiza telefono y emailContacto", async () => { /* … */ });
it("CLIENTE puede editar su nombre pero no la organización → 403 si envía organizacion", async () => { /* … */ });
it("GET /perfil de CONDUCTOR trae su transportista; de ADMIN_PLATAFORMA organizacion null", async () => { /* … */ });
it("PATCH /perfil/password: actual errónea → 401; correcta → 204, login con la nueva y los dispositivos recordados dejan de valer", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** `PATCH /perfil` (zod `.strict()`): `{nombre?, telefono?}` para todos; `organizacion` solo AC (`{nombre?, telefono?, emailContacto?}`) y AT (`{nombre?, telefono?}`); el RNC, el documento y el email de login no se cambian. `costoPorKm` Decimal → `number` en las respuestas. Asignación de conductor: verificar que el usuario sea `CONDUCTOR` del mismo transportista; `P2002` sobre `conductorId` → 409 `"El conductor ya tiene otro camión asignado"`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(core): perfil, sucursales, camiones y conductores"`

---

### Task 6: Proveedor de distancias (Google Routes API + haversine)

**Files:**
- Create: `src/ruteo/distancias.ts`, `tests/distancias.test.ts`

**Interfaces:**
- Produces:
  - `type Coordenada = { lat: number; lng: number }`
  - `type Matriz = { km: number[][]; minutos: number[][] }` — `km[i][j]` va de `puntos[i]` a `puntos[j]`.
  - `interface ProveedorDistancias { matriz(puntos: Coordenada[]): Promise<Matriz> }`
  - `proveedorHaversine: ProveedorDistancias` — km = haversine × 1.3 (factor vial), minutos = km / 50 × 60.
  - `crearProveedorGoogle(apiKey: string, fetchFn: typeof fetch = fetch): ProveedorDistancias`
  - `obtenerProveedor(): ProveedorDistancias` — Google si hay `config.googleMapsApiKey`, si no haversine.
  - `usarProveedor(p: ProveedorDistancias | null): void` — solo para pruebas (null = volver al de defecto).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
const santoDomingo = { lat: 18.4861, lng: -69.9312 }, santiago = { lat: 19.4517, lng: -70.697 };

it("haversine: diagonal 0, simétrica, Santo Domingo→Santiago ≈ 174 km", async () => {
  const m = await proveedorHaversine.matriz([santoDomingo, santiago]);
  expect(m.km[0][0]).toBe(0);
  expect(m.km[0][1]).toBeCloseTo(m.km[1][0]);
  expect(m.km[0][1]).toBeGreaterThan(165); expect(m.km[0][1]).toBeLessThan(185);
});

it("google: envía clave y field mask, y convierte metros/segundos", async () => {
  const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify([
    { originIndex: 0, destinationIndex: 1, distanceMeters: 2000, duration: "600s", condition: "ROUTE_EXISTS" },
    { originIndex: 1, destinationIndex: 0, distanceMeters: 2500, duration: "660s", condition: "ROUTE_EXISTS" },
    { originIndex: 0, destinationIndex: 0, condition: "ROUTE_EXISTS" },
    { originIndex: 1, destinationIndex: 1, condition: "ROUTE_EXISTS" },
  ])));
  const m = await crearProveedorGoogle("KEY", fetchFn).matriz([santoDomingo, santiago]);
  expect(m.km[0][1]).toBe(2); expect(m.minutos[1][0]).toBe(11); expect(m.km[0][0]).toBe(0);
  const [url, init] = fetchFn.mock.calls[0];
  expect(url).toBe("https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix");
  expect(init.headers["X-Goog-Api-Key"]).toBe("KEY");
});

it("google: HTTP no-OK → AppError 502", async () => { /* … */ });
it("google: condition ROUTE_NOT_FOUND → AppError 422 'No hay ruta por carretera entre los puntos'", async () => { /* … */ });
it("más de 25 puntos → AppError 422 sin llamar a fetch", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** Cuerpo: `origins` y `destinations` = `puntos.map(p => ({ waypoint: { location: { latLng: { latitude: p.lat, longitude: p.lng } } } }))`, `travelMode: "DRIVE"`, `routingPreference: "TRAFFIC_UNAWARE"`. Headers: `Content-Type`, `X-Goog-Api-Key`, `X-Goog-FieldMask: "originIndex,destinationIndex,distanceMeters,duration,condition"`. `signal: AbortSignal.timeout(10_000)`; un error de red o timeout también → 502. Elementos sin `distanceMeters` → 0. El límite es de 625 elementos, o sea máximo 25 puntos (comentario `shortcut: máx 25 puntos (~11 pedidos por ruta); dividir en bloques si se necesitan rutas más grandes`).
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(ruteo): proveedor de distancias Google Routes + haversine"`

---

### Task 7: Algoritmo de inserción más barata (RF-03.2, RF-05.3)

**Files:**
- Create: `src/ruteo/insercion.ts`, `tests/insercion.test.ts`

**Interfaces:**
- Produces:
  - `type Parada = { pedidoId: number; tipo: "RECOGIDA" | "ENTREGA" }`
  - `type FnDistancia = (a: Parada, b: Parada) => number`
  - `esLifo(sec: Parada[]): boolean` — carga en orden inverso al de entrega: al recorrer la secuencia, cada RECOGIDA apila su pedido y cada ENTREGA debe desapilar exactamente el tope.
  - `costoSecuencia(sec: Parada[], dist: FnDistancia): number` — suma de los tramos consecutivos.
  - `mejorInsercion(sec: Parada[], pedidoId: number, dist: FnDistancia): { secuencia: Parada[]; deltaKm: number }` — prueba toda posición `i` para la recogida y toda `j > i` para la entrega, descarta las que no son LIFO y devuelve la de menor `costo(nueva) − costo(sec)`. Siempre hay solución (agregar al final es LIFO).

Fuerza bruta O(n³) a propósito: con ≤ 25 paradas es instantáneo y fácil de explicar en la tesis.

- [ ] **Step 1: Escribir las pruebas que fallan** (distancias sobre una recta para que el resultado sea evidente)

```ts
const pos: Record<string, number> = {};
const dist: FnDistancia = (a, b) => Math.abs(pos[`${a.pedidoId}${a.tipo}`] - pos[`${b.pedidoId}${b.tipo}`]);
const R = (id: number): Parada => ({ pedidoId: id, tipo: "RECOGIDA" });
const E = (id: number): Parada => ({ pedidoId: id, tipo: "ENTREGA" });

it("ruta vacía → [R, E] con delta = distancia del pedido", () => {
  Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10 });
  expect(mejorInsercion([], 1, dist)).toEqual({ secuencia: [R(1), E(1)], deltaKm: 10 });
});

it("pedido en el camino se anida sin costo extra", () => {
  Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 2, "2ENTREGA": 8 });
  expect(mejorInsercion([R(1), E(1)], 2, dist)).toEqual({ secuencia: [R(1), R(2), E(2), E(1)], deltaKm: 0 });
});

it("descarta la secuencia no-LIFO aunque sea más barata", () => {
  Object.assign(pos, { "1RECOGIDA": 0, "1ENTREGA": 10, "2RECOGIDA": 2, "2ENTREGA": 12 });
  // la no-LIFO [R1,R2,E1,E2] costaría 12; la mejor LIFO es [R1,R2,E2,E1] = 14
  expect(mejorInsercion([R(1), E(1)], 2, dist).secuencia).toEqual([R(1), R(2), E(2), E(1)]);
});

it("esLifo", () => {
  expect(esLifo([R(1), R(2), E(2), E(1)])).toBe(true);
  expect(esLifo([R(1), R(2), E(1), E(2)])).toBe(false);
});
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** las cuatro funciones en `insercion.ts`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(ruteo): inserción más barata con restricción LIFO"`

---

### Task 8: Pricing prorrateado por ton-km (RF-04.1)

**Files:**
- Create: `src/ruteo/pricing.ts`, `tests/pricing.test.ts`

**Interfaces:**
- Consumes: `Parada`, `FnDistancia`, `costoSecuencia` (Task 7).
- Produces:
  - `type Cotizacion = { precio: number; precioIndividual: number; distanciaPedidoKm: number; tonKm: number; costoRutaAlCotizar: number; participacion: number }`
  - `cotizar(sec: Parada[], pesosKg: Map<number, number>, dist: FnDistancia, costoPorKm: number, pedidoId: number): Cotizacion`

Algoritmo: `costoRuta = costoSecuencia(sec) × costoPorKm`. Para cada pedido `p`, `distancia(p)` es la suma de los tramos desde su RECOGIDA hasta su ENTREGA dentro de `sec`, y `tonKm(p) = pesoKg(p)/1000 × distancia(p)`. Luego `participacion = tonKm(pedidoId) / Σ tonKm` y `precio = round2(costoRuta × participacion)`. El prorrateo se hace sobre la carga real de la ruta, no sobre la capacidad del camión (spec §6). `precioIndividual = round2(dist(RECOGIDA, ENTREGA) × costoPorKm)` (viaje directo, solo para mostrar el ahorro en pantalla).

- [ ] **Step 1: Escribir las pruebas que fallan** (misma recta de Task 7)

```ts
it("pedido solo paga el 100% de la ruta", () => {
  // pos 1: 0→10, costoPorKm 5000
  expect(cotizar([R(1), E(1)], new Map([[1, 1000]]), dist, 5000, 1))
    .toEqual({ precio: 50000, precioIndividual: 50000, distanciaPedidoKm: 10, tonKm: 10, costoRutaAlCotizar: 50000, participacion: 1 });
});

it("pedido consolidado paga menos que viajando solo", () => {
  // pos 1: 0→10, 2: 2→8, ambos 1000 kg; sec [R1,R2,E2,E1]; tonKm 10 y 6
  const c = cotizar([R(1), R(2), E(2), E(1)], new Map([[1, 1000], [2, 1000]]), dist, 5000, 2);
  expect(c.precio).toBe(18750);           // 50000 × 6/16
  expect(c.precioIndividual).toBe(30000); // 6 km directos × 5000
  expect(c.precio).toBeLessThan(c.precioIndividual);
});
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** `cotizar` en `pricing.ts`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(ruteo): pricing prorrateado por ton-km"`

---

### Task 9: Crear pedido con consolidación (RF-02.1, RF-03.1–03.5, RF-04.2, RNF-02, RNF-03)

> **Ajuste 3FN:** sin `sucursalId` en la entrada (decisión 2). Se guardan `estado_solicitud = ASIGNADO`, `precio_cotizado`, `precio_individual`, `distancia_compartida_km`, `fecha_entrega_requerida = fecha_recogida` y las provincias. La ruta nueva se crea con el conductor libre que da `buscarCamionDisponible`, `fecha_salida = aHoraLocal(fecha, HORA_SALIDA)`, `fecha_llegada_estimada`, provincias, ocupación, tarifas y `costo_total` (decisión 4); cada inserción los actualiza. Las paradas se escriben con `hora_estimada` vacía. `codigoEntrega` sale de `src/lib/codigoEntrega.ts` (decisión 5, con prueba: mismo id → mismo código de 6 dígitos; otro id → otro). No se crea factura aquí.

**Files:**
- Create: `src/lib/fechas.ts`, `src/lib/serializar.ts`, `src/core/pedidos/pedidos.consultas.ts`, `src/core/pedidos/pedidos.service.ts`, `src/core/pedidos/pedidos.routes.ts`, `src/ruteo/consolidacion.service.ts`, `tests/fechas.test.ts`, `tests/pedidos-crear.test.ts`
- Modify: `src/app.ts`, `tests/helpers.ts`

**Interfaces:**
- Consumes: `buscarCamionDisponible`, `obtenerCamion`, `CamionRuteo` (Task 5); `obtenerProveedor`, `Coordenada` (Task 6); `mejorInsercion`, `Parada` (Task 7); `cotizar`, `Cotizacion` (Task 8).
- Produces:
  - `src/lib/fechas.ts`: `parsearFecha(s: string): Date` (`YYYY-MM-DD` → `Date.UTC`, igual que `@db.Date`); `aHoraLocal(fecha: Date, hora: number): Date` (`new Date(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate(), hora)`); `corteDe(fecha: Date): Date` = `aHoraLocal(fecha, config.ruteo.horaCorte)` menos 1 día.
  - `src/lib/serializar.ts`: `serializar<T>(fn: () => Promise<T>): Promise<T>` — cola en memoria, una consolidación a la vez (`shortcut: solo vale con una instancia del backend; con varias usar pg_advisory_lock`).
  - `pedidos.consultas.ts` (lo que `ruteo` puede leer de Core):
    `type DatosRuteoPedido = { id: number; empresaId: number; origen: Coordenada & { direccion: string }; destino: Coordenada & { direccion: string }; pesoKg: number; volumenM3: number; fechaRecogida: Date }`;
    `datosRuteo(ids: number[]): Promise<DatosRuteoPedido[]>`.
  - `pedidos.service.ts`: `crearPedido(u: UsuarioSesion, input: NuevoPedido): Promise<{ pedido: PedidoDTO; evaluacion: Evaluacion }>` — resuelve la sucursal (CL: `u.sucursalId`, se ignora la del cuerpo; AC: `input.sucursalId` obligatorio → 400 si falta, 404 si no es de su empresa), guarda `creadoPorId = u.id` y `codigoEntrega` (`crypto.randomInt` con 6 dígitos); `marcarProgramados(ids: number[]): Promise<void>` (lo usa Task 11).
  - `consolidacion.service.ts`:
    `const PEDIDO_NUEVO = -1` (id provisional en el plan);
    `type PlanInsercion = { rutaId: number | null; camion: CamionRuteo; secuencia: Parada[]; cotizacion: Cotizacion; distanciaTotalKm: number; llena: boolean; evaluacion: Evaluacion }`;
    `Evaluacion` exactamente como en el Contrato de API. Cada ruta candidata produce una entrada: descartada por capacidad (`motivo` `CAPACIDAD_PESO`/`CAPACIDAD_VOLUMEN`, `deltaKm` null), descartada por desvío (`DESVIO`, con su `deltaKm`), o `VALIDA`; la elegida pasa a `GANADORA`. `costoInsercion = round2(deltaKm × costoPorKm)`; `duracionMs` mide `planificar` completo. La pantalla 07a de Figma muestra esto.
    `planificar(nuevo: Omit<DatosRuteoPedido, "id" | "empresaId">): Promise<PlanInsercion>` (solo lecturas + Google Maps);
    `aplicarPlan(tx: Prisma.TransactionClient, plan: PlanInsercion, pedidoId: number): Promise<{ rutaId: number; precioCotizado: number }>` (crea o actualiza la `Ruta`, reemplaza sus `ParadaRuta` con `orden` 0..n y crea la `Factura` sin `emitidaEn`).
  - `PedidoDTO` como en el Contrato de API. En esta tarea `precioIndividual`, `ahorro` (= `precioIndividual − precioCotizado`), `tonKm` y `participacion` salen de la `Cotizacion`; `horaRecogidaEstimada` es null. La Tarea 10 los lee de `Factura`/`ParadaRuta` para las consultas.
  - `tests/helpers.ts`: `nuevoPedido(overrides?)` con coordenadas en Santo Domingo (p. ej. Zona Industrial de Herrera → Villa Mella) y fecha = pasado mañana.

`planificar`:
1. Rutas `ABIERTA` con la misma `fechaRecogida` (RF-03.1). Para cada una: si la carga actual (vía `datosRuteo` de sus pedidos) más la del nuevo supera la capacidad del camión en peso o volumen, se descarta (RF-03.3).
2. Puntos = recogida/entrega de cada pedido de la ruta + los del nuevo; **una** llamada `matriz(puntos)` por ruta candidata; `mejorInsercion`; se descarta si `deltaKm > maxDesvioKm` (spec §5 paso 3).
3. Se elige la de menor `deltaKm` (RF-03.4). Si ninguna califica: `buscarCamionDisponible(carga, camiones de las rutas de esa fecha)`; si es `null` → `AppError(409, "No hay un camión disponible con capacidad para este pedido en esa fecha")`; si no, ruta nueva con `[R, E]` (RF-03.5).
4. `cotizar` con la secuencia resultante; `llena` = carga/capacidad ≥ `umbralCierreCapacidad` en peso o en volumen.

`crearPedido` = `serializar(async () => { validar y resolver sucursal; plan = await planificar(); await prisma.$transaction(tx => crear Pedido → aplicarPlan → actualizar pedido con rutaId/precioCotizado) })`. Google Maps se llama **antes** de la transacción, así que un fallo no deja nada escrito.

Validación (zod + negocio): lat ∈ [-90, 90], lng ∈ [-180, 180], `volumenM3 > 0`, `pesoKg > 0`, `bultos` entero ≥ 1, `direccion` no vacía. Si origen = destino → 422 `"Origen y destino no pueden ser iguales"`. Si `ahora ≥ corteDe(fecha)` → 422 `"La fecha de recogida debe ser posterior al corte de las {horaCorte}:00 del día anterior"`.

- [ ] **Step 1: Pruebas de fechas que fallan** — `tests/fechas.test.ts`

```ts
it("parsearFecha y corteDe no se corren de día por UTC", () => {
  const f = parsearFecha("2026-12-10");
  expect(f.toISOString()).toBe("2026-12-10T00:00:00.000Z");
  const corte = corteDe(f); // HORA_CORTE=18 en TZ America/Santo_Domingo
  expect([corte.getFullYear(), corte.getMonth(), corte.getDate(), corte.getHours()]).toEqual([2026, 11, 9, 18]);
});
```

- [ ] **Step 2: Pruebas de integración que fallan** — `tests/pedidos-crear.test.ts`

```ts
it("primer pedido crea ruta nueva y paga el 100% del costo", async () => {
  const r = await post(nuevoPedido());
  expect(r.status).toBe(201);
  expect(r.body).toMatchObject({ estado: "ASIGNADO", rutaId: expect.any(Number) });
  const km = (await proveedorHaversine.matriz([origen, destino])).km[0][1];
  expect(r.body.precioCotizado).toBeCloseTo(km * 5000, 2);
});

it("segundo pedido en el camino, misma fecha → misma ruta y precio menor que solo", async () => { /* … */ });
it("misma zona pero otra fecha → otra ruta", async () => { /* … */ });
it("desvío > MAX_DESVIO_KM (pedido en otra ciudad) → ruta nueva con otro camión", async () => { /* … */ });
it("pedido que no cabe en la ruta abierta → ruta nueva", async () => { /* … */ });
it("sin camión disponible → 409 y no queda ningún Pedido en BD", async () => { /* … */ });

it("dos pedidos simultáneos que no caben juntos → ninguna ruta excede capacidad", async () => {
  // dos camiones de 10000 kg; dos pedidos de 6000 kg en paralelo
  const [a, b] = await Promise.all([post(nuevoPedido({ pesoKg: 6000 })), post(nuevoPedido({ pesoKg: 6000 }))]);
  expect(a.body.rutaId).not.toBe(b.body.rutaId);
});

it("Google Maps falla → 502 y no se guarda pedido ni ruta", async () => {
  usarProveedor({ matriz: () => Promise.reject(new AppError(502, "Error consultando Google Maps")) });
  expect((await post(nuevoPedido())).status).toBe(502);
  expect(await prisma.pedido.count()).toBe(0);
  expect(await prisma.ruta.count()).toBe(0);
  usarProveedor(null);
});

it("fecha pasada o ya cortada → 422", async () => { /* fecha = mañana, con vi.setSystemTime después de las 18:00 de hoy */ });
it("origen igual a destino → 422; pesoKg 0 → 400", async () => { /* … */ });
it("ADMIN_TRANSPORTISTA, CONDUCTOR o ADMIN_PLATAFORMA no pueden crear pedidos → 403", async () => { /* … */ });
it("CLIENTE crea en su sucursal aunque envíe otro sucursalId", async () => { /* … */ });
it("ADMIN_CLIENTE sin sucursalId → 400; con sucursal de otra empresa → 404", async () => { /* … */ });
it("el pedido guarda creadoPorId y un codigoEntrega de 6 dígitos", async () => { /* … */ });
it("crea Factura con desglose y emitidaEn null", async () => { /* … */ });

it("la respuesta incluye la evaluación: ruta lejana DESCARTADA por DESVIO y la elegida GANADORA", async () => {
  // ruta abierta en otra ciudad + ruta en el camino, misma fecha
  const { evaluacion } = (await post(nuevoPedido())).body;
  expect(evaluacion.candidatas).toEqual(expect.arrayContaining([
    expect.objectContaining({ resultado: "DESCARTADA", motivo: "DESVIO" }),
    expect.objectContaining({ resultado: "GANADORA", motivo: null }),
  ]));
  expect(evaluacion.rutaNueva).toBe(false);
});
```

- [ ] **Step 3: Ejecutar** → FAIL.
- [ ] **Step 4: Implementar** `fechas.ts`, `serializar.ts`, `pedidos.consultas.ts`, `consolidacion.service.ts`, `pedidos.service.ts` y `POST /pedidos` (`requireAuth("ADMIN_CLIENTE", "CLIENTE")`). Partir `planificar` en funciones ≤ 30 líneas (`evaluarRuta`, `rutaNueva`, `estaLlena`).
- [ ] **Step 5: Ejecutar** → PASS. Verificar la frontera de módulos (RNF-05): `grep -rnE "(prisma|tx)\.(pedido|camion|empresa|sucursal|usuario|transportista)" src/ruteo` → sin resultados. El `update` del pedido lo hace `pedidos.service.ts`.
- [ ] **Step 6: Commit** — `git commit -m "feat: creación de pedidos con consolidación por inserción más barata"`

---

### Task 10: Consultar pedidos, historial y plan de ruta (RF-02.2, 02.3, 02.4)

> **Ajuste 3FN:** `resumenesDePedidos` lee `solicitud` (precio, precio individual, distancia compartida) y `parada` RECOGIDA; ton-km = peso (t) × distancia compartida y participación = ton-km ÷ Σ ton-km de la ruta, calculados al leer. Prueba extra: "pedido creado por el Cliente Administrador aparece en su sucursal principal".

**Files:**
- Create: `src/ruteo/rutas.consultas.ts`, `tests/pedidos-consultar.test.ts`
- Modify: `src/core/pedidos/pedidos.routes.ts`, `src/core/pedidos/pedidos.service.ts`

**Interfaces:**
- Consumes: `datosRuteo` (Task 9).
- Produces:
  - `rutas.consultas.ts`: `type ParadaPlan = { orden: number; tipo: "RECOGIDA" | "ENTREGA"; pedidoId: number; lat: number; lng: number; direccion: string; horaEstimada: Date | null }`; `planDeRuta(rutaId: number): Promise<{ rutaId: number; estado: EstadoRuta; distanciaTotalKm: number; paradas: ParadaPlan[]; ocupacion: Ocupacion }>` (`Ocupacion` como en el Contrato de API, con `cargas` en orden de recogida); `resumenesDePedidos(ids: number[]): Promise<Map<number, { precioIndividual: number; tonKm: number; participacion: number; horaRecogidaEstimada: Date | null }>>` (una consulta a `Factura` + `ParadaRuta` tipo RECOGIDA), que Core usa para completar cada `PedidoDTO`.
  - `pedidos.service.ts`: `listarPedidos(u: UsuarioSesion, sucursalId?: number): Promise<PedidoDTO[]>`; `obtenerPedidoVisible(u: UsuarioSesion, pedidoId: number): Promise<PedidoDTO>` — `findFirst({ where: { id, ...filtroPedidos(u) } })`; 404 `"Pedido no encontrado"` si no existe **o** está fuera de su alcance (Tasks 11, 14 y 15 también lo usan).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("GET /pedidos lista solo los de mi empresa, más reciente primero", async () => { /* 2 propios + 1 ajeno */ });
it("GET /pedidos/:id de otra empresa → 404", async () => { /* … */ });
it("CLIENTE de la sucursal A no ve pedidos de la sucursal B (lista y detalle 404); ADMIN_CLIENTE ve ambas y filtra con ?sucursalId", async () => { /* … */ });
it("ADMIN_PLATAFORMA ve pedidos de todas las empresas; CONDUCTOR → 403", async () => { /* … */ });
it("GET /pedidos/:id devuelve estado ASIGNADO, precioIndividual, ahorro y participacion", async () => { /* … */ });
it("ocupacion: mi carga etiquetada TÚ y las demás B, C en orden de recogida", async () => { /* … */ });

it("GET /pedidos/:id/ruta: paradas ordenadas y sin direcciones ajenas", async () => {
  // empresa A y empresa B consolidadas en la misma ruta
  const r = await request(app).get(`/pedidos/${pedidoA}/ruta`).set(authA);
  expect(r.body.paradas.map((p: { orden: number }) => p.orden)).toEqual([0, 1, 2, 3]);
  const ajenas = r.body.paradas.filter((p: { propia: boolean }) => !p.propia);
  expect(ajenas).toHaveLength(2);
  ajenas.forEach((p: object) => expect(p).not.toHaveProperty("direccion"));
});
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** `GET /pedidos`, `GET /pedidos/:id` y `GET /pedidos/:id/ruta` (`requireAuth("ADMIN_CLIENTE", "CLIENTE", "ADMIN_PLATAFORMA")`). La ruta HTTP marca `propia = parada.pedidoId === id`; salvo para ADMIN_PLATAFORMA, quita `direccion` y `pedidoId` de las demás paradas y pone `etiqueta: "TÚ"` en las cargas propias y `"B"`, `"C"`… en las ajenas.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(core): historial, detalle y plan de ruta del pedido"`

---

### Task 11: Cierre de ruta, horarios y factura (RF-04.3, RF-05.1–05.4)

> **Ajuste 3FN:** cerrar = `estado_ruta = PROGRAMADA`, horas de parada, `fecha_llegada_estimada` final y **crear la `factura`** de cada pedido (`subtotal` = precio cotizado, `itbis` = subtotal × `ITBIS`, `total`, `estado = EMITIDA`) y `estado_solicitud = PROGRAMADO`. `FacturaDTO.numero` = `REC-` + `num_factura` con 4 dígitos y el desglose agrega `itbis` y `total`. Se agrega `PATCH /rutas/:id {conductorId}` (AT) con sus pruebas (conductor ajeno → 404; ruta en curso o conductor ocupado ese día → 409).

**Files:**
- Create: `src/ruteo/cierre.service.ts`, `src/ruteo/rutas.routes.ts`, `tests/cierre.test.ts`, `tests/factura.test.ts`
- Modify: `src/core/pedidos/pedidos.service.ts`, `src/core/pedidos/pedidos.routes.ts`, `src/ruteo/rutas.consultas.ts`, `src/app.ts`

**Interfaces:**
- Consumes: `datosRuteo`, `resumenesDePedidos`, `obtenerPedidoVisible` (Tasks 9–10); `rutasVisibles` (Task 3); `obtenerProveedor` (Task 6); `aHoraLocal`, `corteDe`, `serializar` (Task 9). Core agrega en lote: `marcarProgramados(tx, ids)`, `pedidosDeRutas`, `contactosDePedidos`, `camionesPorPlaca`, `conductoresPorId`, `conductorDelTransportista`.
- Produces:
  - `cerrarRuta(rutaId: number, ahora: Date): Promise<boolean>` — idempotente: si la ruta no está `ABIERTA` (o no tiene pedidos) no hace nada y devuelve `false`.
  - `cerrarRutasVencidas(ahora: Date): Promise<number>` — cierra (por la cola de `serializar`) las `ABIERTA` con `corteDe(fechaRecogida) ≤ ahora` y devuelve cuántas cerró de verdad. Si falla una ruta, se registra en log y sigue con las demás.
  - `rutas.consultas.ts`: `facturaDePedido(pedidoId: number, rutaId: number | null)` — factura y datos de la ruta (core arma el `FacturaDTO`); 409 `"La factura se emite cuando la ruta cierra"` si no hay factura; `listarRutas(filtro: Prisma.RutaWhereInput /* rutasVisibles(u) */, fecha?: "YYYY-MM-DD"): Promise<RutaDTO[]>` (consultas en lote, número fijo sin importar cuántas rutas; `RutaDTO = { id, estado, fechaRecogida, placa, conductor: { nombre, telefono } | null, distanciaTotalKm, costoPorKm?, costoTotal?, horaSalida: string, capacidadPesoKg, capacidadVolumenM3, paradas: (ParadaPlan & { pesoKg: number; volumenM3: number; estadoPedido: EstadoPedido; contacto: { empresa: string; sucursal: string; telefono: string } })[] }`; `contacto` = razón social de la empresa, nombre de la sucursal y teléfono del usuario que creó el pedido (o `""`); `fechaRecogida` = día local de `fechaSalida`, `horaSalida` = ISO de `fechaSalida`; sin `codigoEntrega`; la pantalla 13 de Figma calcula el orden de carga LIFO a partir de `paradas`).
  - `FacturaDTO = { numero: string /* "REC-" + num_factura (id de la factura) con 4 dígitos, p. ej. REC-0142 */; emitidaEn: string; pedido: PedidoDTO; empresa: { nombre, rnc }; ruta: { id, placa, fechaRecogida: "YYYY-MM-DD" }; desglose: { distanciaPedidoKm, tonKm, costoRuta /* costo_total_ruta */, participacion, precio /* subtotal */, precioIndividual, ahorro, itbis, total } }`.

`cerrarRuta`: se pide la matriz de las paradas en orden y se parte de `t = aHoraLocal(fechaRecogida, horaSalida)`. La parada 0 recibe `t`; para cada parada i se hace `t += minutos[i-1][i] + minutosPorParada` (RF-05.4). En una transacción: `horaEstimada` de cada parada, `Ruta.estado = PROGRAMADA` (con `updateMany` condicionado a `ABIERTA`), `llegadaEstimada` = última parada + `minutosPorParada`, una `Factura` por pedido (`emitidaEn = ahora`) y `marcarProgramados(tx, ids)`. El orden de paradas ya es LIFO desde la inserción (RF-05.3) y el camión reservado queda confirmado (RF-05.2).

Integración en `crearPedido` (Task 9): si `plan.llena`, después de la transacción y dentro de `serializar` se hace `await cerrarRuta(rutaId, new Date())`. Si falla, `console.error` y el pedido igual responde 201 (el job cerrará la ruta).

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("cerrarRuta asigna horas crecientes desde HORA_SALIDA y programa los pedidos", async () => {
  // dos pedidos consolidados para la fecha F
  await cerrarRuta(rutaId, new Date());
  const paradas = await prisma.paradaRuta.findMany({ where: { rutaId }, orderBy: { orden: "asc" } });
  expect(paradas[0].horaEstimada!.getHours()).toBe(7);
  for (let i = 1; i < paradas.length; i++)
    expect(paradas[i].horaEstimada!.getTime()).toBeGreaterThan(paradas[i - 1].horaEstimada!.getTime());
  expect((await prisma.pedido.findMany()).every(p => p.estado === "PROGRAMADO")).toBe(true);
});

it("pedido que llena ≥ 90% del camión cierra la ruta al crearse", async () => { /* camión de 1000 kg, pedido de 950 kg */ });
it("ruta cerrada no recibe nuevos pedidos (el siguiente va a otra ruta)", async () => { /* … */ });
it("cerrarRutasVencidas cierra solo las rutas con corte ≤ ahora", async () => { /* rutas para F y F+1, ahora = corte de F */ });
it("cerrarRuta es idempotente", async () => { /* dos llamadas: horas y facturas no cambian */ });

it("factura: 409 antes del cierre; después incluye número y desglose", async () => {
  expect((await getFactura(pedidoId)).status).toBe(409);
  await cerrarRuta(rutaId, new Date());
  const f = await getFactura(pedidoId);
  expect(f.body).toMatchObject({ numero: "REC-0001", desglose: { participacion: 1 } });
});
it("factura de pedido ajeno → 404", async () => { /* … */ });
it("GET /rutas (ADMIN_TRANSPORTISTA) lista solo rutas de su flota con costos y paradas", async () => { /* … */ });
it("GET /rutas (CONDUCTOR) lista solo las de su camión, sin costoPorKm/costoTotal ni codigoEntrega; sin camión → []", async () => { /* … */ });
it("GET /rutas?fecha= filtra por fecha; ADMIN_PLATAFORMA ve todas", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** `cierre.service.ts`, `facturaDePedido`, `listarRutas`, `GET /pedidos/:id/factura` (Core verifica la pertenencia y luego llama a ruteo), `GET /rutas` (`requireAuth("ADMIN_TRANSPORTISTA", "CONDUCTOR", "ADMIN_PLATAFORMA")`; usa `rutasVisibles` y borra `costoPorKm`/`costoTotal` si el rol es CONDUCTOR) y el cierre por capacidad en `crearPedido`.
- [ ] **Step 4: Ejecutar** → PASS (todas las pruebas, incluidas las de Task 9).
- [ ] **Step 5: Commit** — `git commit -m "feat(ruteo): cierre de rutas, horarios estimados y facturas"`

---

### Task 12: Notificaciones y jobs (RF-06.1, RNF-06)

> **Ajuste 3FN:** "ya notificado" = existe una `notificacion` tipo `RECORDATORIO_RECOGIDA` para la solicitud; se inserta después de enviar el correo. Cada correo de las Tareas 13–15 también deja su fila en `notificacion`.

**Files:**
- Create: `src/notificaciones/notificaciones.service.ts`, `src/jobs.ts`, `src/admin.routes.ts`, `tests/notificaciones.test.ts`
- Modify: `src/core/pedidos/pedidos.consultas.ts`, `src/app.ts`, `src/index.ts`

**Interfaces:**
- Consumes: `enviarCorreo` (Task 4); `cerrarRutasVencidas` (Task 11); `planDeRuta` (Task 10); `aHoraLocal`, `corteDe` (Task 9).
- Produces:
  - `pedidos.consultas.ts`: `pendientesDeNotificar(hasta: Date): Promise<{ id: number; rutaId: number; emailCreador: string; nombreEmpresa: string; origenDireccion: string; codigoEntrega: string; fechaRecogida: Date }[]>` — pedidos `PROGRAMADO` con `rutaId`, sin `notificacion` `RECORDATORIO_RECOGIDA` y `fechaRecogida ≤ hasta`.
  - `notificaciones.service.ts`: `registrarNotificacion({ pedidoId, tipo, mensaje, ahora })` (inserta la fila en `notificacion`; la reutilizan las Tareas 13–15).
  - `enviarNotificacionesPendientes(ahora: Date): Promise<{ enviadas: number; fallidas: number }>` — `hasta` = la fecha de mañana según `ahora`. Por cada pedido: toma la hora de su parada RECOGIDA, llama a `enviarCorreo` y luego a `registrarNotificacion`. Si el correo falla: `console.error`, suma a `fallidas` y sigue con el siguiente.
  - `ejecutarJobs(ahora?: Date): Promise<{ rutasCerradas: number; enviadas: number; fallidas: number }>` (primero cierra, después notifica); `iniciarJobs(intervaloMs = 60_000): NodeJS.Timeout` (atrapa y registra cualquier error).
  - `POST /admin/jobs/ejecutar` `{ ahora?: string ISO }` — se monta solo si `NODE_ENV !== "production"`. Sirve para la demo: permite simular "el día anterior".

Correo (copia de la pantalla 15 de Figma): asunto `"Mañana recogemos tu pedido PED-0142 · hora estimada 07:55"` (código con 4 dígitos, hora `HH:mm`); el texto incluye la hora estimada, la fecha larga (`"miércoles 18 de noviembre de 2026"`, `toLocaleDateString("es-DO", { dateStyle: "full" })`), el pedido, la dirección de recogida, `R-0031 · N paradas`, el **código de entrega** con la línea `"Entrégale este código a quien reciba la mercancía; el conductor lo pedirá al entregar."` y la línea `"La hora es estimada y se calculó al cerrar la ruta."`. Se envía a quien creó el pedido.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

it("un día antes envía un correo por pedido y no lo repite", async () => {
  // pedido programado para F (ruta cerrada)
  const ahora = new Date(F.getUTCFullYear(), F.getUTCMonth(), F.getUTCDate() - 1, 19);
  expect(await enviarNotificacionesPendientes(ahora)).toEqual({ enviadas: 1, fallidas: 0 });
  expect(vi.mocked(enviarCorreo)).toHaveBeenCalledWith(expect.objectContaining({ para: "a@ozama.do" })); // quien creó el pedido
  expect(vi.mocked(enviarCorreo).mock.calls[0][0].asunto).toBe("Mañana recogemos tu pedido PED-0001 · hora estimada 07:00");
  expect(await enviarNotificacionesPendientes(ahora)).toEqual({ enviadas: 0, fallidas: 0 });
});

it("dos días antes no envía nada", async () => { /* … */ });

it("SMTP falla → fallidas 1, ruta sigue PROGRAMADA y se reintenta luego", async () => {
  vi.mocked(enviarCorreo).mockRejectedValueOnce(new Error("SMTP down"));
  expect(await enviarNotificacionesPendientes(ahora)).toEqual({ enviadas: 0, fallidas: 1 });
  expect((await prisma.ruta.findFirstOrThrow()).estado).toBe("PROGRAMADA");
  expect(await enviarNotificacionesPendientes(ahora)).toEqual({ enviadas: 1, fallidas: 0 });
});

it("POST /admin/jobs/ejecutar con ahora = corte cierra la ruta y notifica", async () => {
  const r = await request(app).post("/admin/jobs/ejecutar").send({ ahora: corteDe(F).toISOString() });
  expect(r.body).toEqual({ rutasCerradas: 1, enviadas: 1, fallidas: 0 });
});
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** el servicio, los jobs y la ruta admin; en `index.ts` llamar a `iniciarJobs()` después de `listen`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Probar a mano** con Mailtrap: `docker compose up`, crear un pedido vía API y llamar a `POST /admin/jobs/ejecutar` con `ahora` = corte → el correo aparece en el inbox de Mailtrap.
- [ ] **Step 6: Commit** — `git commit -m "feat: notificación de recogida por correo y jobs programados"`

---

### Task 13: Administrador de plataforma: aprobación de transportistas

> **Ajuste 3FN:** el transportista no tiene teléfono ni documento: la lista y A3 muestran razón social, RNC, contacto, correo, provincia y dirección. El correo de aprobación va a `correo_transportista` y a sus usuarios Transportista Admin.

**Files:**
- Create: `src/admin/transportistas.routes.ts`, `src/core/transportistas/transportistas.service.ts`, `tests/aprobacion.test.ts`
- Modify: `src/app.ts`

**Interfaces:**
- Consumes: `enviarCorreo` (Task 4); `requireAuth` (Task 3).
- Produces:
  - `transportistas.service.ts`: `listarTransportistas(estado?: EstadoTransportista)` (con conteo de camiones, más antiguo primero); `revisarTransportista(id: number, estado: "APROBADO" | "RECHAZADO"): Promise<void>` — solo si está `PENDIENTE` (si no, 409 "El transportista ya fue revisado"; 404 si no existe); guarda `estado`, y después de guardar envía a `correo_transportista` y a cada `ADMIN_TRANSPORTISTA` del transportista (sin duplicados): `"Tu cuenta de transportista fue aprobada"` (ya puede recibir rutas) o `"Tu cuenta de transportista no fue aprobada"` (con el correo de contacto de la plataforma, `config.smtp.from`). Si el correo falla: `console.error`, la decisión queda guardada.
  - `GET /admin/transportistas`, `PATCH /admin/transportistas/:id` (`requireAuth("ADMIN_PLATAFORMA")`). Ver todos los pedidos, rutas e incidencias no necesita rutas nuevas: `GET /pedidos`, `GET /rutas` y `GET /incidencias` ya responden según el rol.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("lista PENDIENTES y al aprobar el transportista sus camiones entran a la consolidación", async () => {
  const { token: at } = await crearTransportista(app, { aprobado: false });
  await crearCamion(app, at);
  const { token: ap } = await crearUsuario("ADMIN_PLATAFORMA", {});
  const l = await request(app).get("/admin/transportistas?estado=PENDIENTE").set(auth(ap));
  expect(l.body).toEqual([expect.objectContaining({ estado: "PENDIENTE", camiones: 1 })]);
  expect((await post(nuevoPedido())).status).toBe(409); // sin camión aprobado
  expect((await request(app).patch(`/admin/transportistas/${l.body[0].id}`).set(auth(ap)).send({ estado: "APROBADO" })).status).toBe(204);
  expect(vi.mocked(enviarCorreo).mock.lastCall![0].asunto).toBe("Tu cuenta de transportista fue aprobada");
  expect((await post(nuevoPedido())).status).toBe(201);
});
it("rechazar envía el correo de rechazo y no habilita camiones", async () => { /* … */ });
it("otro rol → 403; estado inválido → 400; id inexistente → 404", async () => { /* … */ });
it("SMTP caído al aprobar → 204 igual y queda APROBADO", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(admin): aprobación de transportistas con aviso por correo"`

---

### Task 14: Conductor: recogidas, entregas e incidencias

> **Ajuste 3FN:** la recogida y la entrega llenan `parada.hora_real_parada` y cambian `estado_solicitud` y `estado_ruta` en la misma transacción (decisión 6). La entrega crea `confirmacion_entrega` (+ `foto_entrega` con ruta, tipo y tamaño si hay foto); el código se valida con `codigoEntrega(pedidoId)`. La incidencia lleva `pedidoId` y `tipoId` obligatorios (decisión 7), `requiere_reasignacion`, lat/lng opcionales, estado `ABIERTA`; el conductor y la ruta se deducen del pedido. Resolver llena `id_admin_incidencia`, `fecha_resolucion` y `nota_resolucion`. Se agrega `GET /tipos-incidencia`.

**Figma:** 13b Ruta en curso, 13c Confirmar entrega, 13d Reportar incidencia, C1 Mis rutas.

**Files:**
- Create: `src/core/pedidos/operacion.service.ts`, `src/lib/archivos.ts`, `src/ruteo/progreso.ts`, `src/ruteo/incidencias.service.ts`, `src/ruteo/incidencias.routes.ts`, `tests/operacion.test.ts`, `tests/incidencias.test.ts`, `tests/progreso.test.ts`
- Modify: `src/core/pedidos/pedidos.routes.ts`, `src/core/pedidos/pedidos.consultas.ts`, `src/ruteo/rutas.consultas.ts`, `src/lib/correo.ts`, `src/app.ts`

**Interfaces:**
- Consumes: `rutasVisibles`, `filtroPedidos` (Task 3); `obtenerPedidoVisible` (Task 10); `enviarCorreo` (Task 4); `registrarNotificacion` (Task 13); `pedidosDeRuta`, `contactosDePedidos` (Task 11).
- Produces:
  - `enviarCorreo` acepta `adjuntos?: { nombre: string; ruta: string }[]` (para la foto de entrega).
  - `src/lib/archivos.ts`: `guardarImagen(dataUrl: string): Promise<{ nombre; tipo; tamanoBytes }>` — solo `data:image/jpeg` o `data:image/png` en base64, ≤ 10 MB decodificado (si no, `AppError(400, "La foto debe ser JPG o PNG de hasta 10 MB")`); la escribe en `config.uploadsDir` como `crypto.randomUUID()` + extensión y devuelve nombre, tipo MIME y tamaño (para `foto_entrega`). `rutaImagen(nombre): string` (con `path.basename`); `borrarImagen(nombre): Promise<void>`. Comentario `shortcut: base64 en JSON pesa +33 %; si las fotos crecen, pasar a multipart y almacenamiento de objetos`.
  - `rutas.consultas.ts`: `completarParada(tx, { rutaId, pedidoId, tipo }, ahora): Promise<void>` (la llama Core dentro de su transacción: llena `horaReal` de la parada y pasa la ruta `PROGRAMADA → EN_CURSO`, y a `COMPLETADA` con `llegadaReal` cuando no quedan paradas sin hora real); `rutaDePedidoVisible(pedidoId, filtro): Promise<Ruta | null>` (la ruta del pedido si cumple `rutasVisibles(u)`). `horasDeRecogida` devuelve `{ estimada, real }` (el `recogidoEn` del `PedidoDTO` es la hora real de la parada de recogida; no hay columna `recogidoEn`).
  - `src/ruteo/progreso.ts` (función pura): `estadoOperativo(estado: EstadoRuta, paradas: { completadaEn: string | null }[]): { estadoOperativo: EstadoOperativo; progreso: { hechas: number; total: number } }` (estado guardado; `ABIERTA` → EN_CONSOLIDACION). `listarRutas`/`rutasDTO` y `planDeRuta` lo agregan a sus DTO, con `completadaEn` por parada.
  - `operacion.service.ts`:
    - `confirmarRecogida(u, pedidoId, ahora)` — 404 si no va en una ruta del conductor; 409 `"La ruta aún no está cerrada"` (ruta `ABIERTA`) o `"El pedido ya fue recogido"`; en una transacción `updateMany({ where: { id, estado: "PROGRAMADO" } })` → `EN_TRANSITO` y `completarParada(RECOGIDA)`; si actualizó 0 filas → 409. Después, correo "Recogimos tu pedido PED-0142" con el código de entrega (la pantalla 13c dice que el cliente lo recibe al salir el camión).
    - `confirmarEntrega(u, { pedidoId, codigo, recibidoPor, bultosCompletos, nota?, foto? }, ahora)` — 404 igual; 409 si no está `EN_TRANSITO`; 422 `"Código de entrega incorrecto"` (`timingSafeEqual`); guarda la foto (si hay) **antes** de la transacción `updateMany({ where: { id, estado: "EN_TRANSITO" } })` → `ENTREGADO` + `confirmacion_entrega` (+ `foto_entrega`) + `completarParada(ENTREGA)`; si actualizó 0 filas, borra la foto y responde 409. Después, correo "Tu pedido PED-0142 fue entregado" con hora, `recibidoPor`, bultos ("completos" o "incompletos: revisa con el transportista"), nota y la foto adjunta.
    - Los correos se envían tras el commit con `avisarCreadores` (notificaciones; registra `RECOGIDA`/`ENTREGA` por pedido); los que fallan se registran en log (ids y mensaje, nunca correos); la operación queda hecha.
  - `incidencias.service.ts`: `reportar(u, input: { pedidoId; tipoId; detalle; requiereReasignacion; lat?; lng? })` (404 `"Pedido no encontrado"` si el pedido no va en una ruta suya; 400 `"Tipo de incidencia inválido"`) y, después de guardar, correo a cada `ADMIN_PLATAFORMA` y a quien creó cada pedido aún no entregado de la ruta (registra `INCIDENCIA`): "Incidencia en la ruta R-0026: Avería del vehículo" con el detalle y "Te avisaremos la nueva hora". `listarIncidencias(u, soloAbiertas)` (AP todas, AT las de su flota, CO las de sus rutas; más reciente primero; con `paradasPendientes` y `clientesAfectados`); `resolverIncidencia(u, { id, nota? }, ahora)` (idempotente; llena el admin, la fecha y la nota). `tiposIncidencia()` para `GET /tipos-incidencia`.
  - Rutas: `POST /pedidos/:id/recogida`, `POST /pedidos/:id/entrega` (`requireAuth("CONDUCTOR")`), `GET /pedidos/:id/foto-entrega` (`obtenerPedidoVisible` + `res.sendFile`), `POST/GET /incidencias`, `PATCH /incidencias/:id`, `GET /tipos-incidencia`. En `app.ts`, `express.json({ limit: "15mb" })` con el comentario `shortcut: límite alto para todas las rutas por la foto en base64; con multipart vuelve a 100kb`.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
const FOTO = "data:image/jpeg;base64," + Buffer.from("jpeg-falso").toString("base64");

it("estadoOperativo: estado guardado y paradas hechas", () => {
  expect(estadoOperativo("EN_CURSO", [{ completadaEn: "2026-11-26T12:00:00.000Z" }, { completadaEn: null }])).toEqual({ estadoOperativo: "EN_CURSO", progreso: { hechas: 1, total: 2 } });
  // ABIERTA → EN_CONSOLIDACION; PROGRAMADA → PROGRAMADA; COMPLETADA → COMPLETADA
});

it("recoger y entregar: EN_TRANSITO → ENTREGADO, parada hecha, foto visible y dos correos", async () => {
  // pedido en ruta PROGRAMADA (cerrada) del conductor
  expect((await request(app).post(`/pedidos/${pedidoId}/recogida`).set(auth(conductor))).status).toBe(204);
  const r = await request(app).post(`/pedidos/${pedidoId}/entrega`).set(auth(conductor))
    .send({ codigo, recibidoPor: "María Rosario", bultosCompletos: true, nota: "Almacén 2", foto: FOTO });
  expect(r.status).toBe(204);
  const p = await request(app).get(`/pedidos/${pedidoId}`).set(auth(cliente));
  expect(p.body).toMatchObject({ estado: "ENTREGADO", entrega: { recibidoPor: "María Rosario", bultosCompletos: true, tieneFoto: true } });
  expect((await request(app).get(`/pedidos/${pedidoId}/foto-entrega`).set(auth(cliente))).status).toBe(200);
  expect(vi.mocked(enviarCorreo).mock.calls.map(c => c[0].asunto)).toEqual(["Recogimos tu pedido PED-0001", "Tu pedido PED-0001 fue entregado"]);
});
it("entrega sin foto también vale", async () => { /* … */ });
it("entregar sin haber recogido → 409; recoger dos veces → 409; ruta ABIERTA → 409", async () => { /* … */ });
it("código incorrecto → 422, sigue EN_TRANSITO y no queda foto en disco", async () => { /* … */ });
it("pedido de otro conductor → 404", async () => { /* … */ });
it("foto que no es JPG/PNG o > 10 MB → 400; recibidoPor vacío → 400", async () => { /* … */ });
it("dos entregas simultáneas → una 204 y otra 409", async () => { /* Promise.all */ });
it("GET /rutas del conductor muestra EN_CURSO con progreso 2 de 4", async () => { /* … */ });

// tests/incidencias.test.ts
it("reportar avisa a los admins de plataforma y a los clientes con pedidos sin entregar (no a los ya entregados)", async () => { /* … */ });
it("AT y AP la ven con paradasPendientes y clientesAfectados; otro transportista no", async () => { /* … */ });
it("pedido de una ruta ajena → 404; tipo inválido → 400; ADMIN_CLIENTE → 403", async () => { /* … */ });
it("ADMIN_PLATAFORMA la resuelve y sale de ?abiertas=true", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** En `tests/setup.ts`, `UPLOADS_DIR` apunta a un directorio temporal que se vacía en `beforeEach`. Partir `confirmarEntrega` en `validarEntrega` + `guardarEntrega` + `avisarEntrega` para quedar en ≤ 30 líneas.
- [ ] **Step 4: Ejecutar** → PASS. Verificar de nuevo la frontera RNF-05 (grep de la Tarea 9).
- [ ] **Step 5: Commit** — `feat(backend): recogida y entrega del conductor con progreso de la ruta` y `feat(backend): incidencias del conductor y su resolución`

---

### Task 15: Reasignar la ruta a otro camión por incidencia

> **Ajuste 3FN:** reasignar cambia `ruta.placa_vehiculo_ruta` **y** `ruta.id_conductor_ruta` (un conductor libre del transportista del camión nuevo) y pone la incidencia en `EN_PROCESO`. El cuerpo es `{placa}`. No hay columna para el camión anterior: queda registrado en la `nota_resolucion` y en la `notificacion` `CAMBIO_CAMION`.

**Figma:** A6 Incidencias, botón "Reasignar pedidos".

**Files:**
- Create: `src/ruteo/reasignacion.service.ts`, `tests/reasignacion.test.ts`
- Modify: `src/ruteo/incidencias.routes.ts`, `src/ruteo/incidencias.service.ts` (exporta `obtenerIncidencia`), `src/core/camiones/camiones.service.ts`

**Interfaces:**
- Consumes: `camionesDisponibles` (core); `horasDeParadas`, `medir` (Task 9/11); `pedidosDeRuta`, `datosRuteo`, `contactosDePedidos`, `correosDeCreadores`, `rutasDePedidos` (core); `serializar`; `enviarCorreo`; `registrarNotificacion`.
- Produces:
  - Core: `camionesDisponibles({ carga, excluirPlacas, fecha })` → todos los candidatos `{ camion, transportista, conductor: { id, nombre } }[]` (transportista `APROBADO`, capacidad ≥ carga, camión sin ruta ese día y un conductor libre del transportista; mayor capacidad primero). `buscarCamionDisponible` = el primero.
  - `GET /incidencias/:id/camiones` (AP) → `{ placa, transportista, capacidadPesoKg, capacidadVolumenM3, conductorLibre: { id, nombre } }[]`: excluye el camión actual y pide capacidad solo para la carga **aún no entregada**. 404 si no existe la incidencia; 409 `"La ruta no admite reasignación"` si no tiene pedido/ruta o la ruta no está `PROGRAMADA`/`EN_CURSO`.
  - `POST /incidencias/:id/reasignar` (AP) `{ placa }` → `IncidenciaDTO` (con el camión, transportista y conductor nuevos; `estado: EN_PROCESO`), dentro de `serializar`. 409 `"La incidencia ya fue reasignada o resuelta"` si no está `ABIERTA`; 409 `"La ruta no admite reasignación"`; 409 `"El camión no tiene espacio o ya tiene ruta ese día"` si la placa no está entre las opciones. En una transacción: `updateMany` con guarda `estado = ABIERTA` → `EN_PROCESO`, `adminId` y `notaResolucion = "Reasignada: camión <vieja> → <nueva>"`; la ruta cambia `camionPlaca`, `conductorId` y `llegadaEstimada`; nuevas `horaEstimada` para las paradas sin `horaReal` con `horasDeParadas` desde la última parada hecha (o la primera pendiente), saliendo a `max(ahora + MINUTOS_TRASBORDO, fechaSalida)`. Después del commit, un correo por pedido sin entregar a quien lo creó: "Cambio de camión en tu pedido PED-0142", con la placa nueva y la hora de su próxima parada (recogida si `PROGRAMADO`, entrega si `EN_TRANSITO`), y `notificacion` `CAMBIO_CAMION`. Un fallo de correo solo va al log (sin correos).
  - Decisión de diseño (tesis): se cambia el camión de **toda** la ruta (el nuevo pasa a buscar la carga y sigue el mismo orden), el precio de cada pedido no cambia (RF-04.2) y `Ruta.costoTotal` tampoco (`shortcut: el costo real del trasbordo no se registra; si hace falta, agregar costoTrasbordo a la ruta`).

- [x] **Pruebas** (`tests/reasignacion.test.ts`): reasignar mueve la ruta, recalcula solo las pendientes (≥ ahora + 60 min, o ≥ la salida si la ruta aún no sale) y avisa solo a los pedidos sin entregar; el conductor nuevo ve la ruta en `GET /rutas` y el viejo no; opciones excluyen el actual, ocupados, sin capacidad y no aprobados, y cuentan solo la carga sin entregar; cada 409, 404, 400 y 403; dos reasignaciones simultáneas → una 200 y una 409; correo caído → la reasignación queda y el log no lleva correos.
- [x] **Commit** — `feat(backend): reasignación de camión por incidencia`

---

### Task 16: Paneles: empresa (con ahorro) y plataforma

> **Ajuste 3FN:** "usuarios" por sucursal = `usuario_cliente` con esa sucursal; la ocupación media usa `peso_ocupado`/`volumen_ocupado` de la ruta contra las capacidades del vehículo.

**Figma:** 05 Panel (sucursal), CA1 Panel de la empresa, A1 Admin · Panel.

**Files:**
- Create: `src/core/panel/panel.routes.ts`, `src/core/panel/panel.service.ts`, `tests/panel.test.ts`
- Modify: `src/ruteo/rutas.consultas.ts`, `src/core/pedidos/pedidos.service.ts` (exporta `buscarPedidos`), `src/app.ts`

**Interfaces:**
- Consumes: `filtroPedidos` (Task 3); `PedidoDTO` vía `buscarPedidos` (Task 10); `listarRutas` y `camionesPorPlaca` (Task 11); `listarTransportistas` (Task 13); `listarIncidencias(u, true)` (Task 14).
- Produces:
  - `rutas.consultas.ts`: `ocupacionMedia(rutaIds: number[] | null): Promise<number>` — promedio de `max(pesoOcupado/capacidadPeso, volumenOcupado/capacidadVolumen)` de esas rutas (`null` = todas; capacidades de `camionesPorPlaca`; sin rutas → 0; 4 decimales). Los precios salen de `solicitud` (`precioCotizado`, `precioIndividual`), que Core lee directo y suma en memoria.
  - `GET /panel/empresa` (`requireAuth("ADMIN_CLIENTE", "CLIENTE")`) → `PanelEmpresaDTO`. Activo = estado ≠ ENTREGADO. `gastoMes`/`ahorroMes` = pedidos creados en el mes actual (hora local). `ahorroTotal = individualTotal − precioTotal` de todos sus pedidos (el ahorro se congela al asignar, RF-04.2). Para AC: `usuarios` y `porSucursal` (una fila por sucursal, también las que no tienen pedidos). `recientes` = 4.
  - `GET /panel/plataforma` (`requireAuth("ADMIN_PLATAFORMA")`) → `PanelPlataformaDTO` ("Requiere tu atención": transportistas pendientes con el más antiguo, incidencias abiertas con la última; "Rutas de hoy" = `listarRutas({}, fechaLocal(ahora))`).
  - Montos redondeados a 2 decimales al final, no por fila.

- [ ] **Step 1: Escribir las pruebas que fallan**

```ts
it("CLIENTE ve solo su sucursal; ADMIN_CLIENTE ve la empresa con porSucursal y usuarios", async () => {
  // 2 pedidos en sucursal A, 1 en B, consolidados
  const a = await request(app).get("/panel/empresa").set(auth(clienteA));
  const e = await request(app).get("/panel/empresa").set(auth(adminCliente));
  expect(a.body.pedidosActivos).toBe(2);
  expect(a.body).not.toHaveProperty("porSucursal");
  expect(e.body.porSucursal.map((s: { pedidosActivos: number }) => s.pedidosActivos)).toEqual([2, 1]);
  expect(e.body.ahorroTotal).toBeCloseTo(e.body.individualTotal - e.body.gastoMes, 2); // todos son de este mes
});
it("gastoMes y ahorroMes ignoran pedidos de meses anteriores", async () => { /* vi.setSystemTime */ });
it("sin pedidos → todo 0, ocupación 0 y la sucursal sale igual en porSucursal", async () => { /* … */ });
it("panel de plataforma cuenta pendientes, incidencias abiertas y rutas de hoy; otros roles → 403", async () => { /* … */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat: paneles de empresa (con ahorro) y de plataforma"`

---

### Task 17: Datos de demostración y alta de usuarios por SQL

Los datos ya están en `db/init/02_plataforma_logistica_seed.sql` (corregidos y probados en Postgres 16 el 2026-11-25) y Docker los carga solo. Todas las claves son `demo1234`. Cuentas demo (sin dos pasos): `andrea.cabrera@plataformalog.do` (admin plataforma), `maria.rodriguez@districaribe.do` (Cliente Administrador, Sede Central), `kelvin.sosa@districaribe.do` (Cliente Operador, Almacén Herrera, misma empresa), `ramon.duarte@transduarte.do` (Transportista Admin), `juan.perez@transduarte.do` (conductor), `julio.almonte@transcibao.do` (admin de Transportes del Cibao, `PENDIENTE`), `edwin.tavarez@transcibao.do` (conductor de Transportes del Cibao, para que sus camiones se puedan usar al aprobarlo). Para la demo: ruta 6 (Santo Domingo → Santiago, 2 dic, `ABIERTA`, con la incidencia de frenos que pide reasignación) y ruta 7 (Santiago → Santo Domingo, 5 dic, `ABIERTA`). `foto_entrega.tipo_foto` usa las categorías `CARGA`, `FIRMA`, `DANO`; la foto de 13c se guarda como `CARGA`.

**Files:**
- Create: `db/crear-usuario.sql` (plantilla comentada para dar de alta Cliente Operador, conductor y admin de plataforma, con un `INSERT` por tabla de usuario; la clave con `crypt('ClaveTemporal1', gen_salt('bf', 10))` tras `CREATE EXTENSION IF NOT EXISTS pgcrypto;`, o el hash de `demo1234` del seed; para un conductor, primero `conductor` y luego `usuario_conductor` con `id_conductor_transportista`), `tests/seed.test.ts`

- [ ] **Step 1: Prueba que falla** — `tests/seed.test.ts` aplica `db/init/02_…sql` a la BD de pruebas (con `prisma db execute`) y verifica: login 200 con cada cuenta demo y `demo1234`; `Transportes del Cibao` en `PENDIENTE` y sus camiones nunca elegidos al consolidar; un pedido nuevo Santo Domingo → Santiago para el 2 de diciembre (con `vi.setSystemTime` antes del corte) se consolida en la ruta 6.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** lo que falte para que pase y la plantilla (la plantilla se prueba en la misma `tests/seed.test.ts`: se aplica a la BD de pruebas y se entra con cada cuenta que crea; nunca se corre contra la BD de desarrollo).
- [ ] **Step 4: Ejecutar** `npm test` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "chore(db): plantilla de alta de usuarios y prueba del seed"`

---

### Task 18: Seguimiento del camión: última ubicación conocida (RF-07.5)

**Files:**
- Create: `db/cambios/2026-12-14-posicion-ruta.sql`, `src/ruteo/seguimiento.ts`, `tests/seguimiento.test.ts`
- Modify: `db/init/01_plataforma_logistica_3FN.sql` y `prisma/schema.prisma` (tabla `posicion_ruta`), `src/ruteo/rutas.routes.ts`, `src/core/pedidos/pedidos.routes.ts`, `src/ruteo/rutas.consultas.ts`, `src/core/pedidos/cancelacion.service.ts`, `src/ruteo/reasignacion.service.ts`

**Interfaces:**
- Consumes: `filtroPedidos`, `rutasVisibles` (alcance); `limitar` (`http/limite.ts`).
- Produces: `POST /rutas/:id/iniciar`, `PUT /rutas/:id/posicion`, `GET /rutas/:id/posicion`, `GET /pedidos/:id/posicion` (ver el contrato); `olvidarPosicion(tx, rutaId)`, que borra la fila al completar o cancelar la ruta y al reasignarla a otro camión. Una fila por ruta (upsert), sin historial; la hora es la del servidor al recibirla. Las coordenadas no van a ningún log (la línea de la petición lleva la ruta con `:id`, sin cuerpo).

- [x] **Pruebas** (`tests/seguimiento.test.ts`): iniciar pasa a `EN_CURSO` (idempotente; 404 ruta ajena, 403 otros roles, 409 abierta o completada; la recogida sin iniciar sigue funcionando); guarda solo la última; 409 fuera de `EN_CURSO`; 404 conductor de otra ruta; 403 otros roles; 400 coordenadas inválidas; 429 en el 9.º envío; se borra al completar; el cliente la ve hasta que se entrega su pedido (también antes de su recogida), pedido ajeno 404, null antes de salir; plataforma y transportista dueño la ven, otro transportista 404; la hora vieja se devuelve tal cual; los logs no llevan coordenadas.
- [x] **Commit** — `feat(backend): última ubicación conocida del camión de una ruta en curso`

---

## Fuera de este plan (deliberado)

Lo que muestra Figma y **no** se implementa (el frontend lo omite de las pantallas):
- Precio "estimado que puede bajar" / insignias ESTIMADO y FINAL (07b, 09b, 05): **no**. Manda RF-04.2: el precio se congela al asignar el pedido (insignia FIJO).
- Pedido `PENDIENTE` "sin ruta" (CA1, A1 "pedidos sin ruta hace más de 24 h"): no existe; si no hay camión, el pedido no se crea (409).
- Pantallas A2/CA4 Usuarios, invitaciones (Invitar usuario, Invitar conductor, INVITACIÓN ENVIADA) y alta de `CLIENTE`, `CONDUCTOR` y `ADMIN_PLATAFORMA`: por ahora se crean con SQL (Tarea 17).
- 16 Ganancias y liquidaciones; CA5 Facturación; A7 Configuración (tarifas, correos, seguridad: se usan variables de entorno); comisión de la plataforma y "Actividad reciente" (A1).
- A3: la lista de revisión (RNC en la DGII, seguro, matrícula, licencia) y los documentos PDF de camiones; se aprueba o rechaza mirando los datos y los camiones.
- 13b: ventana horaria de entrega y contacto de quien recibe en destino (se muestra el contacto de la sucursal); "Cómo llegar" abre Google Maps con la dirección (enlace, sin integración).
- Rastreo continuo del camión (app nativa en segundo plano, WebSockets/SSE, historial, llegada estimada en vivo): trabajo futuro; ver `docs/descripcion-sistema.md`. La Tarea 18 solo guarda la última ubicación.
- A6: ubicación GPS de la incidencia. CA3: encargado y estado BORRADOR de sucursal.
- De seguridad: app autenticadora y códigos de respaldo (el segundo paso es solo por correo), sesiones activas, actividad de la cuenta, privacidad y eliminar cuenta.
- Preferencias de notificación, exportar CSV, recibo en PDF y logo de la empresa.
- Rate limiting, refresh tokens, cambio del email de login, desactivar usuarios y eliminación de camiones o sucursales.
- Geocodificación en el backend (el frontend envía lat/lng desde Places Autocomplete).
- Optimización de la secuencia al cerrar o al reasignar (2-opt): la inserción ya produce el orden.
