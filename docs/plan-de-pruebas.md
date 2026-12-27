# Plan de Pruebas, Validación y Criterios de Aceptación

Cubre los entregables del WBS **1.2.9** (este plan), **1.6.1–1.6.4, 1.6.6 y 1.6.7** (ejecución de las pruebas) y **1.7.7** (resultados).
Se apoya en [requerimientos-funcionales.md](requerimientos-funcionales.md) y [requerimientos-no-funcionales.md](requerimientos-no-funcionales.md).

## 1. Objetivo y alcance

Demostrar que el MVP cumple los requerimientos funcionales (RF-01 a RF-08) y no funcionales (RNF-01 a RNF-08), y que lo pueden usar los cinco roles:

- administrador de plataforma;
- administrador de empresa cliente;
- usuario de sucursal;
- administrador de transportista;
- conductor.

**Fuera de alcance:**

- pruebas de carga a escala de producción;
- pruebas de penetración formales;
- cobro real, porque la pasarela de pago es simulada (RF-04.4).

## 2. Estrategia: niveles de prueba

| WBS | Nivel | Qué valida | Herramienta | Cómo se ejecuta | Estado |
|---|---|---|---|---|---|
| 1.6.1 | Unitarias | Funciones puras: precio, inserción, horarios, fechas, formato, reducción de foto, orden de carga | Vitest | `npm test` (automático) | Hecho |
| 1.6.2 | Integración | API + base de datos real (PostgreSQL de prueba): endpoints, permisos, transacciones, jobs | Vitest + Supertest + Prisma | `npm test` en backend (automático) | Hecho |
| 1.6.2 | Integración UI | Pantallas React con la API simulada: formularios, navegación, errores, roles | Vitest + Testing Library | `npm test` en frontend (automático) | Hecho |
| 1.6.3 | Funcionales / E2E | Flujos completos de punta a punta en el navegador, con el conductor en un teléfono | **Playwright** + Mailpit (sección 6) | Automático (`e2e/`), también en la CI | Hecho |
| 1.6.3 | API de caja negra | Endpoints del sistema levantado: contrato, códigos de error, permisos por rol | **Postman** + Newman | Automático (`e2e/postman/`, `npm run postman`), también en la CI | Hecho |
| 1.6.4 | No funcionales | Rendimiento, confiabilidad, móvil y accesibilidad (RNF) | Tests automáticos + **Lighthouse** + mediciones (sección 7) | Mixto | Parcial |
| 1.6.4 | Seguridad | OWASP Top 10: escaneo automático y casos de ataque dirigidos (sección 7.1) | **OWASP ZAP** + tests del backend (Vitest) | Contra Docker en local, nunca contra un servidor ajeno | Hecho |
| 1.6.6 | Validación técnica del diseño | Arquitectura, modelo de datos y separación de módulos | Revisión + tests de esquema y alcance | Mixto | Hecho |
| 1.6.7 | Corrección de defectos | Registro y cierre de fallos | GitHub (rama `fix/*` + PR + CI) | Continuo | Hecho |

### Calidad continua (aplica a todos los niveles)

Cada cambio entra a `main` solo por un pull request con la CI de GitHub Actions en verde. La CI corre `scripts/verificar.sh`:

1. **Lint con ESLint, con cero warnings.** Impone funciones de 30 líneas o menos, complejidad de 10 o menos, 3 parámetros o menos y prohíbe `any`.
2. **Los tests del backend y del frontend.** Exigen una cobertura mínima del 80 % en líneas, ramas, funciones y sentencias.
3. **Frontera de módulos (RNF-05):** `ruteo/` no consulta directo las tablas de Core.
4. **Pruebas E2E y de accesibilidad** (Playwright), **de API** (Newman) y la **simulación comparativa** (CP-11).
5. **Compilación de los dos paquetes.**
6. **Levantamiento con Docker y prueba de humo**, en desarrollo y con las imágenes de producción. `/health` debe confirmar la conexión a la base de datos y el frontend debe responder.

Un PR que solo cambia textos (`*.md`, skills o imágenes) no corre estas pruebas. **SonarCloud** analiza `main` una vez al día y es
informativo: no bloquea los PR.

Aparte, a mano y fuera de la CI porque tarda (unas 3 horas la primera vez; después es incremental):
**mutation testing con Stryker** (`cd backend && npm run mutacion`) sobre la lógica de dinero: `src/pagos/` y la
cancelación de pedidos. Stryker introduce errores pequeños en el código (un `>` por `>=`, un filtro vacío) y cuenta
cuántos detectan los tests. Primera corrida (2026-12-09): **81,7 %** (413 detectados, 85 sobrevivieron de 508).
Segunda corrida (2026-12-09), tras agregar tests de aislamiento entre empresas, Luhn, cancelación, cobros y
liquidaciones: **93,7 %** (476 detectados, 27 sobrevivieron); después se mataron 2 más a mano. Los que quedan son
equivalentes o no cambian nada observable (lista en `docs/superpowers/plans/2026-12-09-mutantes-pagos.md`).
El reporte queda en `backend/reports/mutation/index.html`; la corrida falla por debajo del 90 %.
Tercera corrida (2026-12-21, sobre `8ea99ae`), porque ese código había crecido a 688 mutantes: **89,1 %** (613 detectados),
por debajo del mínimo. Con 12 tests nuevos (avisos de cancelación, de pago y de cobro rechazado, orden y filtros de facturas y
cobros, errores largos de la pasarela) quedó en **94,6 %** (651 detectados, 37 sobrevivieron). No apareció ningún fallo del sistema.

## 3. Entorno y datos de prueba

- **Automáticas:**
  - El backend usa una base de datos separada, `<POSTGRES_DB>_test`. Se vacía antes de cada test (`backend/tests/setup.ts`).
  - Google Maps y el correo SMTP se simulan (`frontend/src/test/googleFalso.ts` y mocks de correo), y la zona horaria es `America/Santo_Domingo`.
- **Manuales:**
  - El entorno se levanta con `./scripts/desarrollo/levantar.sh` (Docker Compose) y se carga con los datos semilla del WBS 1.5.2.2 (`db/init/02_plataforma_logistica_seed.sql`).
  - Esos datos traen usuarios de cada rol, transportistas aprobados y pendientes, camiones, pedidos en todos los estados y calificaciones.
  - `./scripts/desarrollo/db-reiniciar.sh` deja la base de datos en su estado inicial antes de cada sesión de pruebas.
- **Dispositivos de las pruebas manuales:**
  - Chrome de escritorio.
  - Un teléfono Android o iOS real, para las pantallas del conductor (RNF-07).

## 4. Criterios de entrada, salida y aceptación

**Entrada**, para iniciar las pruebas manuales:

- `main` con la CI en verde;
- `./scripts/verificar.sh` sin fallos;
- base de datos reiniciada con los datos semilla.

**Salida**, para dar el MVP por validado:

1. El 100 % de los tests automáticos pasa y la cobertura es del 80 % o más en backend y frontend.
2. El 100 % de los casos E2E de prioridad **Alta** pasa. Los de prioridad Media y Baja pasan al 90 % o más, y ningún fallo pendiente es Crítico o Alto.
3. Todos los RNF de la sección 7 están medidos y dentro de su meta.
4. Todo defecto Crítico o Alto encontrado está corregido y su corrección está cubierta por un test de regresión.

**Severidad de defectos:**

| Severidad | Definición | Ejemplo |
|---|---|---|
| Crítico | Pérdida o exposición de datos, o el flujo principal queda bloqueado | Un cliente ve pedidos de otra empresa |
| Alto | Un requerimiento Alta no se cumple y no hay alternativa | No se puede confirmar una entrega |
| Medio | El requerimiento se cumple con un rodeo o con un error visible | El precio se ve mal formateado |
| Bajo | Detalle visual o de texto | Error ortográfico |

## 5. Trazabilidad: requerimiento → prueba automática

Las rutas de los tests del backend son relativas a `backend/tests/`; las del frontend, a `frontend/src/`. Los 66 requerimientos funcionales tienen además al menos un caso E2E (sección 6).

