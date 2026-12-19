# Funcionalidades del sistema

Catálogo de lo que la aplicación **hace hoy**, por rol. Es el estado real del
código, no el plan: `requerimientos-funcionales.md` dice qué *debe* hacer el
sistema y este documento dice qué ya está hecho y dónde se ve. Cada
funcionalidad lleva su requerimiento (RF-xx.x) cuando lo tiene.

**Regla:** todo PR que agregue, cambie o quite una funcionalidad visible
actualiza este archivo en el mismo PR. Al final hay un registro de cambios.

Roles: **AC** administrador de empresa cliente · **CL** usuario de sucursal ·
**AT** administrador de transportista · **CO** conductor · **AP**
administrador de la plataforma.

---

## 1. Público (sin sesión)

| Funcionalidad | Dónde | RF |
|---|---|---|
| Página de inicio (landing) con la marca y el logo animado; con sesión abierta lleva al panel del rol | `/` | — |
| Registro de empresa cliente: datos fiscales, sucursal principal y su administrador | `/registro` | RF-01.1 |
| Registro de transportista con sus camiones; la cuenta queda **pendiente** hasta que la apruebe el AP | `/registro` | RF-01.2 |
| Aceptar términos y condiciones (casilla obligatoria para registrarse); páginas de términos y de privacidad | `/terminos`, `/privacidad` | RF-01.9 |
| Inicio de sesión con **correo o nombre de usuario** y contraseña | `/login` | RF-01.3 |
| Verificación en dos pasos: código de 6 dígitos por correo, con la opción de recordar el dispositivo 30 días | `/login/codigo` | RF-01.6 |
| Recuperar la contraseña con un enlace de un solo uso enviado por correo | `/recuperar`, `/restablecer` | RF-01.5 |
| Página 404 | `*` | — |

## 2. Todos los roles con sesión

| Funcionalidad | RF |
|---|---|
| Menú lateral según el rol (en el teléfono se pliega; el conductor lo ve siempre) | RF-01.8 |
| Perfil: cambiar los datos de contacto, la contraseña y activar o desactivar los dos pasos | RF-01.4, RF-01.6 |
| Perfil: actividad de la cuenta (las últimas 20: inicios de sesión, intentos fallidos, contraseña y dos pasos, con el navegador resumido; sin IP, 90 días) y «Cerrar las demás sesiones» (pide la contraseña), que deja fuera los demás dispositivos y los recordados para el 2FA | RF-01.10 |
| Los AC y AT editan además los datos de su organización | RF-01.4 |
| Control de acceso por rol en el frontend y en el backend: cada uno ve solo sus datos | RF-01.8 |
| Mensajes de error con «Reintentar» cuando falla una carga | — |

## 3. Empresa cliente (AC y CL)

