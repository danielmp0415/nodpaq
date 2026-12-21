# Diccionario de datos

Base de datos PostgreSQL de la plataforma, en tercera forma normal. Revisado el 2026-12-21 contra `information_schema` de la base
creada por [`db/init/01_plataforma_logistica_3FN.sql`](../db/init/01_plataforma_logistica_3FN.sql) más los cambios de
[`db/cambios/`](../db/cambios/). Si el esquema cambia, este documento se actualiza en el mismo PR.

**33 tablas y 296 columnas.** Convenciones: cada columna lleva el nombre de su tabla como sufijo; los
identificadores son enteros autoincrementales salvo `vehiculo` (placa), `parada` (clave compuesta), `limite_peticion` y
`secuencia_ncf` (texto) y las tablas 1 : 0..1 que usan como clave la de su pedido o ruta; los montos van en pesos
dominicanos (RD$) y las fechas en hora local de Santo Domingo. Llaves: **PK** primaria, **FK** foránea, **UQ** valor único.

## Catálogos

### `tipo_usuario`

Roles de usuario: administrador de empresa, operador de sucursal, administrador de transportista, conductor y administrador de la plataforma.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_tipo_usuario` | INTEGER | No | autoincremental | PK | Identificador |
| `nombre_tipo_usuario` | VARCHAR(50) | No |  | UQ | Nombre del rol |
| `descripcion_tipo_usuario` | VARCHAR(150) | Sí |  |  | Descripción |

### `tipo_incidencia`

Tipos de incidencia que puede reportar un conductor: retraso, avería del vehículo, carga dañada, dirección incorrecta y destinatario ausente. «Transportista no disponible» solo lo crea el transportista al rechazar una ruta (RF-05.8).

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_tipo_incidencia` | INTEGER | No | autoincremental | PK | Identificador |
| `nombre_tipo_incidencia` | VARCHAR(60) | No |  | UQ | Nombre |
| `descripcion_tipo_incidencia` | VARCHAR(150) | Sí |  |  | Descripción |

## Clientes y sucursales

### `cliente`

Empresa que envía carga (generadora de carga). Es la unidad de aislamiento de datos entre empresas.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_cliente` | INTEGER | No | autoincremental | PK | Identificador |
| `razon_social_cliente` | VARCHAR(150) | No |  |  | Razón social |
| `nombre_comercial_cliente` | VARCHAR(150) | Sí |  |  | Nombre comercial |
| `rnc_cliente` | VARCHAR(11) | No |  | UQ | RNC de la empresa (9 u 11 dígitos), único |
| `nombre_contacto_cliente` | VARCHAR(100) | Sí |  |  | Nombre de contacto |
| `correo_cliente` | VARCHAR(120) | Sí |  |  | Correo electrónico |
| `estado_cliente` | VARCHAR(20) | No | 'ACTIVO' |  | ACTIVO o SUSPENDIDA. Suspendida, sus usuarios no pueden entrar, pero cada uno conserva su estado propio |
| `logo_cliente` | VARCHAR(60) | Sí |  |  | Archivo del logo (JPG o PNG ≤ 1 MB) en la carpeta de subidas; sale en el menú y en los recibos |
| `fecha_registro_cliente` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de registro |

### `sucursal`

Punto de recogida de una empresa. Una empresa tiene una sucursal principal y puede tener más.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_sucursal` | INTEGER | No | autoincremental | PK | Identificador |
| `id_cliente_sucursal` | INTEGER | No |  | FK → cliente | Referencia a `cliente` |
| `nombre_sucursal` | VARCHAR(100) | No |  |  | Nombre |
| `provincia_sucursal` | VARCHAR(80) | No |  |  | Provincia |
| `municipio_sucursal` | VARCHAR(80) | Sí |  |  | Municipio |
| `direccion_recogida_sucursal` | VARCHAR(200) | No |  |  | Dirección de recogida |
| `latitud_sucursal` | DECIMAL(9,6) | Sí |  |  | Latitud |
| `longitud_sucursal` | DECIMAL(9,6) | Sí |  |  | Longitud |
| `es_principal_sucursal` | BOOLEAN | No | false |  | Indica si es la sucursal principal de la empresa |
| `estado_sucursal` | VARCHAR(20) | No |  |  | ACTIVA o INACTIVA. Se desactiva si no es la principal, no tiene usuarios ACTIVO o INVITADO y sus usuarios no tienen pedidos en curso; inactiva no se asigna a usuarios |
| `id_encargado_sucursal` | INT | Sí |  | FK → usuario_cliente | Usuario ACTIVO de la sucursal; su teléfono es el contacto de recogida que ve el conductor. Se quita si se desactiva o cambia de sucursal |
| `fecha_creacion_sucursal` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de creación |

## Transportistas, conductores y vehículos

### `transportista`

