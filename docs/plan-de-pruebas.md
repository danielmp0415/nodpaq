# Plan de Pruebas, Validación y Criterios de Aceptación

Cubre los entregables del WBS **1.2.9** (este plan), **1.6.1–1.6.7** (ejecución de las pruebas) y **1.7.7** (resultados).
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
| 1.6.3 | API de caja negra | Endpoints del sistema levantado: contrato, códigos de error, permisos por rol | **Postman** + Newman | Colección ejecutable por línea de comandos | Pendiente |
| 1.6.4 | No funcionales | Rendimiento, confiabilidad, móvil y accesibilidad (RNF) | Tests automáticos + **Lighthouse** + mediciones (sección 7) | Mixto | Parcial |
| 1.6.4 | Seguridad | OWASP Top 10: escaneo automático y pruebas manuales de ataque (sección 7.1) | **OWASP ZAP** (automático) + **Burp Suite Community** (manual) | Contra Docker en local, nunca contra un servidor ajeno | Pendiente |
| 1.6.5 | Usabilidad | Facilidad de uso con usuarios reales | Tareas guiadas + cuestionario SUS (sección 8) | Manual, 5 participantes | Pendiente |
| 1.6.6 | Validación técnica del diseño | Arquitectura, modelo de datos y separación de módulos | Revisión + tests de esquema y alcance | Mixto | Hecho |
| 1.6.7 | Corrección de defectos | Registro y cierre de fallos | GitHub (rama `fix/*` + PR + CI) | Continuo | Hecho |

### Calidad continua (aplica a todos los niveles)

Cada cambio entra a `main` solo por un pull request con la CI de GitHub Actions en verde. La CI y `scripts/verificar.sh` corren:

1. **Lint con ESLint, con cero warnings.** Impone funciones de 30 líneas o menos, complejidad de 10 o menos, 3 parámetros o menos y prohíbe `any`.
2. **Los tests del backend y del frontend.** Exigen una cobertura mínima del 80 % en líneas, ramas, funciones y sentencias.
3. **Compilación de los dos paquetes.**
4. **Levantamiento con Docker y prueba de humo.** `/health` debe confirmar la conexión a la base de datos y el frontend debe responder.
5. **Análisis estático con SonarCloud** sobre `main`.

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
4. El SUS promedio es de 68 o más, el promedio de la industria. Al menos el 80 % de las tareas de usabilidad se completa sin ayuda.
5. Todo defecto Crítico o Alto encontrado está corregido y su corrección está cubierta por un test de regresión.

**Severidad de defectos:**

| Severidad | Definición | Ejemplo |
|---|---|---|
| Crítico | Pérdida o exposición de datos, o el flujo principal queda bloqueado | Un cliente ve pedidos de otra empresa |
| Alto | Un requerimiento Alta no se cumple y no hay alternativa | No se puede confirmar una entrega |
| Medio | El requerimiento se cumple con un rodeo o con un error visible | El precio se ve mal formateado |
| Bajo | Detalle visual o de texto | Error ortográfico |

## 5. Trazabilidad: requerimiento → prueba automática

Las rutas de los tests del backend son relativas a `backend/tests/`; las del frontend, a `frontend/src/`.