| Funcionalidad | Dónde | RF |
|---|---|---|
| **Panel**: «Requiere tu atención» (pedidos en devolución, reclamos abiertos y pedidos sin calificar; el AC, también cobros rechazados, falta de tarjeta predeterminada e invitaciones sin aceptar), pedidos en camino con su hora estimada de llegada y enlace al mapa, pedidos activos, próxima recogida, gasto y ahorro del mes, ahorro acumulado (y qué porcentaje pagó de menos frente a enviar solo), ocupación media, puntualidad del mes (entregas hasta 30 min después de la última hora avisada) y pedidos recientes; gasto, ahorro y pedidos se comparan con el mes anterior. El AC ve también una fila por sucursal con su gasto y ahorro del mes y su ahorro acumulado | `/empresa` | RF-02.5 |
| **Campana**: arriba a la derecha, las últimas 30 notificaciones de los pedidos que el usuario ve (el AC, los de la empresa; el usuario de sucursal, los de su sucursal) con enlace al pedido: lo que llega por correo más cancelaciones, cobros rechazados y reclamos resueltos. El contador cuenta las no leídas de ese usuario; abrirla las marca como leídas. Se actualiza cada minuto mientras la pestaña está visible | todas las páginas de la empresa | RF-06.6 |
| **Campana del transportista y del conductor**: sus avisos (ruta asignada o quitada, atrasada, pedido cancelado, incidencia, liquidación pagada); los de una ruta llevan a su detalle; el conductor nunca ve montos | todas las pantallas de AT y CO | RF-06.7 |
| **Nuevo pedido**: origen, destino, volumen, peso, bultos, fecha y quién recibe (nombre, teléfono y correo opcional). Horario opcional con cuatro horas (recoger desde/hasta, entregar desde/hasta); lo que se deja vacío queda libre (recogida 9:00–17:00, entrega hasta las 22:00) | `/empresa/pedidos/nuevo` | RF-02.1, RF-02.8, RF-03.7 |
| **Seguimiento para quien recibe**: enlace del correo con el estado, la hora estimada de entrega y el camión en el mapa mientras va en camino; vence 24 h después de la entrega | `/seguimiento/:token` | RF-02.8 |
| Evaluación de rutas: antes de confirmar se ve en qué ruta entraría y a qué precio, y se avisa si irá solo en una ruta nueva al precio individual | `/empresa/pedidos/:id/evaluacion` | RF-03.1–03.7 |
| Confirmación del pedido asignado | `/empresa/pedidos/:id/asignado` | RF-03.4 |
| **Pedidos**: el CL ve los de su sucursal y el AC los de todas, con su estado | `/empresa/pedidos` | RF-02.2, RF-02.3 |
| Detalle del pedido: resumen, precio estimado o final, estado, incidencias de la ruta y **reclamo** (hasta 72 h después de la entrega) | `/empresa/pedidos/:id` | RF-02.2, RF-02.9, RF-04.2 |
| Entrega fallida: estado «En devolución» o «Devuelto», motivo, nota y foto del intento, y en la línea de tiempo cuándo falló y cuándo volvió la carga; el envío se cobra completo | detalle del pedido | RF-07.6 |
| Evidencia al recoger: bultos contados (nota si no coinciden) y foto opcional; funciona sin señal; el cliente la ve en el pedido y en el correo | confirmar recogida, detalle del pedido | RF-07.7 |
| **Editar pedido**: con la ruta abierta cambia medidas, fecha, horarios y quién recibe (precio nuevo antes de guardar); cerrada, solo quién recibe y la descripción | `/empresa/pedidos/:id/editar` | RF-02.10 |
| Plan de ruta en un mapa, por las calles, sin las direcciones de otras empresas; se ve el camión en vivo (última posición) hasta la entrega | `…/:id/ruta` | RF-02.4, RF-07.5 |
| Recibo o factura con el desglose, el ITBIS y el NCF (B01); se descarga en PDF. Un cancelado sin cargo no tiene recibo | `…/:id/recibo` | RF-04.3 |
| **Facturación**: las facturas de la empresa (el usuario de sucursal, las de su sucursal) con lo pendiente y lo pagado este mes; pestañas Por pagar y Pagadas, filtro por fecha y enlace al recibo | `/empresa/facturacion` | RF-04.3 |
| Etiquetas por bulto (impresora térmica 100 × 150 mm o carta), mientras el pedido no se haya entregado ni cancelado | `…/:id/etiquetas` | RF-02.7 |
| Cancelar el pedido antes de la recogida, con un cargo escalonado según las horas que faltan (0 %–40 %; 85 % con la ruta iniciada) | detalle del pedido | RF-04.5 |
| Calificar un pedido entregado una sola vez: conductor y servicio (1–5) y un comentario | detalle del pedido | RF-02.6 |
| Métodos de pago (solo AC): registrar tarjetas, elegir la predeterminada y reintentar un cobro rechazado. Solo se guardan la marca, los últimos 4 dígitos y el token | perfil | RF-04.4, RF-04.6 |
| **Sucursales** (solo AC): crear y editar sucursales con su dirección de recogida y su encargado (un usuario activo de la sucursal, cuyo teléfono ve el conductor al recoger); desactivarlas y activarlas. No se desactiva la principal ni una con usuarios activos o invitados o con pedidos en curso: el aviso dice qué falta | `/empresa/sucursales` | RF-01.7 |
| **Usuarios** (solo AC): crear, editar y desactivar usuarios de sucursal. Un usuario recién invitado sale como INVITACIÓN ENVIADA hasta que elige su contraseña; se le puede reenviar la invitación (la anterior deja de servir) | `/empresa/usuarios` | RF-01.8 |
| **Logo de la empresa** (AC): JPG o PNG de hasta 1 MB; sale en el menú de los usuarios de la empresa y en sus recibos | `/empresa/perfil` | RF-01.4 |

## 4. Transportista (AT)