| Req. | Backend (integración) | Frontend (UI) | E2E (Playwright) |
|---|---|---|---|
| RF-01.1, RF-01.2 | `auth.test.ts`, `camiones.test.ts` | `paginas/publico/Registro.test.tsx` | E2E-01, E2E-02 |
| RF-01.3 | `auth.test.ts`, `cookies.test.ts` | `paginas/publico/Login.test.tsx`, `sesion/sesion.test.tsx`, `api/cierre.test.ts` | humo, E2E-04, E2E-42, E2E-44 |
| RF-01.4 | `perfil.test.ts` | `paginas/Perfil.test.tsx` | E2E-29 |
| RF-01.5 | `recuperacion.test.ts` | `paginas/publico/Recuperar.test.tsx` | E2E-05 |
| RF-01.6 | `dos-pasos.test.ts`, `cookies.test.ts` | `componentes/CampoCodigo.test.tsx`, `paginas/publico/Login.test.tsx` | E2E-04, E2E-43 |
| RF-01.7 | `sucursales.test.ts` | `paginas/empresa/Sucursales.test.tsx` | E2E-06 |
| RF-01.8 | `alcance.test.ts`, `errores.test.ts` | `componentes/RutaProtegida.test.tsx`, `paginas/empresa/Usuarios.test.tsx` | E2E-06, E2E-20, E2E-39, E2E-40 |
| RF-01.9 | `auth.test.ts` | `paginas/publico/Terminos.test.tsx` | E2E-01, E2E-27 |
| RF-01.10 | `actividad.test.ts` | `paginas/Perfil.test.tsx` | E2E-53 |
| RF-02.1 | `pedidos-crear.test.ts` | `paginas/empresa/NuevoPedido.test.tsx` | E2E-07, E2E-08, E2E-22 |
| RF-02.2, RF-02.3 | `pedidos-consultar.test.ts` | `paginas/empresa/Pedidos.test.tsx`, `paginas/empresa/DetallePedido.test.tsx` | E2E-09, E2E-10, E2E-17, E2E-37 |
| RF-02.4 | `pedidos-consultar.test.ts` | `componentes/MapaRuta.test.tsx`, `lib/mapaRuta.test.ts`, `lib/dibujarRuta.test.ts` | E2E-07 |
| RF-02.5 | `panel.test.ts` | `paginas/empresa/PanelEmpresa.test.tsx` | E2E-17 |
| RF-02.6 | `calificaciones.test.ts` | `paginas/empresa/CalificarPedido.test.tsx`, `paginas/plataforma/Plataforma.test.tsx` | E2E-16, E2E-19, E2E-38 |
| RF-02.7 | `rutas.test.ts` | `paginas/empresa/Etiquetas.test.tsx`, `paginas/conductor/RutaDeHoy.test.tsx` | E2E-41 |
| RF-02.8 | `pedidos-crear.test.ts`, `seguimiento-publico.test.ts` | `paginas/empresa/NuevoPedido.test.tsx`, `paginas/publico/Seguimiento.test.tsx` | E2E-07 |
| RF-02.9 | `reclamos.test.ts`, `pedidos-consultar.test.ts` | `paginas/empresa/DetallePedido.test.tsx`, `paginas/plataforma/Reclamos.test.tsx` | E2E-50, E2E-51 |
| RF-02.10 | `edicion.test.ts` | `paginas/empresa/EditarPedido.test.tsx` | E2E-52 |
| RF-02.11 | `reclamos.test.ts` | `paginas/transportista/ReclamosTransportista.test.tsx`, `paginas/plataforma/Reclamos.test.tsx` | E2E-51 |
| RF-03.1 a RF-03.6 | `insercion.test.ts`, `distancias.test.ts`, `rutas.test.ts` | `paginas/empresa/EvaluacionRutas.test.tsx`, `paginas/empresa/PedidoAsignado.test.tsx` | E2E-07, E2E-08, E2E-31, E2E-32 |
| RF-03.7 | `horario.test.ts`, `fechas.test.ts` | `paginas/empresa/NuevoPedido.test.tsx` | E2E-30 |
| RF-04.1, RF-04.2 | `pricing.test.ts` | `paginas/empresa/PedidoAsignado.estricto.test.tsx` | E2E-31 |
| RF-04.3, RF-04.4 | `factura.test.ts`, `pagos.test.ts` | `paginas/empresa/DetallePedido.test.tsx` | E2E-10, E2E-15, E2E-34 |
| RF-04.5 | `cancelacion.test.ts` | `paginas/empresa/Pedidos.test.tsx`, `paginas/empresa/DetallePedido.test.tsx` | E2E-09, E2E-33 |
| RF-04.6 | `tarjetas.test.ts`, `perfil.test.ts` | `paginas/Perfil.test.tsx` | E2E-21, E2E-22, E2E-23 |
| RF-04.7 | `liquidaciones.test.ts` | `paginas/plataforma/Liquidaciones.test.tsx` | E2E-26 |
| RF-04.8 | `liquidaciones.test.ts`, `panel-transportista.test.ts` | `paginas/transportista/Rutas.test.tsx` | E2E-58 |
| RF-05.1, RF-05.2 | `cierre.test.ts` | — | E2E-10, E2E-32 |
| RF-05.3, RF-05.4 | `rutas.test.ts`, `horario.test.ts` | `paginas/transportista/Rutas.test.tsx` | E2E-11, E2E-31 |
| RF-05.5 | `camiones.test.ts`, `rutas.test.ts` | `paginas/transportista/Conductores.test.tsx` | E2E-18 |
| RF-05.6 | `atrasos.test.ts` | `lib/rutaDelConductor.test.ts`, `componentes/Insignia.test.ts`, `paginas/conductor/MisRutas.test.tsx` | E2E-61 |
| RF-05.7 | `indisponibilidad.test.ts` | `paginas/transportista/Flota.test.tsx`, `paginas/transportista/Conductores.test.tsx` | E2E-59 |
| RF-05.8 | `rechazo.test.ts`, `reasignacion.test.ts` | `paginas/transportista/Rutas.test.tsx` | E2E-60 |
| RF-05.9 | `vencimientos.test.ts` | `paginas/transportista/Flota.test.tsx`, `paginas/transportista/Conductores.test.tsx`, `paginas/transportista/Rutas.test.tsx` | E2E-49 |
| RF-06.1 a RF-06.5 | `notificaciones.test.ts`, `correo.test.ts`, `aprobacion.test.ts`, `liquidaciones.test.ts` | — | E2E-03, E2E-10, E2E-11, E2E-13, E2E-14, E2E-24, E2E-28 |
| RF-06.6 | `bandeja.test.ts` | `componentes/Campana.test.tsx` | E2E-54 |
| RF-06.7 | `bandeja-transporte.test.ts`, `bandeja.test.ts` | `componentes/Campana.test.tsx` | E2E-55 |
| RF-07.1 | `rutas.test.ts`, `progreso.test.ts` | `paginas/conductor/RutaDeHoy.test.tsx`, `paginas/conductor/MisRutas.test.tsx` | E2E-11, E2E-35 |
| RF-07.2, RF-07.3 | `operacion.test.ts`, `codigoEntrega.test.ts` | `paginas/conductor/ConfirmarEntrega.test.tsx`, `lib/colaOffline.test.ts` | E2E-11, E2E-12, E2E-48 |
| RF-07.4 | `incidencias.test.ts` | `paginas/conductor/ReportarIncidencia.test.tsx` | E2E-13 |
| RF-07.5 | `seguimiento.test.ts` | `paginas/conductor/AvisoUbicacion.test.tsx`, `paginas/conductor/RutaDeHoy.test.tsx`, `lib/usePosicionCamion.test.tsx`, `componentes/MapaRuta.test.tsx`, `paginas/empresa/DetallePedido.test.tsx`, `paginas/transportista/Rutas.test.tsx` | E2E-45 |
| RF-07.6 | `devolucion.test.ts`, `reasignacion.test.ts` | `paginas/conductor/NoEntregado.test.tsx`, `paginas/conductor/RutaDeHoy.test.tsx`, `lib/rutasConCopia.test.ts`, `paginas/empresa/DetallePedido.test.tsx` | E2E-47 |
| RF-07.7 | `recogida.test.ts` | `paginas/conductor/ConfirmarRecogida.test.tsx`, `paginas/conductor/RutaDeHoy.test.tsx`, `lib/colaOffline.test.ts`, `paginas/empresa/DetallePedido.test.tsx` | E2E-11 |
| RF-08.1 | `aprobacion.test.ts` | `paginas/plataforma/Plataforma.test.tsx` | E2E-03, E2E-28 |
| RF-08.2, RF-08.5 | `panel.test.ts`, `pedidos-consultar.test.ts` | `paginas/plataforma/Plataforma.test.tsx` | E2E-19, E2E-36 |
| RF-08.3, RF-08.4 | `incidencias.test.ts`, `reasignacion.test.ts` | `componentes/ListaIncidencias.test.tsx` | E2E-14 |
| RF-08.6 | `liquidaciones.test.ts` | `paginas/plataforma/Liquidaciones.test.tsx` | E2E-24, E2E-25 |
| RF-08.7 | `empresas.test.ts`, `aprobacion.test.ts` | `paginas/plataforma/Empresas.test.tsx`, `paginas/plataforma/Plataforma.test.tsx` | E2E-56, E2E-57 |