| Req. | Backend (integración) | Frontend (UI) |
|---|---|---|
| RF-01.1, RF-01.2 | `auth.test.ts`, `camiones.test.ts` | `paginas/publico/Registro.test.tsx` |
| RF-01.3 | `auth.test.ts` | `paginas/publico/Login.test.tsx`, `sesion/sesion.test.tsx` |
| RF-01.4 | `perfil.test.ts` | `paginas/Perfil.test.tsx` |
| RF-01.5 | `recuperacion.test.ts` | `paginas/publico/Recuperar.test.tsx` |
| RF-01.6 | `dos-pasos.test.ts` | `componentes/CampoCodigo.test.tsx`, `paginas/publico/Login.test.tsx` |
| RF-01.7 | `sucursales.test.ts` | `paginas/empresa/Sucursales.test.tsx` |
| RF-01.8 | `alcance.test.ts`, `errores.test.ts` | `componentes/RutaProtegida.test.tsx` |
| RF-01.9 | `auth.test.ts` | `paginas/publico/Terminos.test.tsx` |
| RF-02.1 | `pedidos-crear.test.ts` | `paginas/empresa/NuevoPedido.test.tsx` |
| RF-02.2, RF-02.3 | `pedidos-consultar.test.ts` | `paginas/empresa/Pedidos.test.tsx`, `paginas/empresa/DetallePedido.test.tsx` |
| RF-02.4 | `pedidos-consultar.test.ts` | `componentes/MapaRuta.test.tsx`, `lib/mapaRuta.test.ts`, `lib/dibujarRuta.test.ts` |
| RF-02.5 | `panel.test.ts` | `paginas/empresa/PanelEmpresa.test.tsx` |
| RF-02.6 | `calificaciones.test.ts` | `paginas/empresa/CalificarPedido.test.tsx`, `paginas/plataforma/Plataforma.test.tsx` |
| RF-03.1 a RF-03.6 | `insercion.test.ts`, `distancias.test.ts`, `rutas.test.ts` | `paginas/empresa/EvaluacionRutas.test.tsx`, `paginas/empresa/PedidoAsignado.test.tsx` |
| RF-03.7 | `horario.test.ts`, `fechas.test.ts` | `paginas/empresa/NuevoPedido.test.tsx` |
| RF-04.1, RF-04.2 | `pricing.test.ts` | `paginas/empresa/PedidoAsignado.estricto.test.tsx` |
| RF-04.3, RF-04.4 | `factura.test.ts`, `pagos.test.ts` | `paginas/empresa/DetallePedido.test.tsx` |
| RF-04.5 | `cancelacion.test.ts` | `paginas/empresa/Pedidos.test.tsx`, `paginas/empresa/DetallePedido.test.tsx` |
| RF-05.1, RF-05.2 | `cierre.test.ts` | — |
| RF-05.3, RF-05.4 | `rutas.test.ts`, `horario.test.ts` | `paginas/transportista/Rutas.test.tsx` |
| RF-05.5 | `camiones.test.ts`, `rutas.test.ts` | `paginas/transportista/Conductores.test.tsx` |
| RF-06.1 a RF-06.4 | `notificaciones.test.ts`, `correo.test.ts`, `aprobacion.test.ts` | — |
| RF-07.1 | `rutas.test.ts`, `progreso.test.ts` | `paginas/conductor/RutaDeHoy.test.tsx`, `paginas/conductor/MisRutas.test.tsx` |
| RF-07.2, RF-07.3 | `operacion.test.ts`, `codigoEntrega.test.ts` | `paginas/conductor/ConfirmarEntrega.test.tsx` |
| RF-07.4 | `incidencias.test.ts` | `paginas/conductor/ReportarIncidencia.test.tsx` |
| RF-08.1 | `aprobacion.test.ts` | `paginas/plataforma/Plataforma.test.tsx` |
| RF-08.2, RF-08.5 | `panel.test.ts`, `pedidos-consultar.test.ts` | `paginas/plataforma/Plataforma.test.tsx` |
| RF-08.3, RF-08.4 | `incidencias.test.ts`, `reasignacion.test.ts` | `componentes/ListaIncidencias.test.tsx` |

## 6. Pruebas funcionales de punta a punta (WBS 1.6.3)

Están automatizados con **Playwright** (carpeta `e2e/` en la raíz), contra el sistema real cargado con los datos semilla:

- Corren en Chromium de escritorio. El conductor usa un perfil de teléfono (Pixel 7), por RNF-07.
- Cada caso guarda una captura de pantalla, que sirve de evidencia para el informe (`npx playwright show-report`). Si un caso falla, también se guarda su traza.
- Los correos (código de 2FA, enlace de recuperación, avisos de recogida, entrega e incidencia) se leen en **Mailpit**, que los atrapa sin enviarlos.
- Cada caso se registra con su resultado (Pasa / Falla) y la fecha. Si falla, se agrega el número del issue en GitHub.

**Cómo correrlas** (Docker Desktop abierto; la primera vez `cd e2e && npm ci && npx playwright install chromium`):

```bash
cd e2e
npx playwright test            # los 20 casos + 3 de humo, ~1 minuto
npx playwright test --ui       # modo visual, paso a paso
npx playwright show-report     # reporte HTML con capturas de cada caso (evidencia)
```