| Funcionalidad | Dónde | RF |
|---|---|---|
| Aviso de cuenta pendiente: mientras no la aprueban puede registrar su flota, pero no recibe rutas | todo el menú | RF-01.2 |
| **Panel**: «Requiere tu atención» (rutas atrasadas, reclamos por responder, cuenta bancaria sin registrar, transferencias fallidas, invitaciones sin aceptar, camiones y conductores no disponibles hoy), rutas activas, próxima salida, camiones, ganancia neta del mes comparada con el anterior, lo que falta cobrar, ocupación del mes, nota media de sus conductores, puntualidad del mes por conductor y un gráfico de 12 meses (rutas, ganancia neta y ocupación) | `/transportista` | RF-05.2 |
| **Rutas** asignadas y su detalle: paradas, carga, horarios y el camión en vivo | `/transportista/rutas` | RF-05.2–05.4, RF-07.5 |
| Cambiar el conductor de una ruta que aún no empezó | detalle de ruta | RF-05.5 |
| Vencimiento del seguro de cada camión y de la licencia de cada conductor: insignias «VENCIDO», «VENCE PRONTO» (30 días) y «FALTA LA FECHA», y aviso en el panel; vencidos no reciben rutas | flota, conductores, panel | RF-05.9 |
| **Flota**: camiones con su capacidad de peso y volumen y su costo por km | `/transportista/flota` | RF-01.2 |
| **Conductores**: crear y administrar conductores y ver su calificación. Un conductor invitado sale como INVITACIÓN ENVIADA, no recibe rutas hasta elegir su contraseña y se le puede reenviar la invitación | `/transportista/conductores` | RF-05.2 |
| **Ganancias**: liquidaciones (bruto, comisión del 10 %, neto) y su estado, y lo estimado en las rutas activas | `/transportista/ganancias` | RF-04.7, RF-04.8 |
| Ganancia estimada de cada ruta antes de completarla (con la ruta abierta, avisa que puede cambiar); el conductor no la ve | detalle de la ruta | RF-04.8 |
| Cuenta bancaria para cobrar; cambiarla pide la contraseña | perfil | RF-04.6 |
| Calificaciones por conductor, sin saber qué empresa las escribió | conductores | RF-02.6 |

## 5. Conductor (CO)

| Funcionalidad | Dónde | RF |
|---|---|---|
| **Ruta de hoy**: paradas en orden, carga, bultos y contacto (en la entrega, quien recibe, con enlace para llamar), sin precios | `/conductor` | RF-07.1, RF-02.8 |
| «Iniciar ruta»: la ruta pasa a en curso y lo lleva a la primera recogida | ruta de hoy | RF-07.5 |
| Envía su ubicación cada 10 s mientras tiene la app abierta, con un aviso en pantalla; la pantalla no se apaga (Wake Lock) | ruta de hoy | RF-07.5 |
| Confirmar la recogida (el pedido pasa a en tránsito) | ruta de hoy | RF-07.2 |
| Confirmar la entrega: código del cliente, quién recibe, si llegaron todos los bultos, nota y foto opcionales | `/conductor/rutas/:rutaId/paradas/:pedidoId/entrega` | RF-07.3 |
| «No se pudo entregar»: motivo, nota y foto opcional; la carga vuelve al origen al final de la ruta, donde confirma quién la recibe (también sin señal) | `…/paradas/:pedidoId/no-entrega`, `…/devolucion` | RF-07.6 |
| Reportar una incidencia: tipo, detalle y si hace falta pasar la carga a otro camión | `/conductor/rutas/:rutaId/incidencia` | RF-07.4 |
| **Sin señal**: ve la última copia de la ruta con su hora, y las confirmaciones quedan en cola y se reintentan solas al volver la señal | todas sus pantallas | — |
| **Instalable**: se añade a la pantalla de inicio del teléfono y abre como una app, en la ruta de hoy | navegador del teléfono | — |
| **Mis rutas**: historial de rutas | `/conductor/rutas` | RF-07.1 |
| Ruta atrasada (no salió 60 min después de su hora): insignia «ATRASADA», aparece junto a la de hoy y al iniciarla se recalculan las horas | ruta de hoy, mis rutas | RF-05.6 |
| Días no disponibles de camiones y conductores: alta, lista y «Quitar»; insignia «NO DISPONIBLE» hoy; no reciben rutas esos días | flota, conductores | RF-05.7 |
| «No puedo hacer esta ruta»: el transportista avisa con motivo; la plataforma la reasigna o la resuelve desde Incidencias; avisos a transportistas y conductores al reasignar | detalle de ruta, incidencias | RF-05.8 |