Empresa de transporte que aporta camiones y conductores. Opera solo después de que la plataforma la aprueba.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_transportista` | INTEGER | No | autoincremental | PK | Identificador |
| `razon_social_transportista` | VARCHAR(150) | No |  |  | Razón social |
| `rnc_transportista` | VARCHAR(11) | No |  | UQ | RNC del transportista, único |
| `nombre_contacto_transportista` | VARCHAR(100) | Sí |  |  | Nombre de contacto |
| `correo_transportista` | VARCHAR(120) | Sí |  |  | Correo electrónico |
| `provincia_transportista` | VARCHAR(80) | Sí |  |  | Provincia |
| `direccion_transportista` | VARCHAR(200) | Sí |  |  | Dirección |
| `calificacion_transportista` | DECIMAL(3,2) | Sí |  |  | Promedio de las calificaciones recibidas (1 a 5) |
| `banco_transportista` | VARCHAR(60) | Sí |  |  | Banco |
| `tipo_cuenta_transportista` | VARCHAR(10) | Sí |  |  | AHORROS o CORRIENTE |
| `cuenta_bancaria_transportista` | VARCHAR(30) | Sí |  |  | Número de la cuenta donde recibe las liquidaciones |
| `titular_cuenta_transportista` | VARCHAR(100) | Sí |  |  | Titular de la cuenta |
| `estado_transportista` | VARCHAR(20) | No |  |  | PENDIENTE, APROBADO, RECHAZADO o SUSPENDIDO (lo decide la plataforma). Suspendido no recibe rutas y sus usuarios no entran; reactivado vuelve a APROBADO |
| `fecha_registro_transportista` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de registro |

### `conductor`

Chofer de un transportista. Puede tener una cuenta de usuario para la aplicación del conductor.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_conductor` | INTEGER | No | autoincremental | PK | Identificador |
| `id_transportista_conductor` | INTEGER | No |  | FK → transportista | Referencia a `transportista` |
| `nombre_conductor` | VARCHAR(100) | No |  |  | Nombre |
| `cedula_conductor` | VARCHAR(13) | No |  | UQ | Cédula de identidad, única |
| `fecha_nacimiento_conductor` | DATE | Sí |  |  | Fecha de nacimiento |
| `licencia_conducir_conductor` | VARCHAR(20) | No |  |  | Licencia de conducir |
| `vencimiento_licencia_conductor` | DATE | Sí |  |  | Último día en que vale la licencia (RF-05.9); vacía, solo se avisa |

### `vehiculo`