- Recrean la BD `<POSTGRES_DB>_e2e` desde `db/init` (esquema + datos semilla) y levantan su propio backend (puerto 3100), frontend (5174) y Mailpit (correos en http://localhost:8025). No tocan la BD ni los puertos de desarrollo.
- El paso del tiempo se simula: el cierre de rutas llama a `POST /admin/jobs/ejecutar` con la hora de corte, y el teléfono del conductor fija su reloj en el día de la ruta.
- Sin clave de Google Maps: el backend calcula distancias en línea recta y el formulario usa las zonas de demo, así los resultados no dependen de un servicio externo.
- Corren también en `./scripts/verificar.sh` y en la CI de cada PR.

| Archivo (`e2e/tests/`) | Casos |
|---|---|
| `01-cuentas.spec.ts` | E2E-01 a E2E-06 |
| `02-ciclo-pedido.spec.ts` | E2E-07 a E2E-12, E2E-15 a E2E-17 |
| `03-operacion.spec.ts` | E2E-13, E2E-14, E2E-18 a E2E-20 |
| `04-pagos.spec.ts` | E2E-21 a E2E-23 |
| `05-liquidaciones.spec.ts` | E2E-24 a E2E-26 |

**Postman:** una colección (`e2e/postman/`) recorre la API del mismo ciclo, con aserciones de código HTTP, forma de la respuesta y tiempo de respuesta. También prueba con cada rol que los recursos ajenos respondan 404 (RNF-08). Se ejecuta con `npx newman run`, y el reporte HTML sirve de evidencia.

| ID | Rol | Flujo | Resultado esperado | Req. | Prioridad | Resultado |
|---|---|---|---|---|---|---|
| E2E-01 | Público | Registrar una empresa cliente y aceptar los términos | Se crea la cuenta y la persona inicia sesión | RF-01.1, RF-01.9 | Alta | Pasa |
| E2E-02 | Público | Registrar un transportista con un camión | La cuenta queda pendiente de aprobación | RF-01.2 | Alta | Pasa |
| E2E-03 | Plataforma | Aprobar el transportista de E2E-02 | Cambia el estado y le llega el correo de aprobación | RF-08.1, RF-06.4 | Alta | Pasa |
| E2E-04 | Cualquiera | Login con 2FA activo; escribir mal la clave 5 veces | Pide el código; tras 5 fallos bloquea 15 minutos | RF-01.3, RF-01.6, RNF-01 | Alta | Pasa |
| E2E-05 | Cualquiera | Recuperar la clave con el enlace del correo y reusar el enlace | La clave cambia; el enlace usado ya no sirve | RF-01.5 | Media | Pasa |
| E2E-06 | Admin empresa | Crear una sucursal y un usuario de sucursal | El usuario solo ve los pedidos de su sucursal | RF-01.7, RF-01.8 | Alta | Pasa |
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
| E2E-21 | Admin empresa | Agregar una tarjeta (primero con un número inválido), hacerla predeterminada y eliminarla | Rechaza el número inválido; queda una sola predeterminada; al eliminarla pasa a otra | — | Alta | Pasa |
| E2E-22 | Cliente | Ver el perfil y abrir un pedido nuevo | No ve métodos de pago; el origen trae la dirección de su sucursal y se puede cambiar | — | Media | Pasa |
| E2E-23 | Admin transportista | Cambiar la cuenta bancaria, primero con una contraseña errónea | Con la errónea no cambia y la sesión sigue; con la correcta muestra la cuenta nueva (solo últimos 4) | — | Alta | Pasa |
| E2E-24 | Plataforma | Elegir una liquidación pendiente y pagarla | Pide confirmar, transfiere el neto, la pasa a Pagadas y le llega el correo al transportista | — | Alta | Pasa |
| E2E-25 | Plataforma | Pagar todas las liquidaciones pendientes | No queda ninguna pendiente | — | Alta | Pasa |
| E2E-26 | Admin transportista | Ver sus ganancias | Cada ruta con bruto, comisión (10 %) y neto; sin columna de transportista | — | Media | Pasa |

## 7. Pruebas no funcionales (WBS 1.6.4)

| RNF | Cómo se verifica | Meta | Evidencia automática | Medición pendiente |
|---|---|---|---|---|
| RNF-01 Seguridad | Hash bcrypt; el código 2FA vence a los 10 minutos y se invalida tras 5 intentos; bloqueo de login; headers de helmet | Login en menos de 2 s | `auth.test.ts`, `dos-pasos.test.ts`, `health.test.ts` | Tiempo de login: 10 intentos con DevTools → Network; anotar el promedio y el máximo |
| RNF-02 Usabilidad | Formulario de una sola pantalla | Confirmación en menos de 3 s | `NuevoPedido.test.tsx` | Medir 10 envíos de pedido en DevTools |
| RNF-03 Rendimiento | Inserción más barata con Google Maps real | Segundos, no minutos | `insercion.test.ts` (lógica) | Medir 10 pedidos contra rutas de 5 o más paradas con la clave de Google real |
| RNF-04 Confiabilidad | Decisión de alcance documentada | Documentada | — | Revisión documental |
| RNF-05 Mantenibilidad | Ruteo no accede a las tablas de Core | Ningún acceso cruzado | — | Revisar que `ruteo/` use las funciones de `core/` (por ejemplo `pedidos.consultas`) y no consulte con Prisma las tablas de Core |
| RNF-06 Dependencias externas | Un fallo de SMTP no bloquea el cierre de la ruta | Se registra en el log y la ruta cierra | `notificaciones.test.ts` | Apagar el SMTP y cerrar una ruta |
| RNF-07 Móvil e integridad | Pantallas del conductor en un teléfono; la foto se reduce; la entrega es idempotente | Usable a 360 px; foto de 10 MB o menos; un solo registro | `reducirFoto.test.ts`, `operacion.test.ts` | E2E-11 y E2E-12 en un teléfono real |
| RNF-08 Control de acceso | Filtrar por rol y organización; 404 fuera del alcance; el conductor no ve precios | Sin fugas | `alcance.test.ts`, `errores.test.ts`, `MisRutas.test.tsx` | E2E-20 |

**Lighthouse** (Chrome DevTools, o `npx lighthouse <url> --preset=desktop|--form-factor=mobile`):

- Se corre en el login, la lista de pedidos, la creación de pedido y la ruta del conductor (en modo móvil).
- Metas: Accesibilidad de 90 o más, Buenas prácticas de 90 o más y Rendimiento de 70 o más. El Rendimiento se mide en el entorno de desarrollo, que no está optimizado.

### 7.1 Pruebas de seguridad (OWASP ZAP y Burp Suite)

Todas se hacen contra el sistema en local (`localhost`), nunca contra un servidor que no sea del proyecto.

**OWASP ZAP**, escaneo automático:

1. **Baseline (pasivo) del frontend y la API.** Comando: `docker run --rm --network host zaproxy/zap-stable zap-baseline.py -t http://localhost:5173 -r zap-baseline.html`.
2. **Escaneo activo autenticado de la API.**
   - Se importa la colección de Postman o la lista de endpoints.
   - Se agrega la cabecera `Authorization: Bearer <token>` de un usuario de cada rol, porque la API usa un token JWT.
   - Se corre el *Active Scan*.

Criterio: 0 alertas de riesgo Alto. Cada alerta Media o Baja se corrige o se justifica por escrito (por ejemplo, la cabecera CSP del servidor de desarrollo de Vite).

**Burp Suite Community**, pruebas manuales dirigidas con Proxy y Repeater:

| ID | OWASP Top 10 (2021) | Prueba | Esperado | Req. |
|---|---|---|---|---|
| SEC-01 | A01 Control de acceso | Cambiar el ID de un pedido, una ruta o una factura por uno de otra empresa | 404, sin datos ajenos | RNF-08 |
| SEC-02 | A01 Control de acceso | Usar el token de un CLIENTE en endpoints de ADMIN_PLATAFORMA o de transportista | 403 o 404 | RF-01.8 |
| SEC-03 | A01 Control de acceso | Pedir como conductor una ruta y buscar campos de precio o costo en la respuesta | Sin precios | RNF-08 |
| SEC-04 | A04 Diseño inseguro | Modificar en la petición el precio, el volumen o el estado de un pedido | El servidor lo ignora o lo rechaza; recalcula el precio | RF-04.1 |
| SEC-05 | A04 Diseño inseguro | Repetir la petición de confirmar entrega (Repeater) | Se registra una sola vez | RNF-07 |
| SEC-06 | A07 Fallas de autenticación | Probar claves con Intruder sobre `/auth/login` | 429 a partir del sexto intento | RNF-01 |
| SEC-07 | A07 Fallas de autenticación | Probar códigos de 2FA y reusar un enlace de recuperación | Se invalida a los 5 intentos; el enlace sirve una sola vez | RF-01.5, RF-01.6 |
| SEC-08 | A07 Fallas de autenticación | Token JWT alterado, vencido o con firma `none` | 401 | RF-01.3 |
| SEC-09 | A03 Inyección | Comillas y SQL en la búsqueda, en direcciones y en notas; HTML o script en textos que se muestran | Sin error 500 ni ejecución de script | — |
| SEC-10 | A05 Configuración insegura | Revisar las cabeceras de respuesta | `X-Content-Type-Options`, sin `X-Powered-By` (helmet) | RNF-01 |
| SEC-11 | A08 Integridad | Subir como foto de entrega un archivo que no es imagen o que pesa más de 10 MB | Rechazado | RNF-07 |

## 8. Pruebas de usabilidad (WBS 1.6.5)

- **Participantes:** 5. Bastan para detectar alrededor del 85 % de los problemas, según Nielsen. Deben representar los roles cliente, transportista y conductor.
- **Método:**
  1. Cada participante recibe tareas sin instrucciones paso a paso.
  2. Se observa en silencio y se anota el tiempo, los errores y si pidió ayuda.
  3. Al final, responde el cuestionario **SUS** (System Usability Scale, 10 preguntas en escala de 1 a 5).

**Tareas:**

| ID | Rol | Tarea | Éxito |
|---|---|---|---|
| U-01 | Cliente | "Envía 3 cajas de 20 kg de tu sucursal a Santiago para el jueves" | Pedido creado en menos de 3 minutos |
| U-02 | Cliente | "¿Cuánto te has ahorrado este mes?" | Responde con la cifra del panel |
| U-03 | Cliente | "Cancela el pedido que creaste" | Pedido cancelado y entiende el cargo |
| U-04 | Conductor | "Entrega el siguiente pedido de tu ruta" (en un teléfono) | Entrega confirmada con el código |
| U-05 | Transportista | "Asigna otro conductor a la ruta de mañana" | Conductor cambiado |

**Registro por participante:** tareas completadas sin ayuda, tiempo por tarea, número de errores, puntaje SUS y comentarios libres.

**Cálculo del SUS:**

- En las preguntas impares se suma (respuesta − 1).
- En las pares se suma (5 − respuesta).
- El total se multiplica por 2,5.

## 9. Validación técnica del diseño (WBS 1.6.6)

- **Modelo de datos:** las pruebas corren sobre el script 3FN real (`db/init/01_plataforma_logistica_3FN.sql`). `schema.test.ts` comprueba las restricciones del modelo y `seed.test.ts` comprueba que los datos semilla cargan.
- **Arquitectura:** se revisa que el monolito modular (Core / Ruteo y Pricing / Notificaciones / Pagos) se implementó como está en el diagrama del WBS 1.4.4.1.
- **Seguridad del diseño:** los tests de alcance (`alcance.test.ts`) comprueban el filtrado por rol y por organización (RNF-08).
- **Calidad del código:** el reporte de SonarCloud de `main` (deuda técnica, duplicación, vulnerabilidades) se adjunta como evidencia.

## 10. Gestión de defectos (WBS 1.6.7)

1. Cada defecto se registra como un **issue en GitHub** con la etiqueta `bug`. Incluye la severidad (sección 4), los pasos para reproducirlo, el resultado esperado y el obtenido.
2. La corrección se hace en una rama `fix/<tema>` e incluye un **test de regresión** que falla antes del arreglo y pasa después.
3. Entra a `main` por un PR con la CI en verde. El issue se cierra desde el PR (`Fixes #n`).
4. Evidencia para el informe: el número de commits `fix(...)` en el historial y los issues cerrados. Al 2026-11-29 hay 47 commits de corrección de un total de 139.

## 11. Resultados (WBS 1.7.7)

### Pruebas automáticas, ejecutadas el 2026-11-29 sobre `main`

| Paquete | Archivos de prueba | Tests | Pasan | Sentencias | Ramas | Funciones | Líneas |
|---|---|---|---|---|---|---|---|
| Backend | 34 | 285 | 285 (100 %) | 97,94 % | 89,85 % | 98,83 % | 98,64 % |
| Frontend | 49 | 360 | 360 (100 %) | 98,26 % | 92,42 % | 98,33 % | 99,12 % |

Las dos coberturas superan el mínimo del 80 % en las cuatro métricas.

### Pendiente de completar

| Prueba | Resultado |
|---|---|
| Playwright | 20 de 20 casos pasan (2026-11-29, ~1 min). Defecto encontrado y corregido: el login no se podía usar en el teléfono (el panel de marca tapaba el botón); Alto, RNF-07 |
| Postman / Newman | __ peticiones, __ aserciones pasan · tiempo medio __ ms |
| No funcionales (sección 7) | Login __ s · Pedido __ s · Inserción __ s · Lighthouse: Accesibilidad __, Buenas prácticas __, Rendimiento __ |
| OWASP ZAP | Alertas: Altas __ · Medias __ · Bajas __ (corregidas o justificadas: __) |
| Burp Suite (SEC-01 a SEC-11) | __ de 11 pasan |
| Usabilidad (sección 8) | SUS promedio __ · Tareas sin ayuda __ % |