## 6. Administrador de la plataforma (AP)

| Funcionalidad | Dónde | RF |
|---|---|---|
| **Panel**, en este orden: «Requiere tu atención»; **hoy** (pedidos activos y en ruta, rutas en curso, programadas y atrasadas, y la tabla de rutas de hoy con las de incidencia o atraso arriba); **dinero**; **tendencias** (ocupación del mes, contando solo las rutas que ya salieron; ahorro del mes e histórico, y el gráfico de 12 meses, con la pestaña «Eficiencia»: ocupación y ahorro por mes), y **calidad** (puntualidad, entregas fallidas y cancelaciones del mes, ranking de transportistas por calificación y puntualidad, calificaciones y su evolución mensual por transportista). Comisión, cobrado y pedidos se comparan con el mes anterior. Se actualiza solo cada minuto mientras la pestaña está visible | `/plataforma` | RF-08.5 |
| Panel → **dinero**: comisión del mes (rutas que salieron este mes), por cobrar a clientes (facturas emitidas o rechazadas) y por pagar a transportistas (liquidaciones pendientes), cada uno con un enlace a su lista | `/plataforma` | RF-08.5 |
| Panel → **«Requiere tu atención»**: rutas de hoy atrasadas, rutas de mañana con menos del 40 % de ocupación, transportistas que esperan aprobación (desde cuándo), incidencias abiertas (la última), liquidaciones que no se pueden pagar porque el transportista no tiene cuenta bancaria, transferencias a transportistas que fallaron, cobros rechazados (cuántos y por cuánto) y errores del navegador de las últimas 24 h (cuántos y en qué página; el texto no, porque no está verificado). Cada aviso enlaza a su página | `/plataforma` | RF-08.5, RF-08.6 |
| **Aprobaciones**: transportistas pendientes, aprobados y rechazados, con un contador en cada pestaña y búsqueda por nombre, RNC o contacto; revisar el detalle y aprobar o rechazar | `/plataforma/aprobaciones` | RF-08.1 |
| **Suspender transportistas**: desde el detalle de uno aprobado (pestaña «Suspendidos» en Aprobaciones). Suspendido, sus camiones no reciben rutas y sus usuarios (admin y conductores) no entran; se le avisa por correo y sus liquidaciones pendientes se le siguen pagando. No se puede suspender con rutas sin completar. Reactivarlo lo deja aprobado | `/plataforma/aprobaciones/:id` | RF-08.1 |
| **Empresas**: las empresas cliente (activas y suspendidas) con búsqueda; en el detalle, sus datos y usuarios. **Suspender** una empresa deja fuera al instante a todos sus usuarios y **reactivarla** los devuelve como estaban (sus pedidos en curso siguen). Cada usuario se puede **bloquear**: un usuario bloqueado por la plataforma no lo puede reactivar el admin de su empresa | `/plataforma/empresas` | RF-01.8 |
| **Pedidos**: todos los pedidos con su detalle, ruta y recibo | `/plataforma/pedidos` | RF-08.2 |
| **Rutas**: todas las rutas con su detalle y el camión en vivo | `/plataforma/rutas` | RF-08.2, RF-07.5 |
| **Incidencias**: consultarlas, resolverlas con una nota y **reasignar** la ruta a otro camión con capacidad (recalcula las horas sin cambiar los precios) | `/plataforma/incidencias` | RF-08.3, RF-08.4 |
| **Reclamos** de los clientes (faltante, daño u otro): listarlos y resolverlos con una nota; el panel cuenta los abiertos | `/plataforma/reclamos` | RF-02.9 |
| **Reclamos del transportista**: los de sus rutas con la evidencia de recogida y entrega; responde una vez; la plataforma ve la respuesta y las fotos antes de resolver | reclamos (transportista y plataforma) | RF-02.11 |
| **Liquidaciones**: pendientes, fallidas y pagadas, con un contador en cada pestaña y búsqueda por transportista o placa; pagar todas o solo las elegidas, con una transferencia por transportista y confirmación previa | `/plataforma/liquidaciones` | RF-08.6 |
| **Transferencias fallidas**: si la pasarela rechaza o falla una transferencia, la liquidación sigue pendiente y queda marcada «TRANSFERENCIA FALLIDA» con la fecha y el motivo; la pestaña «Fallidas» deja reintentarla. Al pagarse, la marca se borra. El transportista también la ve en Ganancias. En la demo, la pasarela simulada rechaza las cuentas que terminan en 0000 | `/plataforma/liquidaciones?vista=fallidas` | RF-08.6 |
| **Cobros**: lo que los clientes aún deben, con el total arriba (el mismo que el panel). Una pestaña para los rechazados (la pasarela rechazó el cobro o la empresa no tiene tarjeta; el cliente puede reintentar) y otra para los que se cobran al completar la ruta. Cada fila enlaza al recibo del pedido; búsqueda por empresa o pedido | `/plataforma/cobros` | RF-04.4 |
| **Errores del navegador**: los últimos 100 errores que el frontend no pudo manejar (cuándo, tipo, página, mensaje, cuenta y stack), con el aviso de que el texto no está verificado. Se guardan sin IP, con los correos, números largos y enlaces tapados, y se borran a los 30 días | `/plataforma/errores` | — |