## 6. Pruebas funcionales de punta a punta (WBS 1.6.3)

Están automatizados con **Playwright** (carpeta `e2e/` en la raíz), contra el sistema real cargado con los datos semilla:

- Corren en Chromium de escritorio. El conductor usa un perfil de teléfono (Pixel 7), por RNF-07.
- Cada caso guarda una captura de pantalla, que sirve de evidencia para el informe (`npx playwright show-report`). Si un caso falla, también se guarda su traza.
- Los correos (código de 2FA, enlace de recuperación, avisos de recogida, entrega e incidencia) se leen en **Mailpit**, que los atrapa sin enviarlos.
- Cada caso se registra con su resultado (Pasa / Falla) y la fecha. Si falla, se agrega el número del issue en GitHub.

**Cómo correrlas** (Docker Desktop abierto; la primera vez `cd e2e && npm ci && npx playwright install chromium`):

```bash
cd e2e
npx playwright test            # 77 tests: 60 de los casos E2E, 14 de accesibilidad y 3 de humo; ~6 minutos en la CI
npx playwright test --ui       # modo visual, paso a paso
npx playwright show-report     # reporte HTML con capturas de cada caso (evidencia)
```

- Recrean la BD `<POSTGRES_DB>_e2e` desde `db/init` (esquema + datos semilla) y levantan su propio backend (puerto 3100), frontend (5174) y Mailpit (correos en http://localhost:8025). No tocan la BD ni los puertos de desarrollo.
- El paso del tiempo se simula: el cierre de rutas llama a `POST /admin/jobs/ejecutar` con la hora de corte, y el teléfono del conductor fija su reloj en el día de la ruta.
- Sin clave de Google Maps: el backend calcula distancias en línea recta y el formulario usa las zonas de demo, así los resultados no dependen de un servicio externo.
- Corren también en `./scripts/verificar.sh` y en la CI de cada PR.

| Archivo (`e2e/tests/`) | Casos |
|---|---|
| `00-humo.spec.ts` | Humo: cada panel principal abre |
| `01-cuentas.spec.ts` | E2E-01 a E2E-06, E2E-27 a E2E-29, E2E-39, E2E-40 |
| `02-ciclo-pedido.spec.ts` | E2E-07 a E2E-12, E2E-15 a E2E-17, E2E-41 |
| `03-operacion.spec.ts` | E2E-13, E2E-14, E2E-18 a E2E-20, E2E-47, E2E-48 |
| `04-pagos.spec.ts` | E2E-21 a E2E-23 |
| `05-liquidaciones.spec.ts` | E2E-24 a E2E-26 |
| `06-ruteo-precios.spec.ts` | E2E-30 a E2E-34 |
| `07-consultas.spec.ts` | E2E-35 a E2E-38 |
| `08-accesibilidad.spec.ts` | A11Y-01 a A11Y-09 (sección 7) |
| `09-sesion.spec.ts` | E2E-42 a E2E-44 |
| `10-seguimiento.spec.ts` | E2E-45 |
| `11-errores.spec.ts` | E2E-46 |
| `12-vencimientos.spec.ts` | E2E-49 |
| `13-pedido-y-reclamos.spec.ts` | E2E-50 a E2E-52 |
| `14-cuentas-y-avisos.spec.ts` | E2E-53 a E2E-57 |
| `15-rutas-del-transportista.spec.ts` | E2E-58 a E2E-61 |
| `16-accesibilidad-formularios.spec.ts` | A11Y-10 a A11Y-14 (sección 7) |

**Postman:** una colección (`e2e/postman/`) recorre la API del mismo ciclo, con aserciones de código HTTP, forma de la respuesta y tiempo de respuesta. También prueba que un recurso de otra empresa responda 404 y un rol sin permiso 403 (RNF-08). Desde el 2026-12-21 cubre además la edición del pedido (RF-02.10), los días no disponibles (RF-05.7), la suspensión de cuentas (RF-08.7), el rastreo público y la entrega con su reclamo (RF-02.9 y RF-02.11). Se ejecuta con `cd e2e && npm run postman`, que levanta un backend aislado y corre la colección con Newman; el reporte HTML (`e2e/postman/reporte/`) sirve de evidencia. Cómo abrirla en la app de Postman: `e2e/postman/README.md`.

| ID | Rol | Flujo | Resultado esperado | Req. | Prioridad | Resultado |
|---|---|---|---|---|---|---|
| E2E-01 | Público | Registrar una empresa cliente y aceptar los términos | Se crea la cuenta y la persona inicia sesión | RF-01.1, RF-01.9 | Alta | Pasa |
| E2E-02 | Público | Registrar un transportista con un camión | La cuenta queda pendiente de aprobación | RF-01.2 | Alta | Pasa |
| E2E-03 | Plataforma | Aprobar el transportista de E2E-02 | Cambia el estado y le llega el correo de aprobación | RF-08.1, RF-06.4 | Alta | Pasa |
| E2E-04 | Cualquiera | Login con 2FA activo; escribir mal la clave 5 veces | Pide el código; tras 5 fallos bloquea 15 minutos | RF-01.3, RF-01.6, RNF-01 | Alta | Pasa |
| E2E-05 | Cualquiera | Recuperar la clave con el enlace del correo y reusar el enlace | La clave cambia; el enlace usado ya no sirve | RF-01.5 | Media | Pasa |
| E2E-06 | Admin empresa | Crear y editar una sucursal; entrar como usuario de sucursal | El usuario de sucursal no ve ni abre la gestión de sucursales | RF-01.7, RF-01.8 | Alta | Pasa |
| E2E-07 | Cliente | Crear un pedido que se consolida en una ruta existente | Se asigna a la ruta, se ve el precio y el mapa sin direcciones ajenas | RF-02.1, RF-03.1–RF-03.6, RF-02.4 | Alta | Pasa |
| E2E-08 | Cliente | Crear un pedido sin una ruta compatible | Se crea una ruta nueva con ese único pedido | RF-03.5 | Alta | Pasa |
| E2E-09 | Cliente | Cancelar un pedido desde el menú ⋮ antes de la recogida | Pide confirmación, muestra el cargo y el pedido sale de la ruta | RF-04.5 | Alta | Pasa |
| E2E-10 | Sistema | Esperar el corte de la ruta (o ejecutar los jobs) | La ruta se cierra con camión y conductor y se generan las facturas | RF-05.1, RF-05.2, RF-04.3 | Alta | Pasa |
| E2E-11 | Conductor (móvil) | Ver la ruta del día, confirmar la recogida y la entrega con código y foto | Los estados avanzan y el cliente recibe los correos | RF-07.1–RF-07.3, RF-06.2, RNF-07 | Alta | Pasa |
| E2E-12 | Conductor | Confirmar la misma entrega dos veces (doble toque o red lenta) | Se registra una sola vez | RNF-07 | Alta | Pasa |
| E2E-13 | Conductor | Reportar una incidencia que impide continuar | Llegan los correos a plataforma y clientes | RF-07.4, RF-06.3 | Alta | Pasa |
| E2E-14 | Plataforma | Reasignar la ruta de E2E-13 a otro camión y resolver la incidencia | La ruta sigue con el camión nuevo; la incidencia queda resuelta con su nota | RF-08.3, RF-08.4 | Media | Pasa |
| E2E-15 | Sistema | Completar la ruta | Se cobran las facturas con la pasarela simulada | RF-04.4 | Alta | Pasa |
| E2E-16 | Cliente | Calificar el pedido entregado e intentar calificarlo otra vez | Se guarda la primera; la segunda no se permite | RF-02.6 | Media | Pasa |
| E2E-17 | Admin empresa | Revisar el panel de ahorro y el historial paginado | Las cifras cuadran con los pedidos; la paginación va de 10 en 10 | RF-02.3, RF-02.5 | Media | Pasa |
| E2E-18 | Admin transportista | Cambiar el conductor de una ruta programada | Cambia el conductor; no se permite en una ruta en curso | RF-05.5 | Media | Pasa |
| E2E-19 | Plataforma | Revisar el panel y la evolución de calificaciones | Muestra pedidos activos, rutas del día y la tabla de 6 meses | RF-08.2, RF-08.5 | Media | Pasa |
| E2E-20 | Cliente | Abrir en la URL el ID de un pedido de otra empresa | Responde "no encontrado" (404) | RNF-08 | Alta | Pasa |
| E2E-21 | Admin empresa | Agregar una tarjeta (primero con un número inválido), hacerla predeterminada y eliminarla | Rechaza el número inválido; queda una sola predeterminada; al eliminarla pasa a otra | RF-04.6 | Alta | Pasa |
| E2E-22 | Cliente | Ver el perfil y abrir un pedido nuevo | No ve métodos de pago; el origen trae la dirección de su sucursal y se puede cambiar | RF-04.6, RF-02.1, RF-01.8 | Media | Pasa |
| E2E-23 | Admin transportista | Cambiar la cuenta bancaria, primero con una contraseña errónea | Con la errónea no cambia y la sesión sigue; con la correcta muestra la cuenta nueva (solo últimos 4) | RF-04.6, RNF-04 | Alta | Pasa |
| E2E-24 | Plataforma | Elegir una liquidación pendiente y pagarla | Pide confirmar, transfiere el neto, la pasa a Pagadas y le llega el correo al transportista | RF-08.6, RF-06.5 | Alta | Pasa |
| E2E-25 | Plataforma | Pagar todas las liquidaciones pendientes | No queda ninguna pendiente | RF-08.6 | Alta | Pasa |
| E2E-26 | Admin transportista | Ver sus ganancias | Cada ruta con bruto, comisión (10 %) y neto; sin columna de transportista | RF-04.7 | Media | Pasa |
| E2E-27 | Público | Abrir los términos sin sesión y desde el registro | La página se lee sin iniciar sesión y el registro la enlaza | RF-01.9 | Media | Pasa |
| E2E-28 | Plataforma | Registrar otro transportista y rechazarlo | Queda rechazado y le llega el correo de rechazo | RF-08.1, RF-06.4 | Media | Pasa |
| E2E-29 | Admin empresa | Cambiar el teléfono y la contraseña desde el perfil | Se guardan los datos; entra con la contraseña nueva | RF-01.4 | Media | Pasa |
| E2E-30 | Cliente | Ver precio y horario antes de crear el pedido, primero sin horario y luego con recogida desde y entrega hasta | Muestra la hora estimada y la ventana de recogida; con horarios muestra la de entrega y avisa que irá en ruta nueva al precio individual | RF-03.7 | Alta | Pasa |
| E2E-31 | Cliente | Crear un pedido, sumar otro a la misma ruta y luego cancelarlo | El precio del primero baja, vuelve a subir y nunca supera el envío individual; la ruta se reordena recogiendo antes de entregar, todas las paradas tienen hora y el precio se muestra ESTIMADO | RF-04.1, RF-04.2, RF-03.6, RF-05.3, RF-05.4 | Alta | Pasa |
| E2E-32 | Cliente | Crear pedidos que no caben en la ruta abierta y luego uno que la llena al 91 % | La ruta sin capacidad se descarta ("Excede peso disponible") y el pedido va a una ruta nueva; la ruta que llega al 90 % se cierra sola | RF-03.3, RF-03.5, RF-05.1 | Alta | Pasa |
| E2E-33 | Cliente | Cancelar un pedido a menos de 72 h de la recogida | Muestra el cargo escalonado, lo cobra y el pedido queda cancelado con su factura | RF-04.5 | Alta | Pasa |
| E2E-34 | Cliente | Reintentar desde el recibo un pago rechazado, primero con "Simular fallo" | Con el fallo sigue pendiente; con "Pagar" queda pagada | RF-04.4 | Alta | Pasa |
| E2E-35 | Conductor | Abrir "Mis rutas" | Ve las próximas y el historial de completadas, sin precios | RF-07.1, RNF-08 | Media | Pasa |
| E2E-36 | Plataforma | Abrir la lista de pedidos, un pedido y la lista de rutas | Ve los pedidos y las rutas de todas las empresas | RF-08.2 | Media | Pasa |
| E2E-37 | Cliente / Admin empresa | Consultar el historial de pedidos con cada rol | El usuario de sucursal ve solo su sucursal; el admin, toda la empresa | RF-02.3, RF-01.8 | Alta | Pasa |
| E2E-38 | Admin transportista | Ver las calificaciones de sus conductores | Ve el promedio por conductor sin saber qué empresa calificó; la plataforma sí lo ve | RF-02.6 | Baja | Pasa |
| E2E-39 | Admin empresa | Invitar a un usuario de sucursal, que elige su contraseña con el enlace del correo, y luego desactivarlo | Sale como INVITACIÓN ENVIADA hasta aceptar; no ve la gestión de usuarios; desactivado ya no puede entrar | RF-01.8 | Media | Pasa |
| E2E-40 | Admin transportista | Dar de alta un conductor, que acepta la invitación, y luego desactivarlo | Entra a sus pantallas de conductor; desactivado ya no puede entrar | RF-01.8 | Media | Pasa |
| E2E-41 | Cliente | Abrir las etiquetas de un pedido de 6 bultos e imprimirlas en térmica y en hoja carta | Una etiqueta por bulto: 6 páginas en térmica y 2 en carta, sin hojas en blanco | RF-02.7 | Media | Pasa |
| E2E-42 | Cliente | Entrar, recargar la página y cerrar sesión, mirando `document.cookie` y `localStorage` | Ningún token a la vista; la recarga conserva la sesión; cerrar sesión borra la cookie | RF-01.3, RNF-01 | Alta | Pasa |
| E2E-43 | Admin transportista | Entrar con 2FA marcando «Recordar este dispositivo», cerrar sesión y volver a entrar | El código se pide una sola vez; cerrar sesión no olvida el dispositivo | RF-01.6 | Media | Pasa |
| E2E-44 | Conductor (teléfono) | Cerrar sesión sin señal y recuperarla; volver a entrar con un cierre pendiente | Sale al instante; el cierre se completa al volver la señal y no borra la sesión nueva | RF-01.3, RNF-07 | Alta | Pasa |
| E2E-45 | Conductor (teléfono) y cliente | Con una ubicación simulada (geolocation y setGeolocation), abrir la ruta del día y tocar «Iniciar ruta»; el cliente abre el plan de su pedido y el camión avanza | La app enfoca la primera recogida y el conductor ve que comparte su ubicación; el cliente ve «Camión: última ubicación hace N s»; la API devuelve la posición nueva | RF-07.5 | Media | Pasa |
| E2E-46 | Público | Provocar un error de JavaScript sin capturar en la página de login (abierta con `?token=…`) | El navegador lo manda a `POST /errores-cliente`, que responde 204 y lo deja en el log como error; el reporte lleva la ruta sin la parte de «?» | RNF-01 | Media | Pasa |
| E2E-47 | Conductor (teléfono) y cliente | Recoger, tocar «No se pudo entregar» con el motivo y luego confirmar la devolución en el origen | El pedido queda DEVUELTO con el motivo y quién recibió; la ruta se completa y la factura queda pagada | RF-07.6 | Alta | Pasa |
| E2E-48 | Conductor (teléfono) | Confirmar una entrega sin conexión y recuperar la señal | La entrega se guarda en el teléfono, se envía sola al volver la señal y queda con la hora real | RF-07.3, RNF-07 | Alta | Pasa |
| E2E-49 | Admin transportista | Poner una fecha de vencimiento anterior a la ruta en el seguro de un camión y en la licencia de un conductor, y luego renovarlas | Vencidos, no reciben la ruta de ese día; asignar al conductor a mano muestra el motivo; al renovarlos, sí la reciben | RF-05.9 | Alta | Pasa |
| E2E-50 | Conductor (API) y cliente | Reportar una incidencia, entregar y abrir un reclamo desde el detalle del pedido | El cliente ve la incidencia sin el detalle del conductor; solo puede reclamar tras la entrega y una vez | RF-02.9 | Media | Pasa |
| E2E-51 | Transportista, plataforma y cliente | Responder el reclamo con la evidencia de la recogida y la entrega, y resolverlo | Le llega el correo al transportista, que responde una vez; la plataforma lee la respuesta y la evidencia antes de resolver; el cliente ve la nota, no la respuesta | RF-02.11, RF-02.9 | Media | Pasa |
| E2E-52 | Cliente | Editar el pedido con la ruta abierta y otra vez con la ruta cerrada | Abierta: cambia peso y bultos, con el precio nuevo a la vista; cerrada: solo quién recibe y la descripción; el enlace de seguimiento anterior deja de servir | RF-02.10 | Media | Pasa |
| E2E-53 | Cliente (dos dispositivos) | Fallar un inicio de sesión, revisar la actividad y cerrar las demás sesiones | La actividad muestra el intento y los accesos, sin IP; el otro dispositivo sale y este sigue dentro | RF-01.10 | Media | Pasa |
| E2E-54 | Cliente y administrador de su empresa | Cancelar un pedido y abrir la campana | El aviso lleva al pedido; que uno lo lea no lo marca leído para el otro | RF-06.6 | Media | Pasa |
| E2E-55 | Transportista y conductor | Cerrar una ruta y abrir la campana de cada uno | A los dos les llega la ruta asignada, lo leído es de cada uno y el conductor no ve montos | RF-06.7 | Media | Pasa |
| E2E-56 | Plataforma | Suspender y reactivar una empresa, y bloquear a uno de sus usuarios | Al suspenderla su usuario sale al instante y su pedido sigue; el administrador de la empresa no puede reactivar al bloqueado | RF-08.7 | Media | Pasa |
| E2E-57 | Plataforma | Suspender a un transportista con rutas sin completar y a otro sin rutas | El primero se rechaza con el motivo; el segundo queda suspendido, recibe el correo y no puede entrar hasta reactivarlo | RF-08.7 | Media | Pasa |
| E2E-58 | Transportista y conductor | Abrir el detalle de una ruta abierta y de la misma ya cerrada | El transportista ve el neto (precio menos 10 %) y, abierta, el aviso de que puede cambiar; el conductor no lo recibe | RF-04.8 | Media | Pasa |
| E2E-59 | Transportista | Marcar un día no disponible para un conductor y para un camión | Ese día no reciben rutas, ni a mano en el caso del conductor; marcar un día con ruta se rechaza y la nombra | RF-05.7 | Media | Pasa |
| E2E-60 | Transportista y plataforma | Avisar «No puedo hacer esta ruta» y reasignarla desde Incidencias | Avisa a la plataforma y no al cliente; al reasignar, correo a los dos transportistas y a los dos conductores | RF-05.8 | Media | Pasa |
| E2E-61 | Transportista, conductor (teléfono) y cliente | Dejar pasar 2 horas de la salida sin iniciar la ruta e iniciarla después | Sale ATRASADA, cada uno recibe un solo aviso y, al iniciarla, el cliente recibe la hora nueva | RF-05.6 | Media | Pasa |

## 7. Pruebas no funcionales (WBS 1.6.4)

| RNF | Cómo se verifica | Meta | Evidencia automática | Medición pendiente |
|---|---|---|---|---|
| RNF-01 Seguridad | Hash bcrypt; el código 2FA vence a los 10 minutos y se invalida tras 5 intentos; bloqueo de login; headers de helmet | Login en menos de 2 s | `auth.test.ts`, `dos-pasos.test.ts`, `health.test.ts`, `eventos.test.ts`, `peticiones.test.ts`, `erroresNavegador.test.ts`, `lib/reportarError.test.ts` | Tiempo de login: 10 intentos con DevTools → Network; anotar el promedio y el máximo; E2E-46 |
| RNF-02 Usabilidad | Formulario de una sola pantalla | Confirmación en menos de 3 s | `NuevoPedido.test.tsx` | Medir 10 envíos de pedido en DevTools |
| RNF-03 Rendimiento | Inserción más barata con Google Maps real | Segundos, no minutos | `insercion.test.ts` (lógica) | Medir 10 pedidos contra rutas de 5 o más paradas con la clave de Google real |
| RNF-04 Seguridad y confiabilidad de pagos | La tarjeta guarda solo marca, últimos 4 y token; la pasarela es una interfaz reemplazable; una liquidación se paga una sola vez; el precio nunca supera el envío individual | Sin número ni CVV guardados; sin pagos dobles | `tarjetas.test.ts`, `liquidaciones.test.ts`, `pricing.test.ts` | E2E-21, E2E-24, E2E-25, E2E-31 |
| RNF-05 Mantenibilidad | Ruteo no accede a las tablas de Core | Ningún acceso cruzado | Chequeo de frontera en `scripts/verificar.sh` (también en la CI) | Revisar que `ruteo/` use las funciones de `core/` (por ejemplo `pedidos.consultas`) y no consulte con Prisma las tablas de Core |
| RNF-06 Dependencias externas | Un fallo de SMTP no bloquea el cierre de la ruta | Se registra en el log y la ruta cierra | `notificaciones.test.ts` | Apagar el SMTP y cerrar una ruta |
| RNF-07 Móvil e integridad | Pantallas del conductor en un teléfono; la foto se reduce; la entrega es idempotente | Usable a 360 px; foto de 10 MB o menos; un solo registro | `reducirFoto.test.ts`, `operacion.test.ts` | E2E-11 y E2E-12 en un teléfono real |
| RNF-08 Control de acceso | Filtrar por rol y organización; 404 fuera del alcance; el conductor no ve precios | Sin fugas | `alcance.test.ts`, `errores.test.ts`, `MisRutas.test.tsx` | E2E-20, E2E-35, E2E-37, E2E-38 |

**Lighthouse y tiempos** (`cd e2e && npm run mediciones`; `-- --google` para usar distancias reales de Google Maps con la clave del `.env`, consume cuota):

- Levanta el backend aislado (puerto 3100, BD `_e2e` recién sembrada) y el frontend compilado para producción.
- Mide 10 logins (RNF-01) y 10 pedidos del mismo día y zona (RNF-02). Los pedidos se consolidan en una ruta que crece; los que entran a una ruta que ya tenía 5 o más paradas son la medición de inserción (RNF-03).
- Corre Lighthouse en 12 pantallas: landing y login (escritorio y móvil), los paneles de los cuatro tipos de usuario, la lista de pedidos, la creación de pedido y las rutas del conductor (lista y detalle, en móvil). La landing se mide además con su intro. Cada una va en un navegador nuevo, con la caché vacía, y falla si termina en otra dirección, por ejemplo redirigida al login.
- Metas: Accesibilidad de 90 o más, Buenas prácticas de 90 o más y Rendimiento de 70 o más.
- Deja en `e2e/mediciones/reporte/` el resumen (`resumen.md`), los datos (`resultados.json`) y un reporte HTML de Lighthouse por pantalla. Resultado del 2026-12-22: [`resultados-pruebas/lighthouse/resumen.md`](resultados-pruebas/lighthouse/resumen.md). Los reportes del 2026-12-13 siguen en [`reportes-lighthouse/`](reportes-lighthouse/).

**Simulación comparativa, CP-11** (`cd e2e && npm run simulacion`, unos 20 s; corre también en `verificar.sh`):

- Compara el mismo conjunto de pedidos con un vehículo dedicado por pedido y consolidado por el motor real, con el procedimiento del apartado 6.10.5 del informe. Cumple si el consolidado tiene menor costo, menos km y menor capacidad ociosa con 30, 60 y 120 pedidos; si no, el comando falla.
- Los datos semilla solo traen 10 pedidos, así que los conjuntos se generan en `e2e/simulacion/pedidos.ts` con una semilla fija: 5 empresas, eje de Santo Domingo, de 100 a 1,200 kg. El de 30 está dentro del de 60, y este dentro del de 120. Cada conjunto se reparte en 4 días con la flota de la semilla (6 camiones aprobados).
- En el individual, cada pedido va en el mismo camión que le tocó en el consolidado, con el mismo costo por km. La capacidad ociosa es el promedio de peso y volumen sin usar, ponderado por los km de cada tramo. Ningún escenario cuenta el viaje del camión hasta la primera recogida ni el regreso.
- Como referencia más exigente, también se compara contra el camión más pequeño donde cabe cada pedido. Esta no decide si CP-11 pasa.
- Antes de medir se cierran las rutas, como al corte: cada una pasa al camión libre más barato donde cabe su carga (ver 10.1).
- Las distancias son en línea recta × 1,3 (sin Google), para que la corrida sea repetible.
- Deja en `e2e/simulacion/reporte/` la tabla (`resumen.md`) y cada pedido con su ruta, su costo individual y su monto consolidado (`pedidos.csv`).

**Accesibilidad automática (axe-core)**, en `e2e/tests/08-accesibilidad.spec.ts` y `16-accesibilidad-formularios.spec.ts`. Corre con los E2E en la CI y bloquea `main` si falla:

| ID | Rol | Pantallas revisadas | Criterio | Estado |
|---|---|---|---|---|
| A11Y-01 | Sin sesión | Inicio, login, registro, recuperar clave, términos, privacidad, página no encontrada | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-02 | Admin empresa | Panel, pedidos, nuevo pedido, sucursales, usuarios, perfil | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-03 | Admin transportista | Panel, rutas, flota, conductores, ganancias | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-04 | Conductor (teléfono) | Ruta de hoy, mis rutas, perfil | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-05 | Plataforma | Panel, aprobaciones, pedidos, rutas, incidencias, liquidaciones | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-06 | Sin sesión | Restablecer clave y seguimiento, con un enlace no válido | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-07 | Admin empresa | Detalle del pedido, su ruta, su recibo y sus etiquetas; facturación | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-08 | Admin transportista y conductor (teléfono) | Detalle de la ruta de cada uno y perfil del transportista | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-09 | Plataforma | Empresas y su detalle, detalle de un transportista, de un pedido y de una ruta, reclamos, cobros, perfil | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-10 | Cliente | Editar un pedido, con el precio nuevo y con un campo inválido | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-11 | Conductor (teléfono) | Confirmar recogida y confirmar entrega, vacías y con su error | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-12 | Conductor (teléfono) | Reportar una incidencia, vacía y con su error | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-13 | Conductor (teléfono) | No se pudo entregar y confirmar devolución, vacías y con su error | Cero violaciones WCAG 2.1 A y AA | Pasa |
| A11Y-14 | Cliente y admin transportista | Abrir un reclamo, lista de reclamos y responderlo, con sus errores | Cero violaciones WCAG 2.1 A y AA | Pasa |

axe solo detecta lo que se puede revisar por código (contraste, etiquetas, roles, nombres de botones e imágenes). El resto, como el orden del foco o si un texto se entiende, queda para Lighthouse.

### 7.1 Pruebas de seguridad (OWASP ZAP y tests del backend)

Todas se hacen contra el sistema en local (`localhost`), nunca contra un servidor que no sea del proyecto.

**OWASP ZAP**, escaneo automático. Los dos pasos corren con un solo comando, `./e2e/zap/correr.sh` ([guía](../e2e/zap/README.md)):

1. **Baseline (pasivo) del frontend.** Contra una copia desechable de producción en el puerto 8180 ([cómo levantarla](superpowers/plans/2026-12-13-produccion-seguridad-carga.md)), nunca contra `carga-prod`. Comando: `docker run --rm -v "$PWD/reportes-zap:/zap/wrk" zaproxy/zap-stable zap-baseline.py -t http://host.docker.internal:8180 -j -r zap-baseline.html`.
2. **Escaneo activo autenticado de la API.**
   - Se importa la colección de Postman o la lista de endpoints.
   - Se agrega la cabecera `Authorization: Bearer <token>` de un usuario de cada rol, porque la API también acepta el JWT así (la app lo manda en una cookie).
   - Se corre el *Active Scan*.

Criterio: 0 alertas de riesgo Alto. Cada alerta Media o Baja se corrige o se justifica por escrito.

**Resultado (2026-12-26).** Repetido sobre la versión actual: 0 alertas Altas reales y 0 errores 5xx. La primera pasada encontró que un archivo mal formado respondía 500; ahora responde 400, y la segunda lo confirma. Detalle en [`resultados-pruebas/zap/resumen.md`](resultados-pruebas/zap/resumen.md).

**Resultado (2026-12-13).** Pasivo del frontend y activo de la API con 6 perfiles: anónimo y un usuario de cada rol. Informes en [`reportes-zap/`](reportes-zap/) (`antes/` es el pasivo previo a las correcciones). Los activos muestran alertas Altas porque ZAP no distingue los falsos positivos que se explican aquí.

| Alerta | Riesgo | Qué se hizo |
|---|---|---|
| nginx 1.31.7 con vulnerabilidades conocidas | Alta | Corregida: nginx 1.31.11. Ya no muestra su versión |
| CSP incompleta (4 alertas) | Media | Corregida: nonce distinto en cada respuesta, sin `unsafe-inline` |
| Faltan `Permissions-Policy`, `Cross-Origin-Opener-Policy` y `Cross-Origin-Resource-Policy` | Baja | Corregidas en `frontend/nginx.conf` |
| *SQL Injection* en cotizar y en registrar empresa | Alta | **Falso positivo.** ZAP comparó una respuesta normal con un 429 del límite de intentos. Repetido a mano sin el límite: en la cotización, las condiciones verdadera y falsa dan el mismo precio y `pg_sleep(5)` no la retrasa; el registro rechaza ambos correos con 400. Todo el SQL va parametrizado |
| *Path Traversal* en el perfil, sucursales y camiones | Alta, confianza baja | **Falso positivo.** El valor enviado se guarda como texto; ninguno de esos campos se usa para abrir archivos |
| Google Fonts sin verificación de integridad (SRI) | Media | Justificada: Google cambia ese archivo según el navegador y no se puede fijar su hash |
| Sitio solo por HTTP | Media | Justificada: la prueba es en local. En un servidor, Caddy pone HTTPS |
| Falta `Cross-Origin-Embedder-Policy` | Baja | Justificada: puede bloquear los mapas y las fuentes de Google |
| Script guardado que vuelve en el JSON | Baja, confianza baja | Justificada: la API responde JSON, React lo muestra como texto y la CSP bloquea scripts inyectados |

- **Límites de la prueba:** aunque se vaciaban los contadores cada 2 s, 8.367 peticiones recibieron 429, casi todas en cotizar, registro, login y recuperar clave. Esos endpoints quedaron menos probados.
- **Encontrado en los registros del servidor y no por ZAP:** 20 respuestas 500. Un texto con un carácter nulo (`\u0000`), o un nombre de sucursal que termina en `\`, llegaba hasta PostgreSQL y lo rechazaba. Corregido: el carácter nulo responde 400 y el nombre de sucursal se compara como texto literal.

**Casos de ataque dirigidos.** Se prueban con los tests del backend y no con Burp Suite: cubren los mismos casos y se repiten en cada CI.

| ID | OWASP Top 10 (2021) | Prueba | Esperado | Req. | Cubierto por (`backend/tests/`) |
|---|---|---|---|---|---|
| SEC-01 | A01 Control de acceso | Cambiar el ID de un pedido, una ruta o una factura por uno de otra empresa | 404, sin datos ajenos | RNF-08 | `pedidos-consultar`, `rutas`, `factura`, `sucursales`, `operacion` |
| SEC-02 | A01 Control de acceso | Usar el token de un CLIENTE en endpoints de ADMIN_PLATAFORMA o de transportista | 403 o 404 | RF-01.8 | `rutas`, `pedidos-consultar`, `auth`; Postman (05 Permisos) |
| SEC-03 | A01 Control de acceso | Pedir como conductor una ruta y buscar campos de precio o costo en la respuesta | Sin precios | RNF-08 | `rutas` |
| SEC-04 | A04 Diseño inseguro | Modificar en la petición el precio, el volumen o el estado de un pedido | El servidor lo ignora o lo rechaza; recalcula el precio | RF-04.1 | `pedidos-crear` |
| SEC-05 | A04 Diseño inseguro | Repetir la petición de confirmar entrega | Se registra una sola vez | RNF-07 | `operacion` |
| SEC-06 | A07 Fallas de autenticación | Probar claves sobre `/auth/login` | 429 a partir del sexto intento | RNF-01 | `auth`, `limite` |
| SEC-07 | A07 Fallas de autenticación | Probar códigos de 2FA y reusar un enlace de recuperación | Se invalida a los 5 intentos; el enlace sirve una sola vez | RF-01.5, RF-01.6 | `dos-pasos`, `recuperacion` |
| SEC-08 | A07 Fallas de autenticación | Token JWT alterado, vencido o con firma `none` | 401 | RF-01.3 | `auth` |
| SEC-09 | A03 Inyección | Comillas y SQL en la búsqueda, en direcciones y en notas; HTML o script en textos que se muestran | Sin error 500 ni ejecución de script | — | ZAP activo; `sucursales`, `operacion`, `camiones` (caracteres no válidos); la CSP bloqueó un script inyectado en el navegador |
| SEC-10 | A05 Configuración insegura | Revisar las cabeceras de respuesta | `X-Content-Type-Options`, sin `X-Powered-By` (helmet) | RNF-01 | `health`; ZAP pasivo |
| SEC-11 | A08 Integridad | Subir como foto de entrega un archivo que no es imagen o que pesa más de 10 MB | Rechazado | RNF-07 | `operacion` |
| SEC-12 | A07 Fallas de autenticación | Buscar el token de sesión o del dispositivo en el JSON, en `document.cookie`, en `localStorage` y en los logs; enviar la cookie alterada o vencida | No aparece en ninguno; cookie `HttpOnly` y `SameSite=Strict`; 401 | RF-01.3, RNF-01 | `cookies`; E2E-42 a E2E-44 |

**Sesión en cookie `HttpOnly` (SEC-12).** Es una mejora de defensa en profundidad decidida por el equipo, no un hallazgo de ZAP. Antes el JWT y el token del dispositivo recordado estaban en `localStorage`, donde cualquier script de la página podía leerlos y enviarlos a otro sitio.

- **Qué evita:** que un script inyectado (XSS) robe el token para usarlo desde otro equipo.
- **Qué no evita:** el XSS. Mientras la página esté abierta, ese script puede hacer peticiones con la sesión del usuario. Las defensas contra el XSS siguen siendo la CSP con nonce y que React muestra los datos como texto (SEC-09).
- **CSRF:** al viajar sola, una cookie abre ese riesgo. Lo cubren `SameSite=Strict`, que no la envía desde otros sitios, y CORS, que solo acepta credenciales de `FRONTEND_URL`.

**Dependencias vulnerables (A06:2021)**, con `npm audit` en `backend`, `frontend` y `e2e`:

- Criterio: 0 vulnerabilidades en lo que llega a producción (`npm audit --omit=dev`). Las de herramientas de prueba se corrigen o se justifican.
- Vigilancia continua: alertas y PRs de Dependabot (`.github/dependabot.yml`), también para las imágenes de Docker y las acciones de GitHub.
- Resultado (2026-12-12): de 33 paquetes afectados a 7. Backend, de 10 a 0 (4 llegaban a producción a través de Prisma); frontend, de 2 a 0; `e2e`, de 21 a 7.
- Resultado (2026-12-21): **0 vulnerabilidades** en los tres paquetes, también en las herramientas de prueba. Los 7 que quedaban eran de Newman y sus dependencias.

## 8. Validación técnica del diseño (WBS 1.6.6)

- **Modelo de datos:** las pruebas corren sobre el script 3FN real (`db/init/01_plataforma_logistica_3FN.sql`). `schema.test.ts` comprueba las restricciones del modelo y `seed.test.ts` comprueba que los datos semilla cargan.
- **Arquitectura:** se revisa que el monolito modular (Core / Ruteo y Pricing / Notificaciones / Pagos) se implementó como está en el diagrama del WBS 1.4.4.1.
- **Seguridad del diseño:** los tests de alcance (`alcance.test.ts`) comprueban el filtrado por rol y por organización (RNF-08).
- **Calidad del código:** el reporte de SonarCloud de `main` (deuda técnica, duplicación, vulnerabilidades) se adjunta como evidencia (último resultado en la sección 10).

## 9. Gestión de defectos (WBS 1.6.7)

1. Cada defecto que no se corrige en el momento se registra como un **issue en GitHub** con la etiqueta `bug`. Incluye la severidad (sección 4), los pasos para reproducirlo, el resultado esperado y el obtenido.
2. La corrección se hace en una rama `fix/<tema>` e incluye un **test de regresión** que falla antes del arreglo y pasa después.
3. Entra a `main` por un PR con la CI en verde. Si tiene issue, se cierra desde el PR (`Fixes #n`).
4. Evidencia para el informe: los commits `fix` del historial y sus PR. Al 2026-12-21 hay 143 commits de corrección de un total de 498. No se abrió ningún issue: los defectos se corrigieron directamente en su PR.

## 10. Resultados (WBS 1.7.7)

### Pruebas automáticas, ejecutadas el 2026-12-22

Verificación local completa (`scripts/verificar.sh`) sobre `f2bcd0f`, la misma que corre la CI. Su resumen está en [`resultados-pruebas/`](resultados-pruebas/); los reportes completos, con capturas, se guardan fuera del repositorio.

| Paquete | Archivos de prueba | Tests | Pasan | Sentencias | Ramas | Funciones | Líneas |
|---|---|---|---|---|---|---|---|
| Backend | 65 | 606 | 606 (100 %) | 98,23 % | 89,72 % | 99,04 % | 99,04 % |
| Frontend | 87 | 703 | 703 (100 %) | 97,79 % | 92,75 % | 97,14 % | 98,98 % |

Las dos coberturas superan el mínimo del 80 % en las cuatro métricas. En la medición anterior (2026-12-09) había 337 y 434 tests.

| Prueba | Resultado |
|---|---|
| Playwright (E2E y accesibilidad) | 77 de 77 tests pasan (4,7 min): los 61 casos E2E en 60 tests, 3 de humo y 14 de accesibilidad con axe (A11Y-01 a A11Y-14, cero violaciones WCAG 2.1 A y AA en 54 pantallas) |
| Postman / Newman | 107 peticiones (104 de la colección y 3 auxiliares), 423 de 423 aserciones pasan · tiempo medio 34 ms (máx. 192 ms). Hallazgo: un pedido con campos de más no se rechaza, se descartan; el precio enviado por el cliente se ignora y lo calcula el servidor |
| Simulación comparativa (CP-11) | **Cumple en los 3 conjuntos** (consolidado frente a individual en el mismo camión). 30 pedidos: costo −20,8 %, km −22,3 %, capacidad ociosa de 90,1 % a 80,7 %. 60: −30,7 %, −31,3 %, de 92,1 % a 83,0 %. 120: −44,9 %, −44,7 %, de 92,8 % a 75,6 %. También gana en todo frente al camión más pequeño donde cabe cada pedido: costo −8,4 %, −9,4 % y −25,0 % |
| SonarCloud (análisis del 2026-12-21, `f9af5c1`) | **Quality gate en verde.** 0 bugs, 0 vulnerabilidades, 0 security hotspots, 0 code smells abiertos (8 avisos S6845 de `tabIndex` aceptados: las tablas que se desplazan lo necesitan para el teclado), duplicación 0,3 %, cobertura 93,1 % |

Defecto encontrado por los E2E y corregido (2026-11-30): el login no se podía usar en el teléfono (el panel de marca tapaba el botón); Alto, RNF-07.

### Mediciones hechas a mano

Las que llevan fecha del 2026-12-13 o 14 son anteriores a varias funciones (ventanas de entrega, destinatario y seguimiento público, reclamos, entrega fallida, suspensión de cuentas). Hay que repetirlas antes del informe final.

| Prueba | Resultado |
|---|---|
| Mutation testing (Stryker), 2026-12-21 | `src/pagos/` y la cancelación de pedidos: **94,6 %** (651 de 688 mutantes detectados; 37 sobreviven, equivalentes o justificados). Antes de los 12 tests nuevos: 89,1 %. Detalle en [`resultados-pruebas/mutacion/`](resultados-pruebas/mutacion/resumen.md) |
| No funcionales (sección 7), 2026-12-22 | Sin Google (línea recta): Login 0,13 s promedio y 0,17 s máximo · Pedido 0,04 s y 0,08 s · Inserción en ruta de 5 o más paradas 0,04 s y 0,04 s (la ruta llegó a 20 paradas). Lighthouse en 12 pantallas, con la caché vacía: Rendimiento de 93 a 100; Accesibilidad, Buenas prácticas y SEO, 100 en todas ([detalle](resultados-pruebas/lighthouse/resumen.md)). Con Google Maps real, medido el 2026-12-13: Pedido 0,33 s y 1,45 s · Inserción 0,21 s y 0,26 s. RNF-05: se encontraron dos accesos directos de `ruteo/` a tablas de Core; se corrigieron y ahora lo revisa `verificar.sh` |
| OWASP ZAP | **0 Altas reales** (2026-12-13): 1 corregida y 2 tipos de falso positivo. Medias y Bajas: todas corregidas o justificadas (ver 7.1). Además, corregidas 20 respuestas 500 por caracteres no válidos. Repetido el 2026-12-26: **0 Altas reales y 0 errores 5xx**, tras corregir el 500 por archivos mal formados |
| Casos SEC-01 a SEC-12 | 12 de 12 cubiertos (2026-12-14), con tests automáticos en lugar de Burp Suite (ver 7.1) |

### 10.1 Qué camión usa cada ruta (CP-11, 2026-12-13)

El motor abría cada ruta con el camión libre más grande y la dejaba en él. Antes de cambiarlo se compararon cinco opciones con
el motor real, 10 semillas (la 11 de CP-11 y las 1 a 9) y la misma flota. Son los números de esa fecha: el motor
cambió después (ventanas de entrega, entre otros) y el resultado actual está en la tabla de la sección 10. Promedio por semilla:

| Pedidos | Opción | Costo (RD$) | Km | Capacidad ociosa | Rutas | Rechazados* | Costo frente a mismo camión | Costo frente a camión más pequeño |
|---|---|---|---|---|---|---|---|---|
| 30 | Motor anterior: el de mayor capacidad | 36.857 | 478 | 88,9 % | 8,6 | 0 | −21,7 % | +20,5 % |
| 30 | A. El más pequeño donde cabe | 28.030 | 512 | 76,1 % | 9,7 | 0 | −16,6 % | −8,4 % |
| 30 | B. El de menor costo por km | 28.030 | 512 | 76,1 % | 9,7 | 0 | −16,6 % | −8,4 % |
| 30 | C. El más pequeño con 70 % libre | 27.855 | 508 | 75,9 % | 9,7 | 0 | −17,3 % | −9,0 % |
| 30 | C. Con 80 % libre | 28.245 | 496 | 76,9 % | 9,2 | 0 | −19,4 % | −7,7 % |
| 30 | C. Con 90 % libre | 31.511 | 485 | 81,6 % | 8,7 | 0 | −20,7 % | +3,0 % |
| 30 | D. Crecer si no cabe | 27.681 | 504 | 74,7 % | 9,3 | 0 | −18,3 % | −9,5 % |
| 30 | D. Crecer, sin cerrar al 90 % si hay uno mayor libre | 27.053 | 493 | 73,6 % | 8,6 | 0 | −20,4 % | −11,6 % |
| 30 | D. Crecer solo si cuesta menos que una ruta nueva | 27.028 | 492 | 73,9 % | 9,0 | 0 | −20,2 % | −11,7 % |
| 30 | **E. Mayor capacidad y cambio al cerrar (elegida)** | 26.578 | 478 | 73,5 % | 8,6 | 0 | −22,4 % | −13,1 % |
| 60 | Motor anterior: el de mayor capacidad | 58.784 | 776 | 84,0 % | 11,4 | 0 | −38,0 % | −6,0 % |
| 60 | A. El más pequeño donde cabe | 52.254 | 895 | 73,6 % | 14,9 | 0 | −28,5 % | −16,5 % |
| 60 | B. El de menor costo por km | 52.254 | 895 | 73,6 % | 14,9 | 0 | −28,5 % | −16,5 % |
| 60 | C. El más pequeño con 70 % libre | 51.981 | 890 | 73,2 % | 14,7 | 0 | −28,9 % | −16,9 % |
| 60 | C. Con 80 % libre | 50.824 | 860 | 73,0 % | 13,4 | 0 | −31,4 % | −18,8 % |
| 60 | C. Con 90 % libre | 54.058 | 818 | 77,5 % | 12,2 | 0 | −34,9 % | −13,6 % |
| 60 | D. Crecer si no cabe | 51.979 | 881 | 72,8 % | 13,9 | 0 | −29,9 % | −16,9 % |
| 60 | D. Crecer, sin cerrar al 90 % si hay uno mayor libre | 49.484 | 820 | 71,3 % | 11,2 | 0 | −35,3 % | −20,9 % |
| 60 | D. Crecer solo si cuesta menos que una ruta nueva | 48.992 | 818 | 71,6 % | 13,0 | 0 | −35,3 % | −21,7 % |
| 60 | **E. Mayor capacidad y cambio al cerrar (elegida)** | 46.752 | 776 | 71,0 % | 11,4 | 0 | −38,5 % | −25,3 % |
| 120 | Motor anterior: el de mayor capacidad | 97.693 | 1.343 | 78,7 % | 16,3 | 0 | −47,5 % | −23,3 % |
| 120 | A. El más pequeño donde cabe | 93.105 | 1.485 | 72,3 % | 20,3 | 7 | −41,7 % | −25,9 % |
| 120 | B. El de menor costo por km | 93.105 | 1.485 | 72,3 % | 20,3 | 7 | −41,7 % | −25,9 % |
| 120 | C. El más pequeño con 70 % libre | 93.959 | 1.498 | 72,2 % | 20,4 | 5 | −41,4 % | −25,4 % |
| 120 | C. Con 80 % libre | 94.291 | 1.502 | 71,4 % | 20,0 | 1 | −41,3 % | −25,7 % |
| 120 | C. Con 90 % libre | 94.933 | 1.428 | 74,5 % | 17,9 | 1 | −44,5 % | −25,2 % |
| 120 | D. Crecer si no cabe | 92.837 | 1.474 | 71,4 % | 19,3 | 8 | −42,1 % | −26,0 % |
| 120 | D. Crecer, sin cerrar al 90 % si hay uno mayor libre | 93.759 | 1.438 | 71,2 % | 16,0 | 0 | −44,0 % | −26,3 % |
| 120 | D. Crecer solo si cuesta menos que una ruta nueva | 90.345 | 1.419 | 70,7 % | 18,6 | 5 | −44,3 % | −28,2 % |
| 120 | **E. Mayor capacidad y cambio al cerrar (elegida)** | 87.568 | 1.343 | 71,7 % | 16,3 | 0 | −47,7 % | −31,2 % |

\* Suma de las 10 semillas: con 120 pedidos son 1.200. Los rechazados no entran en el costo de ninguna columna.

**Se eligió la E:** la ruta abre con el camión más grande, para que quepan más pedidos, y al cerrar pasa al camión libre más barato
donde cabe la carga real. Es la de menor costo en los tres tamaños, con los mismos km y rutas que el motor anterior y ningún rechazo.
Frente al camión más pequeño gana en costo, km y capacidad ociosa en las 30 corridas; el motor anterior, en 13. El precio solo
puede bajar al cerrar.

- **A y B dan lo mismo** porque en la flota de la semilla el camión más pequeño es también el más barato por km.
- **A, B y C** llenan antes el camión: más rutas y más km. Con 120 pedidos rechazan algunos por falta de camión.
- **D** sube el costo por km de una ruta que ya tiene pedidos: entre el 3 % y el 12 % de los pedidos terminaban pagando más que
  el precio individual que se les mostró al crearlos.

**Límites de la E:**

- Con 120 pedidos, C (80 %) y D dejan algo menos de capacidad ociosa (hasta 1 punto).
- El precio ESTIMADO se calcula con el camión grande, así que al pedir se ve más alto que el FINAL.
- Una ruta en consolidación puede pasar a otro transportista al cerrar: el primero deja de verla.
- Si la demanda satura la flota (240 pedidos, 10 semillas) casi no ahorra: no quedan camiones libres a los que pasar. Rechaza lo
  mismo que el motor anterior (184 de 2.400); D, sin cerrar al 90 %, rechaza menos (154) pero cuesta más.
- Los transportistas cobran menos por la misma carga, porque el precio se calcula con un camión más barato.