Camión de un transportista, con su capacidad y su costo por kilómetro.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `placa_vehiculo` | VARCHAR(10) | No |  | PK | Placa del camión (clave primaria) |
| `id_transportista_vehiculo` | INTEGER | No |  | FK → transportista | Referencia a `transportista` |
| `alto_vehiculo` | DECIMAL(6,2) | Sí |  |  | Alto de la caja, en metros |
| `ancho_vehiculo` | DECIMAL(6,2) | Sí |  |  | Ancho de la caja, en metros |
| `profundidad_vehiculo` | DECIMAL(6,2) | Sí |  |  | Profundidad de la caja, en metros |
| `capacidad_peso_kg_vehiculo` | DECIMAL(10,2) | No |  |  | Peso máximo que admite, en kg |
| `capacidad_volumen_m3_vehiculo` | DECIMAL(10,2) | No |  |  | Volumen máximo que admite, en m³ |
| `poliza_seguro_vehiculo` | VARCHAR(30) | Sí |  |  | Póliza del seguro |
| `vencimiento_poliza_vehiculo` | DATE | Sí |  |  | Último día en que vale el seguro (RF-05.9); vacía, solo se avisa |
| `costo_km_vehiculo` | DECIMAL(10,2) | No |  |  | Costo por kilómetro (RD$); base del costo de la ruta (RF-04.1) |
| `modelo_vehiculo` | VARCHAR(10) | No | 'carga' |  | Ilustración del camión en la aplicación: carga o trailer |
| `color_vehiculo` | CHAR(7) | No | '#FDBC22' |  | Color de la ilustración (#RRGGBB) |

## Usuarios y acceso

### `usuario_cliente`

Cuenta de una persona de una empresa: administrador de la empresa u operador de una sucursal.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_usuario_cliente` | INTEGER | No | autoincremental | PK | Identificador |
| `id_cliente_usuario` | INTEGER | No |  | FK → cliente | Referencia a `cliente` |
| `id_tipo_usuario_cliente` | INTEGER | No |  | FK → tipo_usuario | Referencia a `tipo_usuario` |
| `id_sucursal_usuario` | INTEGER | Sí |  | FK → sucursal | Sucursal del operador; nula para el administrador de la empresa |
| `nombre_usuario_cliente` | VARCHAR(100) | No |  |  | Nombre |
| `correo_usuario_cliente` | VARCHAR(120) | No |  | UQ | Correo electrónico |
| `telefono_cliente` | VARCHAR(15) | Sí |  |  | Teléfono |
| `usuario_cliente` | VARCHAR(50) | No |  | UQ | Usuario |
| `clave_cliente` | VARCHAR(255) | No |  |  | Hash bcrypt de la contraseña |
| `estado_usuario_cliente` | VARCHAR(20) | No |  |  | ACTIVO, INVITADO (creado por su administrador; entra al elegir su contraseña con el enlace), INACTIVO (lo desactivó su empresa) o BLOQUEADO (lo bloqueó la plataforma; solo ella lo quita) |
| `dos_pasos_activo_usuario_cliente` | BOOLEAN | No | false |  | Si el inicio de sesión pide un código por correo |
| `version_sesion_usuario_cliente` | INTEGER | No | 0 |  | Sube al cerrar todas las sesiones o cambiar la clave; invalida los tokens anteriores |
| `notificaciones_leidas_hasta` | TIMESTAMP | Sí |  |  | Hasta cuándo leyó la campana; no leídas = las enviadas después (NULL: todas sin leer) |

### `usuario_conductor`

Cuenta del lado transportista: su administrador o un conductor (vinculado a `conductor`).

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_usuario_transportista` | INTEGER | No | autoincremental | PK | Identificador |
| `id_transportista_usuario` | INTEGER | No |  | FK → transportista | Referencia a `transportista` |
| `id_tipo_usuario_transportista` | INTEGER | No |  | FK → tipo_usuario | Referencia a `tipo_usuario` |
| `nombre_usuario_transportista` | VARCHAR(100) | No |  |  | Nombre |
| `correo_usuario_transportista` | VARCHAR(120) | No |  | UQ | Correo electrónico |
| `telefono_transportista` | VARCHAR(15) | Sí |  |  | Teléfono |
| `usuario_transportista` | VARCHAR(50) | No |  | UQ | Usuario |
| `clave_transportista` | VARCHAR(255) | No |  |  | Hash bcrypt de la contraseña |
| `estado_usuario_transportista` | VARCHAR(20) | No |  |  | ACTIVO, INVITADO (conductor que aún no elige su contraseña) o INACTIVO |
| `dos_pasos_activo_usuario_transportista` | BOOLEAN | No | false |  | Si el inicio de sesión pide un código por correo |
| `version_sesion_usuario_transportista` | INTEGER | No | 0 |  | Sube al cerrar todas las sesiones o cambiar la clave; invalida los tokens anteriores |
| `id_conductor_transportista` | INTEGER | Sí |  | FK → conductor, UQ | Conductor vinculado; nulo para el administrador del transportista (relación 1 : 0..1) |
| `notificaciones_leidas_hasta` | TIMESTAMP | Sí |  |  | Hasta cuándo leyó la campana; no leídas = los avisos posteriores (NULL: todos sin leer) |

### `usuario_admin`

Cuenta de la plataforma (administrador del sistema).

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_admin_sistema` | INTEGER | No | autoincremental | PK | Identificador |
| `id_tipo_usuario_admin_sistema` | INTEGER | No |  | FK → tipo_usuario | Referencia a `tipo_usuario` |
| `nombre_admin_sistema` | VARCHAR(100) | No |  |  | Nombre |
| `correo_admin_sistema` | VARCHAR(120) | No |  | UQ | Correo electrónico |
| `telefono_admin_sistema` | VARCHAR(15) | Sí |  |  | Teléfono |
| `usuario_admin_sistema` | VARCHAR(50) | No |  | UQ | Usuario |
| `clave_admin_sistema` | VARCHAR(255) | No |  |  | Hash bcrypt de la contraseña |
| `estado_admin_sistema` | VARCHAR(20) | No |  |  | ACTIVO o INACTIVO |
| `fecha_registro_admin_sistema` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de registro |
| `dos_pasos_activo_admin_sistema` | BOOLEAN | No | false |  | Si el inicio de sesión pide un código por correo |
| `version_sesion_admin_sistema` | INTEGER | No | 0 |  | Sube al cerrar todas las sesiones o cambiar la clave; invalida los tokens anteriores |

### `codigo_verificacion`

Códigos de un solo uso enviados por correo: inicio de sesión en dos pasos, recuperar la clave y recordar un dispositivo. Se guarda solo su hash.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_codigo` | INTEGER | No | autoincremental | PK | Identificador |
| `id_usuario_cliente_codigo` | INTEGER | Sí |  | FK → usuario_cliente | Dueño del código si es usuario de empresa (exactamente uno de los tres dueños no es nulo) |
| `id_usuario_transportista_codigo` | INTEGER | Sí |  | FK → usuario_conductor | Dueño del código si es usuario de transportista |
| `id_admin_codigo` | INTEGER | Sí |  | FK → usuario_admin | Dueño del código si es administrador de la plataforma |
| `proposito_codigo` | VARCHAR(20) | No |  |  | LOGIN_2FA, RECUPERAR_CLAVE o DISPOSITIVO |
| `codigo_hash_codigo` | VARCHAR(255) | No |  |  | Hash del código; el código en claro solo viaja en el correo |
| `correo_destino_codigo` | VARCHAR(120) | No |  |  | Correo al que se envió el código |
| `fecha_creacion_codigo` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de creación |
| `fecha_expiracion_codigo` | TIMESTAMP | No |  |  | Fecha de expiración |
| `fecha_uso_codigo` | TIMESTAMP | Sí |  |  | Cuándo se usó; nulo mientras no se use |
| `intentos_codigo` | SMALLINT | No | 0 |  | Intentos fallidos; al llegar al máximo el código deja de servir |

### `limite_peticion`

Contadores de los límites de peticiones (antiabuso) por IP, correo o empresa. Sobreviven a los reinicios del servidor.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `clave_limite` | VARCHAR(200) | No |  | PK | Limitador y sujeto: «<limitador>:<ip, correo o empresa>» |
| `cuenta_limite` | INTEGER | No |  |  | Peticiones hechas en la ventana vigente |
| `desde_limite` | TIMESTAMP | No |  |  | Inicio de la ventana vigente |

### `error_navegador`

Errores que el frontend no pudo manejar, para que el administrador de la plataforma los revise. El job borra los de más de 30 días.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_error` | INTEGER | No | autoincremental | PK | Identificador |
| `fecha_error` | TIMESTAMP | No | ahora |  | Cuándo llegó el reporte (con índice) |
| `tipo_error` | VARCHAR(10) | No |  |  | render, error o promesa |
| `mensaje_error` | VARCHAR(500) | No |  |  | Mensaje, con los correos y los números largos tapados |
| `ruta_error` | VARCHAR(200) | No |  |  | Página donde pasó, sin parámetros |
| `stack_error` | VARCHAR(4000) | Sí |  |  | Pila de llamadas (minificada; se traduce con los source maps) |
| `cuenta_error` | VARCHAR(40) | Sí |  |  | «tabla:id» del usuario si tenía sesión; no se guarda la IP |

### `actividad_cuenta`

Accesos y cambios de seguridad que cada usuario ve en su perfil. Sin IP; el job borra los de más de 90 días.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_actividad` | INTEGER | No | autoincremental | PK | Identificador |
| `tabla_actividad` | VARCHAR(20) | No |  |  | cliente, transportista o admin: la tabla del usuario (índice con el usuario y la fecha) |
| `id_usuario_actividad` | INTEGER | No |  |  | El usuario en esa tabla |
| `tipo_actividad` | VARCHAR(30) | No |  |  | LOGIN, LOGIN_FALLIDO, CLAVE_CAMBIADA, DOS_PASOS_ACTIVADO, DOS_PASOS_DESACTIVADO o SESIONES_CERRADAS |
| `fecha_actividad` | TIMESTAMP | No | ahora |  | Cuándo pasó |
| `navegador_actividad` | VARCHAR(60) | No |  |  | Navegador y sistema resumidos («Chrome · macOS»); no se guarda el User-Agent entero |

## Rutas y pedidos

### `ruta`

Viaje de un camión con un conductor en una fecha. Agrupa los pedidos consolidados y acumula su peso, volumen y costo.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_ruta` | INTEGER | No | autoincremental | PK | Identificador |
| `placa_vehiculo_ruta` | VARCHAR(10) | No |  | FK → vehiculo | Referencia a `vehiculo` |
| `id_conductor_ruta` | INTEGER | No |  | FK → conductor | Referencia a `conductor` |
| `origen_provincia_ruta` | VARCHAR(80) | No |  |  | Provincia de la primera recogida |
| `destino_provincia_ruta` | VARCHAR(80) | No |  |  | Provincia de la última entrega |
| `fecha_salida_ruta` | TIMESTAMP | No |  |  | Fecha de salida |
| `fecha_llegada_estimada_ruta` | TIMESTAMP | No |  |  | Fecha de llegada estimada |
| `fecha_llegada_real_ruta` | TIMESTAMP | Sí |  |  | Fecha de llegada real |
| `peso_ocupado_kg_ruta` | DECIMAL(10,2) | No | 0 |  | Suma del peso de sus pedidos, en kg; nunca supera la capacidad del camión |
| `volumen_ocupado_m3_ruta` | DECIMAL(10,2) | No | 0 |  | Suma del volumen de sus pedidos, en m³; nunca supera la capacidad del camión |
| `tarifa_kg_ruta` | DECIMAL(10,2) | No |  |  | Tarifa por kg con la que se reparte el costo de la ruta |
| `tarifa_m3_ruta` | DECIMAL(10,2) | No |  |  | Tarifa por m³ con la que se reparte el costo de la ruta |
| `distancia_km_ruta` | DECIMAL(10,2) | Sí |  |  | Distancia total del recorrido, en km |
| `costo_total_ruta` | DECIMAL(12,2) | No | 0 |  | Distancia × costo por km del camión (RD$) |
| `estado_ruta` | VARCHAR(20) | No |  |  | ABIERTA (consolidando), PROGRAMADA, EN_CURSO, COMPLETADA o CANCELADA |
| `aviso_atraso_ruta` | TIMESTAMP | Sí |  |  | Cuándo se avisó que la ruta seguía sin salir 60 min después de su hora (RF-05.6); se avisa una sola vez |

### `posicion_ruta`

Última ubicación conocida del camión de una ruta en curso (RF-07.5). Una fila por ruta, sin historial: cada envío del
teléfono del conductor la reemplaza y se borra al completar o cancelar la ruta, o al pasarla a otro camión.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_ruta_posicion` | INTEGER | No |  | PK, FK → ruta | Ruta del camión; al borrar la ruta se borra la posición |
| `latitud_posicion` | DECIMAL(9,6) | No |  |  | Latitud (−90 a 90) |
| `longitud_posicion` | DECIMAL(9,6) | No |  |  | Longitud (−180 a 180) |
| `fecha_posicion` | TIMESTAMP | No |  |  | Cuándo la recibió el servidor; el cliente ve «hace N s» |

### `solicitud`

Pedido de envío de una empresa: origen, destino, carga, fecha de recogida y precio. Se asigna a una ruta al consolidar.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_solicitud` | INTEGER | No | autoincremental | PK | Identificador |
| `origen_provincia_solicitud` | VARCHAR(80) | No |  |  | Provincia de origen |
| `id_usuario_cliente_solicitud` | INTEGER | No |  | FK → usuario_cliente | Referencia a `usuario_cliente` |
| `origen_direccion_solicitud` | VARCHAR(200) | No |  |  | Dirección de origen |
| `id_ruta_solicitud` | INTEGER | Sí |  | FK → ruta | Ruta donde se consolidó; nula mientras está pendiente |
| `fecha_creacion_solicitud` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de creación |
| `origen_latitud_solicitud` | DECIMAL(9,6) | Sí |  |  | Latitud de origen |
| `origen_longitud_solicitud` | DECIMAL(9,6) | Sí |  |  | Longitud de origen |
| `destino_provincia_solicitud` | VARCHAR(80) | No |  |  | Provincia de destino |
| `destino_direccion_solicitud` | VARCHAR(200) | No |  |  | Dirección de destino |
| `destino_latitud_solicitud` | DECIMAL(9,6) | Sí |  |  | Latitud de destino |
| `destino_longitud_solicitud` | DECIMAL(9,6) | Sí |  |  | Longitud de destino |
| `fecha_recogida_solicitud` | DATE | No |  |  | Día de recogida elegido por la empresa |
| `fecha_entrega_requerida_solicitud` | DATE | No |  |  | Día límite de entrega |
| `descripcion_carga_solicitud` | VARCHAR(255) | Sí |  |  | Descripción de la carga |
| `tipo_mercancia_solicitud` | VARCHAR(50) | Sí |  |  | Tipo de mercancía |
| `peso_kg_solicitud` | DECIMAL(10,2) | No |  |  | Peso de la carga, en kg |
| `volumen_m3_solicitud` | DECIMAL(10,2) | No |  |  | Volumen de la carga, en m³ |
| `cantidad_bultos_solicitud` | INTEGER | No |  |  | Número de bultos; se imprime una etiqueta por bulto |
| `valor_declarado_solicitud` | DECIMAL(12,2) | Sí |  |  | Valor declarado de la mercancía (RD$) |
| `requiere_refrigeracion_solicitud` | BOOLEAN | No | false |  | Requiere refrigeración |
| `instrucciones_especiales_solicitud` | VARCHAR(255) | Sí |  |  | Instrucciones especiales |
| `distancia_compartida_km_solicitud` | DECIMAL(10,2) | Sí |  |  | Kilómetros de la ruta que le tocan a este pedido |
| `precio_cotizado_solicitud` | DECIMAL(12,2) | Sí |  |  | Precio consolidado; tope: el precio individual (RF-04.2) |
| `precio_individual_solicitud` | DECIMAL(12,2) | Sí |  |  | Lo que costaría enviarlo solo; base para mostrar el ahorro |
| `ventana_inicio_solicitud` | TIMESTAMP | Sí |  |  | Inicio de la ventana de recogida («recoger desde»; vacío = JORNADA_INICIO) (RF-03.7) |
| `ventana_fin_solicitud` | TIMESTAMP | Sí |  |  | Fin de la ventana de recogida («recoger hasta»; vacío = JORNADA_FIN) |
| `entrega_inicio_solicitud` | TIMESTAMP | Sí |  |  | Inicio de la ventana de entrega; NULL = sin ventana de entrega |
| `entrega_fin_solicitud` | TIMESTAMP | Sí |  |  | Fin de la ventana de entrega («entregar hasta»; vacío = HORA_FIN_RUTA) |
| `version_codigo_solicitud` | SMALLINT | No | 0 |  | Sube al cambiar quién recibe (RF-02.10); el código de entrega anterior deja de servir |
| `destinatario_nombre_solicitud` | VARCHAR(100) | Sí |  |  | Quién recibe (obligatorio desde RF-02.8; NULL en pedidos anteriores) |
| `destinatario_telefono_solicitud` | VARCHAR(20) | Sí |  |  | Teléfono de quien recibe |
| `destinatario_correo_solicitud` | VARCHAR(120) | Sí |  |  | Correo opcional de quien recibe: le llega el código y el enlace de seguimiento |
| `seguimiento_hash_solicitud` | CHAR(64) | Sí |  | UQ | sha256 del token del enlace público de seguimiento; vence 24 h después de la entrega |
| `estado_solicitud` | VARCHAR(20) | No |  |  | PENDIENTE, ASIGNADO, PROGRAMADO, EN_TRANSITO, ENTREGADO, EN_DEVOLUCION (no se pudo entregar y la carga vuelve al origen), DEVUELTO o CANCELADO |

### `parada`

Recogida o entrega de un pedido dentro de su ruta, con su orden y sus horas estimada y real.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_solicitud_parada` | INTEGER | No |  | FK → solicitud, PK | Pedido de la parada (parte de la clave primaria) |
| `tipo_parada` | VARCHAR(10) | No |  | PK | RECOGIDA, ENTREGA o DEVOLUCION (vuelta al origen tras una entrega fallida; parte de la clave primaria) |
| `orden_parada` | SMALLINT | No |  |  | Posición de la parada en el recorrido de la ruta |
| `hora_estimada_parada` | TIMESTAMP | Sí |  |  | Hora estimada; se calcula al cerrar la ruta |
| `hora_real_parada` | TIMESTAMP | Sí |  |  | Hora en que el conductor marcó la parada |

## Entrega, calificación y notificaciones

### `confirmacion_entrega`

Prueba de entrega de un pedido: quién recibió y si llegaron todos los bultos.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_confirmacion_entrega` | INTEGER | No | autoincremental | PK | Identificador |
| `id_solicitud_confirmacion` | INTEGER | No |  | FK → solicitud, UQ | Pedido entregado (relación 1 : 0..1) |
| `recibido_por_confirmacion` | VARCHAR(100) | No |  |  | Nombre de quien recibió |
| `bultos_completos_confirmacion` | BOOLEAN | No |  |  | Si llegaron todos los bultos |
| `nota_confirmacion` | VARCHAR(255) | Sí |  |  | Nota |
| `fecha_confirmacion` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha |

### `foto_entrega`

Foto tomada por el conductor como evidencia de la entrega.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_foto_entrega` | INTEGER | No | autoincremental | PK | Identificador |
| `id_confirmacion_foto` | INTEGER | No |  | FK → confirmacion_entrega | Referencia a `confirmacion_entrega` |
| `ruta_archivo_foto` | VARCHAR(255) | No |  |  | Nombre del archivo en el volumen de fotos del servidor |
| `tipo_foto` | VARCHAR(30) | Sí |  |  | Tipo MIME de la imagen |
| `tamano_bytes_foto` | INTEGER | Sí |  |  | Tamaño del archivo, en bytes |
| `fecha_subida_foto` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de subida |

### `indisponibilidad`

Días en que un camión o un conductor no está disponible (RF-05.7): en ese rango no recibe rutas. Exactamente uno de los dos (CHECK).

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_indisponibilidad` | INTEGER | No | autoincremental | PK | Identificador |
| `placa_indisponibilidad` | VARCHAR(10) | Sí |  | FK → vehiculo | Camión fuera de servicio |
| `id_conductor_indisponibilidad` | INTEGER | Sí |  | FK → conductor | Conductor no disponible |
| `desde_indisponibilidad` | DATE | No |  |  | Primer día |
| `hasta_indisponibilidad` | DATE | Sí |  |  | Último día; NULL = hasta nuevo aviso (CHECK: ≥ desde) |
| `motivo_indisponibilidad` | VARCHAR(100) | Sí |  |  | Taller, vacaciones, etc. |

### `confirmacion_recogida`

Evidencia que deja el conductor al recoger (RF-07.7). Solicitud 1 : 0..1: las recogidas confirmadas antes de esta versión no la tienen.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_solicitud_recogida` | INTEGER | No |  | PK, FK → solicitud | Pedido recogido |
| `bultos_recogida` | INTEGER | No |  |  | Bultos que contó el conductor |
| `nota_recogida` | VARCHAR(255) | Sí |  |  | Obligatoria si los bultos no coinciden con los del pedido |
| `foto_recogida` | VARCHAR(255) | Sí |  |  | Nombre del archivo de la foto en el volumen de fotos |
| `fecha_recogida_confirmada` | TIMESTAMP | No |  |  | Hora de la recogida (la del teléfono si se confirmó sin señal) |

### `intento_entrega`

Entrega fallida (RF-07.6): por qué no se pudo entregar y la devolución de la carga al punto de recogida.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_solicitud_intento` | INTEGER | No |  | PK, FK → solicitud | Pedido (relación 1 : 0..1) |
| `motivo_intento` | VARCHAR(20) | No |  |  | AUSENTE, RECHAZADO, DIRECCION u OTRO |
| `nota_intento` | VARCHAR(255) | Sí |  |  | Nota del conductor (obligatoria con OTRO) |
| `foto_intento` | VARCHAR(255) | Sí |  |  | Nombre del archivo de la foto en el volumen de fotos |
| `fecha_intento` | TIMESTAMP | No |  |  | Cuándo se intentó entregar |
| `recibido_devolucion_intento` | VARCHAR(100) | Sí |  |  | Quién recibió la carga de vuelta en el origen |
| `fecha_devolucion_intento` | TIMESTAMP | Sí |  |  | Cuándo se devolvió |

### `calificacion`

Evaluación del cliente a un pedido entregado (conductor y servicio, de 1 a 5). Una por pedido, no editable.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_calificacion` | INTEGER | No | autoincremental | PK | Identificador |
| `id_solicitud_calificacion` | INTEGER | No |  | FK → solicitud, UQ | Pedido calificado (relación 1 : 0..1) |
| `id_conductor_calificacion` | INTEGER | No |  | FK → conductor | Conductor que lo entregó; se guarda porque el de la ruta puede cambiar |
| `nota_conductor_calificacion` | SMALLINT | No |  |  | Nota al conductor, de 1 a 5 |
| `nota_servicio_calificacion` | SMALLINT | No |  |  | Nota al servicio, de 1 a 5 |
| `comentario_calificacion` | VARCHAR(500) | Sí |  |  | Comentario |
| `fecha_calificacion` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha |

### `aviso_transportista`

Campana del transportista y del conductor (RF-06.7): un aviso por usuario. Va aparte de `notificacion`, que exige un pedido
y se filtra por empresa cliente; así quien pierde una ruta conserva el aviso.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_aviso` | INTEGER | No | autoincremental | PK | Identificador |
| `id_usuario_transportista_aviso` | INTEGER | No |  | FK → usuario_conductor | Usuario (admin del transportista o conductor) que lo recibe |
| `tipo_aviso` | VARCHAR(30) | No |  |  | RUTA_ASIGNADA, RUTA_QUITADA, RUTA_ATRASADA, PEDIDO_CANCELADO, INCIDENCIA, LIQUIDACION, RECHAZO o RECLAMO |
| `mensaje_aviso` | VARCHAR(255) | No |  |  | Texto que se muestra; al conductor nunca lleva montos |
| `id_ruta_aviso` | INTEGER | Sí |  | FK → ruta | Ruta a la que se refiere |
| `fecha_aviso` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha; índice con el usuario |

### `notificacion`

Avisos enviados a la empresa sobre su pedido (recordatorio, recogida, entrega, devolución, retraso, incidencia, cambio de camión, cancelación, cobro rechazado, reclamo resuelto).

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_notificacion` | INTEGER | No | autoincremental | PK | Identificador |
| `id_solicitud_notificacion` | INTEGER | No |  | FK → solicitud | Referencia a `solicitud` |
| `tipo_notificacion` | VARCHAR(30) | No |  |  | RECORDATORIO_RECOGIDA, RECOGIDA, ENTREGA, NO_ENTREGADO, DEVUELTO, RETRASO, INCIDENCIA o CAMBIO_CAMION (también por correo); CANCELACION, COBRO_RECHAZADO o RECLAMO_RESUELTO (solo en la campana) |
| `mensaje_notificacion` | VARCHAR(255) | No |  |  | Mensaje |
| `fecha_envio_notificacion` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de envío |
| `leida_notificacion` | BOOLEAN | No | false |  | Leída |

## Facturación, pagos y liquidaciones

### `tarjeta`

Tarjetas guardadas de una empresa. Solo marca, últimos 4 dígitos y el token de la pasarela; nunca el número completo ni el CVV.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_tarjeta` | INTEGER | No | autoincremental | PK | Identificador |
| `id_cliente_tarjeta` | INTEGER | No |  | FK → cliente | Referencia a `cliente` |
| `marca_tarjeta` | VARCHAR(20) | No |  |  | Marca |
| `ultimos4_tarjeta` | CHAR(4) | No |  |  | Últimos 4 dígitos, para mostrarla |
| `mes_vencimiento_tarjeta` | SMALLINT | No |  |  | Mes de vencimiento |
| `anio_vencimiento_tarjeta` | SMALLINT | No |  |  | Año de vencimiento |
| `titular_tarjeta` | VARCHAR(100) | No |  |  | Titular |
| `token_pasarela_tarjeta` | VARCHAR(64) | No |  |  | Token que entrega la pasarela; con él se cobra sin guardar el número |
| `es_predeterminada_tarjeta` | BOOLEAN | No | false |  | A lo sumo una predeterminada por empresa (índice único parcial) |
| `fecha_registro_tarjeta` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de registro |

### `factura`

Factura de un pedido, con subtotal, ITBIS (18 %) y total.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `num_factura` | INTEGER | No | autoincremental | PK | Número de la factura (clave primaria) |
| `fecha_emision_factura` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de emisión |
| `subtotal_factura` | DECIMAL(12,2) | No |  |  | Subtotal |
| `itbis_factura` | DECIMAL(12,2) | No |  |  | ITBIS (18 % del subtotal) |
| `total_factura` | DECIMAL(12,2) | No |  |  | Total |
| `estado_factura` | VARCHAR(20) | No |  |  | EMITIDA, PENDIENTE_PAGO, PAGADA o ANULADA |
| `ncf_factura` | VARCHAR(13) | Sí |  | UQ | Comprobante fiscal B01 + 8 dígitos (secuencia simulada); NULL si se emitió con la secuencia agotada o vencida |
| `id_solicitud_factura` | INTEGER | No |  | FK → solicitud, UQ | Pedido facturado (relación 1 : 0..1) |

### `secuencia_ncf`

Secuencia autorizada de comprobantes fiscales (NCF) por tipo. Es simulada: el comprobante electrónico real de la DGII queda fuera de alcance.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `tipo` | VARCHAR(3) | No |  | PK | Tipo de comprobante; hoy solo B01 (crédito fiscal) |
| `siguiente` | INTEGER | No |  |  | Próximo número; se toma y se incrementa en la misma transacción que emite la factura |
| `hasta` | INTEGER | No |  |  | Último número autorizado; pasado este, la factura sale sin NCF |
| `vence` | DATE | No |  |  | Último día en que vale la secuencia; vencida, la factura sale sin NCF |

### `pago`

Cobro de una factura con tarjeta (pasarela simulada).

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_pago` | INTEGER | No | autoincremental | PK | Identificador |
| `num_factura_pago` | INTEGER | No |  | FK → factura, UQ | Factura pagada (relación 1 : 0..1) |
| `fecha_pago` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha |
| `monto_pago` | DECIMAL(12,2) | No |  |  | Monto |
| `metodo_pago` | VARCHAR(30) | No |  |  | Marca y últimos 4 dígitos de la tarjeta usada |
| `referencia_pago` | VARCHAR(50) | Sí |  |  | Referencia que devuelve la pasarela |
| `estado_pago` | VARCHAR(20) | No |  |  | APROBADO o RECHAZADO |

### `liquidacion`

Pago al transportista por una ruta completada: monto bruto, comisión de la plataforma (10 %) y neto.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_liquidacion` | INTEGER | No | autoincremental | PK | Identificador |
| `id_ruta_liquidacion` | INTEGER | No |  | FK → ruta, UQ | Ruta liquidada (relación 1 : 0..1) |
| `monto_bruto_liquidacion` | DECIMAL(12,2) | No |  |  | Monto bruto |
| `comision_liquidacion` | DECIMAL(12,2) | No |  |  | Comisión de la plataforma (10 % del bruto) |
| `monto_neto_liquidacion` | DECIMAL(12,2) | No |  |  | Bruto menos la comisión: lo que recibe el transportista |
| `fecha_liquidacion` | TIMESTAMP | Sí |  |  | Fecha de la transferencia; nula mientras está pendiente |
| `referencia_liquidacion` | VARCHAR(50) | Sí |  |  | Referencia de la transferencia; varias liquidaciones pueden compartirla |
| `estado_liquidacion` | VARCHAR(20) | No |  |  | PENDIENTE o PAGADA |
| `id_transportista_liquidacion` | INTEGER | No |  | FK → transportista | Referencia a `transportista` |
| `fecha_fallo_liquidacion` | TIMESTAMP | Sí |  |  | Último intento de transferencia que falló; nula si no ha fallado o ya se pagó |
| `motivo_fallo_liquidacion` | VARCHAR(120) | Sí |  |  | Por qué falló ese intento (rechazo o error de la pasarela) |

## Incidencias

### `incidencia`

Problema reportado durante una ruta. Puede requerir reasignar el pedido a otro camión.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_incidencia` | INTEGER | No | autoincremental | PK | Identificador |
| `id_tipo_incidencia` | INTEGER | No |  | FK → tipo_incidencia | Referencia a `tipo_incidencia` |
| `id_solicitud_incidencia` | INTEGER | Sí |  | FK → solicitud | Pedido afectado, si aplica |
| `id_admin_incidencia` | INTEGER | Sí |  | FK → usuario_admin | Administrador de la plataforma que la atiende |
| `detalle_incidencia` | VARCHAR(500) | No |  |  | Detalle |
| `requiere_reasignacion_incidencia` | BOOLEAN | No | false |  | Si el pedido debe pasar a otro camión |
| `latitud_incidencia` | DECIMAL(9,6) | Sí |  |  | Latitud donde se reportó |
| `longitud_incidencia` | DECIMAL(9,6) | Sí |  |  | Longitud donde se reportó |
| `fecha_reporte_incidencia` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha del reporte |
| `estado_incidencia` | VARCHAR(20) | No |  |  | ABIERTA, EN_PROCESO o RESUELTA |
| `fecha_resolucion_incidencia` | TIMESTAMP | Sí |  |  | Fecha de resolución |
| `nota_resolucion_incidencia` | VARCHAR(255) | Sí |  |  | Nota de resolución |

### `reclamo`

Reclamo de la empresa por faltante o daño, hasta 72 h después de la entrega (RF-02.9). Uno por pedido y sin reembolso: la pasarela es simulada.

| Columna | Tipo | Nulo | Por defecto | Llave | Descripción |
|---|---|---|---|---|---|
| `id_reclamo` | INTEGER | No | autoincremental | PK | Identificador |
| `id_solicitud_reclamo` | INTEGER | No |  | FK → solicitud, UQ | Pedido reclamado (relación 1 : 0..1) |
| `id_admin_reclamo` | INTEGER | Sí |  | FK → usuario_admin | Administrador de la plataforma que lo resolvió |
| `tipo_reclamo` | VARCHAR(10) | No |  |  | FALTANTE, DANO u OTRO |
| `detalle_reclamo` | VARCHAR(500) | No |  |  | Lo que explica la empresa |
| `estado_reclamo` | VARCHAR(10) | No |  |  | ABIERTO o RESUELTO |
| `fecha_creacion_reclamo` | TIMESTAMP | No | CURRENT_TIMESTAMP |  | Fecha de creación |
| `fecha_resolucion_reclamo` | TIMESTAMP | Sí |  |  | Fecha de resolución; nula mientras está abierto |
| `nota_resolucion_reclamo` | VARCHAR(255) | Sí |  |  | Nota de resolución |
| `respuesta_transportista_reclamo` | VARCHAR(500) | Sí |  |  | Lo que explica el transportista (RF-02.11); se responde una sola vez y la ve la plataforma, no la empresa |
| `fecha_respuesta_reclamo` | TIMESTAMP | Sí |  |  | Cuándo respondió el transportista |