## 7. Procesos automáticos (backend)

| Proceso | Cuándo | RF |
|---|---|---|
| **Consolidación**: cada pedido nuevo se prueba en las rutas abiertas compatibles, se descartan las que no tienen capacidad y entra donde menos sube el costo (distancias de Google Maps); si no cabe en ninguna, se crea una ruta nueva | al crear un pedido | RF-03.1–03.5 |
| Reoptimización del orden de las paradas (recoger antes de entregar) | cada vez que entra o sale un pedido | RF-03.6, RF-05.3 |
| **Precio** prorrateado por ton-km cobrables (el mayor entre el peso real y el volumétrico), recalculado y con el tope del envío individual | cada cambio de la ruta | RF-04.1, RF-04.2 |
| Horas estimadas de cada parada (salida desde las 6:00, fin a las 22:00 como máximo) | cada cambio de la ruta | RF-05.4 |
| Cierre de rutas llenas o vencidas, con la factura de cada pedido | job cada minuto | RF-05.1, RF-04.3 |
| Aviso de rutas que no salieron a tiempo (una vez, por correo al transportista, al conductor, a la plataforma y a los clientes) | job cada minuto | RF-05.6 |
| Cobro de las facturas a la tarjeta (pasarela simulada) al completar la ruta | al completar la ruta | RF-04.4 |
| Liquidación para el transportista (bruto, comisión y neto) | al completar la ruta | RF-04.7 |
| Pago automático de las liquidaciones pendientes | lunes a las 8:00 | RF-08.6 |
| Limpieza de los contadores del límite de peticiones y de los errores del navegador de más de 30 días | job cada minuto | — |

## 8. Correos

| Correo | Para | RF |
|---|---|---|
| Recordatorio un día antes de la recogida, con la hora y el código de entrega | quien creó el pedido | RF-06.1 |
| Pedido recogido y pedido entregado (con foto y la factura en PDF) | quien creó el pedido | RF-06.2 |
| Incidencia reportada o cambio de camión, con la nueva hora | AP y clientes afectados | RF-06.3 |
| Cuenta aprobada o rechazada | transportista | RF-06.4 |
| Liquidaciones transferidas, con el monto, la referencia y el detalle | transportista | RF-06.5 |
| Código de dos pasos y enlace de recuperación | usuario | RF-01.5, RF-01.6 |
| Alerta de error del backend (como máximo una por hora por mensaje, solo en producción) | AP | — |

## 9. Seguridad y operación

- Sesión en cookies; contraseñas con hash; bloqueo de la cuenta tras varios intentos fallidos.
- Límite de peticiones guardado en la base de datos: login, registro, recuperación (por red y por correo), cotizaciones por empresa, envío de ubicación y reportes de error.
- Validación de toda entrada con zod; las fotos se validan por tipo y tamaño.
- Logs en JSON con eventos de seguridad y de negocio (sin correos, claves ni datos de tarjeta), según OWASP A09.
- Los errores del navegador (excepciones sin capturar y páginas rotas) se reportan al backend. Los source maps no se publican y hay un script para traducir los stacks.
- Panel de logs con Grafana, Loki y Alloy (`docker-compose.observabilidad.yml`); lo arranca `levantar.sh`.
- Calidad: CI obligatoria para entrar a `main`, ESLint estricto, cobertura ≥ 80 %, SonarCloud, Dependabot (revisa a diario), pruebas e2e y Postman, Lighthouse y OWASP ZAP (`docs/reportes-*`).
- Las pruebas e2e corren el backend sin el job de cada minuto (`JOBS_AUTOMATICOS=no`): mueven el tiempo a mano para que el resultado no dependa de la hora.

## Fuera de alcance (por ahora)

- Pagos y transferencias reales: la pasarela es simulada.
- e-CF real de la DGII: el NCF B01 sale de una secuencia simulada.
- Rastreo continuo del camión: solo se muestra la última posición (ver `descripcion-sistema.md`).
- Exportar a CSV.
- Tipo de carga (frágil, refrigerada, peligrosa): separar cargas incompatibles dificulta juntar pedidos en una ruta. Basta la descripción libre (decisión del 2026-12-16).
- Paginar en el backend Aprobaciones, Liquidaciones, Cobros y Empresas: hoy traen todo y filtran y buscan en el navegador, lo que basta con cientos de filas.

---

## Registro de cambios

| Fecha | Cambio | PR |
|---|---|---|
| 2026-12-15 | Se crea este catálogo con todo lo que la app hace hasta hoy | — |
| 2026-12-15 | Panel de plataforma: aviso de liquidaciones sin cuenta bancaria; el panel trae las rutas con incidencia en una sola llamada y cuenta en la base en vez de cargar listas | #172 |
| 2026-12-15 | Panel de plataforma con dinero (comisión del mes, por cobrar, por pagar), aviso de cobros rechazados y refresco cada minuto; página Cobros; contadores en las pestañas | #174, #175 |
| 2026-12-15 | Las transferencias fallidas a transportistas se guardan (fecha y motivo) y se ven en Liquidaciones, Ganancias y el panel | #176 |
| 2026-12-15 | Búsqueda en Aprobaciones, Liquidaciones y Cobros; errores del navegador guardados con su página y aviso en el panel; página Empresas para suspender empresas y bloquear usuarios; Dependabot a diario; e2e sin el job automático (E2E-40 estable) | #177–#181 |
| 2026-12-15 | Suspensión y reactivación de transportistas aprobados | #182 |
| 2026-12-18 | Ganancia estimada de la ruta para el transportista, en su detalle y en Ganancias | — |
| 2026-12-18 | Entrega fallida: el conductor registra por qué no pudo entregar y devuelve la carga al origen al final de la ruta; el cliente ve el motivo y la foto | — |
| 2026-12-18 | Rutas atrasadas: aviso único a los cuatro actores, insignia ATRASADA y horas recalculadas al iniciar | — |
| 2026-12-18 | Campana del transportista y del conductor: avisos propios por usuario | — |
| 2026-12-18 | Evidencia al recoger: conteo de bultos, nota y foto | — |
| 2026-12-18 | Días no disponibles de camiones y conductores | — |
| 2026-12-18 | El transportista avisa que no puede hacer una ruta; toda reasignación avisa a transportistas y conductores | — |
| 2026-12-18 | El transportista ve y responde los reclamos de sus rutas; la plataforma ve la respuesta y la evidencia antes de resolver | — |
| 2026-12-18 | Panel de plataforma reordenado (primero lo que hay que hacer), comparación con el mes anterior y rutas con incidencia o atraso arriba | — |
| 2026-12-18 | Panel de la empresa: el AC ve el ahorro acumulado (en vez del número de usuarios), el ahorro sale también en porcentaje y gasto, ahorro y pedidos se comparan con el mes anterior | — |
| 2026-12-18 | Panel de plataforma: ocupación y ahorro del mes elegido y pestaña «Eficiencia» con los 12 meses | — |
| 2026-12-18 | Panel del transportista con su propio endpoint (`GET /panel/transportista`), dinero, avisos, calidad y tendencias | — |
| 2026-12-18 | «Requiere tu atención» también en el panel de la empresa; el de la plataforma avisa de las rutas de hoy atrasadas | — |
| 2026-12-18 | Puntualidad de las entregas del mes en los tres paneles (por conductor y por transportista) | — |
| 2026-12-18 | «En camino» en el panel de la empresa; en el de la plataforma, ranking de transportistas, entregas fallidas, cancelaciones y aviso de rutas de mañana con poca carga | — |
| 2026-12-18 | App instalable en el teléfono; la línea de tiempo del pedido muestra la entrega fallida y la devolución | — |
| 2026-12-18 | Vencimiento de la licencia y del seguro: aviso al transportista y sin rutas nuevas si están vencidos | — |
