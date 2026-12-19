# Arquitectura y diseño

Diagramas del cronograma que faltaban: arquitectura del sistema (actividad 42), arquitectura en la nube (43) y UML de clases y
de secuencia (35), más el modelo de seguridad y el módulo de seguimiento que el alcance (4.5.1) pone en el nivel de diseño.
Están en Mermaid: GitHub los dibuja, y para el Word se exportan como imagen en <https://mermaid.live>.

El proyecto tiene dos niveles (4.5.1):

- **Prototipo (construido):** monolito modular en Docker. Secciones 1, 3 y 4, sacadas del código de `main`.
- **Trabajo futuro:** la arquitectura de microservicios y su despliegue en AWS (secciones 2 y 5). Se decidió no construirla
  en este proyecto: serían siete servicios separados, y mantener cada parte funcionando aunque otra se caiga (colas,
  reintentos, datos repartidos) es un proyecto en sí mismo. Queda como hoja de ruta para cuando la plataforma crezca; el
  monolito modular ya tiene las fronteras para separarla sin reescribirla.
- **Solo diseño:** el módulo de seguimiento (sección 6), fuera del alcance del prototipo (4.5.1).

El modelo de datos está en el [diccionario de datos](diccionario-de-datos.md).

## 1. Arquitectura del prototipo

Monolito modular: un solo backend con dos módulos que no se tocan por dentro. **Core** (empresas, usuarios, pedidos,
transportistas, pagos) y **Ruteo** (consolidación, distancias, precios). Ruteo no lee tablas de Core: le pide los datos por
funciones, y `verificar.sh` lo comprueba en cada PR (RNF-05). Así cada módulo puede pasar a su propio servicio sin reescribirlo.

```mermaid
flowchart LR
  subgraph Usuarios
    E[Empresa<br/>navegador]
    T[Transportista<br/>navegador]
    C[Conductor<br/>teléfono, PWA]
    P[Plataforma<br/>navegador]
  end
  subgraph Servidor["Servidor (Docker Compose, docker-compose.prod.yml)"]
    CA["Caddy<br/>HTTPS y certificado<br/>(perfil https)"]
    N["frontend: nginx<br/>React compilado + proxy /api<br/>CSP con nonce, cabeceras"]
    subgraph B["backend: Node 22 + Express 5"]
      HTTP["http/<br/>cookies, límites, validación, errores"]
      CORE["Core<br/>auth · pedidos · camiones · pagos<br/>calificaciones · panel"]
      RUT["Ruteo<br/>consolidación · inserción · precios<br/>cierre · incidencias"]
      JOBS["jobs.ts<br/>cierre de rutas, recordatorios,<br/>cobros y liquidaciones"]
    end
    DB[("PostgreSQL 16<br/>24 tablas en 3FN")]
    UP[("volumen uploads<br/>fotos de entrega")]
  end
  G["Google Routes API<br/>matriz de distancias"]
  GM["Google Maps JS<br/>mapa en el navegador"]
  SMTP["Servidor SMTP<br/>correos"]

  E & T & C & P -->|HTTPS| CA --> N
  N -->|/api| HTTP --> CORE & RUT
  CORE <--> RUT
  JOBS --> CORE & RUT
  CORE & RUT --> DB
  CORE --> UP
  RUT -->|sin clave: línea recta| G
  CORE --> SMTP
  E & T & C & P -.-> GM
```

- Sin clave de Google, las distancias se calculan en línea recta con un factor vial (`ruteo/distancias.ts`). Es el plan de
  respaldo de la demostración.
- El backend y la base de datos no publican puertos: solo se llega a ellos por nginx.
- `levantar.sh` arranca también un panel de logs (Grafana, Loki y Alloy). En desarrollo se puede sumar Mailpit para ver los correos.

## 2. Arquitectura de referencia en microservicios (trabajo futuro)

No se construye en este proyecto (ver la introducción). La plataforma completa separaría los módulos del prototipo en servicios con su propia base de datos. Un API Gateway sería la única
entrada, y los servicios se hablarían por REST cuando necesitan respuesta y por eventos cuando no.

```mermaid
flowchart TB
  CLI["Clientes web y PWA del conductor"] --> GW["API Gateway<br/>TLS · autenticación del token · límites · rutas"]
  GW --> AUTH["Autenticación<br/>usuarios, roles, 2 pasos"]
  GW --> PED["Pedidos<br/>pedidos, sucursales, entregas"]
  GW --> TRA["Transportistas y camiones<br/>flota, conductores, aprobación"]
  GW --> RUT["Ruteo y consolidación<br/>inserción, horarios, cierre"]
  GW --> TAR["Tarificación y facturación<br/>precios, facturas, cobros, liquidaciones"]
  GW --> SEG["Seguimiento<br/>posiciones y hora estimada"]

  PED -->|REST: planificar pedido| RUT
  RUT -->|REST: camiones libres| TRA
  RUT -->|REST: precio| TAR

  BUS{{"Bus de eventos"}}
  PED -- PedidoEntregado --> BUS
  RUT -- RutaCerrada / RutaCompletada --> BUS
  SEG -- PosicionRecibida --> BUS
  BUS --> TAR
  BUS --> NOT["Notificaciones<br/>correo"]
  BUS --> SEG

  AUTH --- DBA[("usuarios")]
  PED --- DBP[("pedidos")]
  TRA --- DBT[("flota")]
  RUT --- DBR[("rutas")]
  TAR --- DBF[("facturación")]
  SEG --- DBS[("posiciones")]
```

| Servicio | Sale del módulo del prototipo | Datos propios |
|---|---|---|
| Autenticación | `core/auth`, `core/usuarios` | Usuarios, roles, códigos |
| Pedidos | `core/pedidos`, `core/sucursales`, `core/calificaciones` | Pedidos, entregas, fotos, calificaciones |
| Transportistas y camiones | `core/camiones`, `core/transportistas` | Transportistas, conductores, camiones |
| Ruteo y consolidación | `ruteo/` | Rutas, paradas, incidencias |
| Tarificación y facturación | `ruteo/pricing.ts`, `pagos/` | Facturas, pagos, tarjetas, liquidaciones |
| Seguimiento | (nuevo, sección 6) | Posiciones |
| Notificaciones | `notificaciones/`, `lib/correo.ts` | Historial de avisos |

## 3. Diagrama de clases (modelo de dominio)

Las entidades del prototipo como las usa el código (nombres de `backend/prisma/schema.prisma`). Los atributos se resumen; el
detalle de cada columna está en el diccionario de datos.

```mermaid
classDiagram
  direction LR
  class Empresa {
    +rnc
    +razonSocial
    +estado
  }
  class Sucursal {
    +nombre
    +direccion
    +lat
    +lng
    +esPrincipal
  }
  class UsuarioCliente {
    +correo
    +usuario
    +rol
    +dosPasos
    +versionSesion
  }
  class Transportista {
    +rnc
    +razonSocial
    +estado
    +cuentaBancaria
    +calificacion
  }
  class Conductor {
    +nombre
    +cedula
    +licencia
  }
  class UsuarioTransportista {
    +correo
    +usuario
    +rol
  }
  class Camion {
    +placa
    +capacidadPesoKg
    +capacidadVolumenM3
    +costoPorKm
  }
  class Ruta {
    +fechaSalida
    +pesoOcupadoKg
    +volumenOcupadoM3
    +distanciaKm
    +costoTotal
    +estado
    +cerrar()
  }
  class Pedido {
    +origen
    +destino
    +pesoKg
    +volumenM3
    +bultos
    +fechaRecogida
    +precioCotizado
    +precioIndividual
    +estado
    +cancelar()
  }
  class ParadaRuta {
    +tipo
    +orden
    +horaEstimada
    +horaReal
  }
  class Entrega {
    +recibidoPor
    +bultosCompletos
    +nota
  }
  class FotoEntrega {
    +archivo
    +tipo
    +tamano
  }
  class Calificacion {
    +notaConductor
    +notaServicio
    +comentario
  }
  class Factura {
    +subtotal
    +itbis
    +total
    +estado
  }
  class Pago {
    +monto
    +metodo
    +referencia
    +estado
  }
  class Tarjeta {
    +marca
    +ultimos4
    +token
    +predeterminada
  }
  class Liquidacion {
    +bruto
    +comision
    +neto
    +estado
  }
  class Incidencia {
    +tipo
    +detalle
    +requiereReasignacion
    +estado
  }
  class Notificacion {
    +tipo
    +mensaje
    +leida
  }

  Empresa "1" --> "1..*" Sucursal
  Empresa "1" --> "1..*" UsuarioCliente
  Empresa "1" --> "0..*" Tarjeta
  Sucursal "0..1" <-- "0..*" UsuarioCliente : opera
  UsuarioCliente "1" --> "0..*" Pedido : crea
  Transportista "1" --> "0..*" Camion
  Transportista "1" --> "0..*" Conductor
  Transportista "1" --> "1..*" UsuarioTransportista
  Conductor "1" <-- "0..1" UsuarioTransportista : cuenta
  Ruta "0..*" --> "1" Camion
  Ruta "0..*" --> "1" Conductor
  Ruta "0..1" <-- "0..*" Pedido : consolida
  Pedido "1" --> "0..2" ParadaRuta : recogida y entrega
  Pedido "1" --> "0..1" Entrega
  Entrega "1" --> "0..*" FotoEntrega
  Pedido "1" --> "0..1" Calificacion
  Calificacion "0..*" --> "1" Conductor
  Pedido "1" --> "0..1" Factura
  Factura "1" --> "0..1" Pago
  Ruta "1" --> "0..1" Liquidacion
  Liquidacion "0..*" --> "1" Transportista
  Pedido "1" --> "0..*" Incidencia
  Pedido "1" --> "0..*" Notificacion
```

## 4. Diagramas de secuencia

### 4.1 Crear un pedido (consolidación)

`POST /api/pedidos` en `core/pedidos/pedidos.service.ts` (`crearPedido`) y `ruteo/consolidacion.service.ts` (`planificar`).
Los pedidos se planifican de uno en uno (`serializar`) para que dos no ocupen el mismo espacio del camión.

```mermaid
sequenceDiagram
  autonumber
  actor E as Empresa
  participant F as Frontend (React)
  participant API as Backend: pedidos
  participant R as Backend: ruteo
  participant G as Google Routes
  participant DB as PostgreSQL

  E->>F: Llena origen, destino, peso, volumen y fecha
  F->>API: POST /api/pedidos (cookie de sesión)
  API->>API: Valida rol, datos, fecha y lugares
  API->>API: Entra a la cola (serializar)
  API->>R: planificar(pedido)
  R->>DB: Rutas ABIERTAS del día y camiones libres
  loop Cada ruta abierta
    R->>G: Matriz de distancias de sus paradas + el pedido
    G-->>R: km y minutos
    R->>R: Mejor posición de recogida y entrega<br/>(inserción más barata, capacidad y horarios)
  end
  alt Ninguna ruta admite el pedido
    R->>DB: Camión libre más grande
    R->>R: Arma una ruta nueva
  end
  R->>R: Reparte el costo: cada precio ≤ su envío individual
  R-->>API: Plan (ruta, paradas, precio, ventana de recogida)
  API->>DB: Transacción: crea el pedido, guarda la ruta y las paradas,<br/>recotiza los pedidos que ya estaban
  opt La ruta quedó llena
    API->>R: cerrarRuta: pasa al camión más barato donde cabe
  end
  API-->>F: 201 pedido + precio + ahorro
  F-->>E: Confirmación
```

### 4.2 Confirmar una entrega (conductor)

`POST /api/pedidos/:id/entrega` en `core/pedidos/operacion.service.ts` (`confirmarEntrega`). Sin señal, el teléfono guarda la
entrega y la envía al volver la conexión.

```mermaid
sequenceDiagram
  autonumber
  actor C as Conductor
  participant PWA as App del conductor (PWA)
  participant API as Backend: pedidos
  participant DB as PostgreSQL
  participant M as Correo (SMTP)
  participant P as Pagos

  C->>PWA: Foto, quién recibe y código del cliente
  alt Sin señal
    PWA->>PWA: Guarda la entrega en la cola local
    Note over PWA: Al volver la señal la envía sola
  end
  PWA->>API: POST /api/pedidos/:id/entrega (multipart)
  API->>DB: ¿El pedido está en una ruta de este conductor y EN_TRANSITO?
  API->>API: Valida el código de entrega (HMAC del pedido)
  API->>API: Guarda la foto en el volumen
  API->>DB: Transacción: entrega, foto, hora real,<br/>pedido ENTREGADO, ruta COMPLETADA si era el último
  alt Falló la transacción
    API->>API: Borra la foto guardada
    API-->>PWA: 409
  end
  API->>M: Aviso de entrega con la foto y la factura en PDF
  API->>P: cobrarYLiquidarRuta: cobra las facturas y liquida al transportista
  API-->>PWA: 204
```

## 5. Despliegue en Amazon Web Services (trabajo futuro)

No se construye en este proyecto: el prototipo se despliega en un solo servidor con Docker Compose (sección 1). Esta es la
hoja de ruta para cuando se separen los microservicios. Sigue la taxonomía del capítulo 5.2.6: cómputo para los
servicios (contenedores administrados) y una base de datos relacional administrada con soporte geoespacial.

```mermaid
flowchart TB
  U["Usuarios"] --> R53["Route 53<br/>DNS"]
  R53 --> CF["CloudFront + WAF<br/>CDN, TLS, reglas OWASP"]
  CF -->|archivos de la app| S3W[("S3<br/>frontend compilado")]
  CF -->|/api| APIGW["API Gateway<br/>autorización JWT, límites"]

  subgraph VPC["VPC en 2 zonas de disponibilidad"]
    subgraph Privada["Subredes privadas"]
      ALB["Balanceador interno (ALB)"]
      subgraph ECS["ECS Fargate: un servicio por microservicio, con autoescalado"]
        S1[Autenticación]
        S2[Pedidos]
        S3[Transportistas]
        S4[Ruteo]
        S5[Tarificación]
        S6[Seguimiento]
        S7[Notificaciones]
      end
      AUR[("Aurora PostgreSQL + PostGIS<br/>Multi-AZ, un esquema por servicio")]
      RED[("ElastiCache Redis<br/>caché de distancias y sesiones")]
    end
  end

  APIGW -->|VPC Link| ALB --> ECS
  ECS --> AUR & RED
  ECS <--> EB{{"EventBridge + SQS<br/>bus de eventos"}}
  S2 --> S3F[("S3<br/>fotos de entrega, cifradas")]
  S7 --> SES["SES<br/>correo"]
  S4 --> GOO["Google Routes API"]
  S6 <-->|WebSocket| APIGW
  ECS -.-> SM["Secrets Manager<br/>secretos y claves"]
  ECS -.-> CW["CloudWatch<br/>logs, métricas, alarmas"]
```

| Pieza | Por qué |
|---|---|
| ECS Fargate | Contenedores sin administrar servidores; el prototipo ya corre en Docker, así que el paso es directo |
| Aurora PostgreSQL + PostGIS | El mismo motor del prototipo, administrado y con réplicas; PostGIS para consultas geográficas |
| ElastiCache Redis | Caché de distancias de Google (6.13.4): menos costo y menos dependencia del proveedor |
| EventBridge + SQS | Los eventos (pedido entregado, ruta cerrada) no se pierden si un servicio está caído |
| S3 para fotos | Reemplaza el volumen local; cifrado y con ciclo de vida |
| SES | Reemplaza el SMTP del prototipo |
| Secrets Manager | Reemplaza `.env.production`; rota los secretos |
| WAF + CloudFront | Filtra ataques comunes antes de llegar a la API |

## 6. Diseño del módulo de seguimiento (diseño)

En el prototipo el seguimiento es por estados: cada parada guarda su hora estimada y su hora real, y el pedido pasa por
`ASIGNADO → PROGRAMADO → EN_TRANSITO → ENTREGADO`. El seguimiento en vivo de la posición queda fuera del alcance (4.5.1); este
es su diseño.

- **Captura:** la app del conductor envía su posición cada 30 s mientras la ruta está `EN_CURSO` (cada 2 min si el teléfono tiene
  poca batería). Sin señal, las guarda y las envía juntas al volver.
- **Proceso:** el servicio de Seguimiento guarda la última posición de cada ruta, recalcula la hora estimada de las paradas que
  faltan con Google Routes y publica `PosicionRecibida`.
- **Consulta:** la empresa ve el camión en el mapa y la hora estimada de su pedido, por WebSocket. Solo ve la ruta mientras
  lleva uno de sus pedidos, y no ve las otras empresas de la ruta.
- **Alertas:** si la hora estimada pasa la ventana de recogida o de entrega, se avisa a la empresa y a la
  plataforma.
- **Privacidad:** la posición se guarda 30 días y solo durante la ruta. Fuera de servicio no se rastrea al conductor (Ley 172-13).

```mermaid
sequenceDiagram
  participant PWA as App del conductor
  participant S as Seguimiento
  participant G as Google Routes
  participant B as Bus de eventos
  participant W as Empresa (WebSocket)
  loop Cada 30 s con la ruta EN_CURSO
    PWA->>S: Posición (lat, lng, hora)
    S->>G: Tiempo a las paradas que faltan
    S->>S: Nueva hora estimada
    S->>B: PosicionRecibida
    S-->>W: Camión en el mapa + hora estimada de su pedido
  end
  opt La hora estimada pasa la ventana
    B->>W: Aviso de retraso
  end
```

## 7. Modelo de seguridad

Qué está construido en el prototipo y qué agrega la plataforma completa. Los casos de prueba SEC-01 a SEC-12 están en el
[plan de pruebas](plan-de-pruebas.md) (sección 7.1).

| Control | Prototipo (construido) | Microservicios (trabajo futuro) |
|---|---|---|
| Autenticación | Contraseña con bcrypt; JWT HS256 en cookie `HttpOnly`, `SameSite=Strict` y `Secure` con HTTPS; dos pasos con código por correo; dispositivo recordado | Igual, emitido por el servicio de Autenticación y verificado en el API Gateway |
| Cierre de sesión | `versionSesion`: cambiar la clave o cerrar todas las sesiones invalida los tokens anteriores | Igual |
| Autorización | Cinco roles (`requireAuth`) y alcance por empresa, sucursal y transportista en cada consulta (`core/alcance.ts`) | Igual, en cada servicio |
| Contraseñas y códigos | Códigos de un solo uso guardados como hash, con vencimiento e intentos máximos; respuesta igual exista o no la cuenta | Igual |
| Abuso | Límites por IP, correo o empresa guardados en PostgreSQL: login 100 y cotizaciones 30 cada 15 min, registro 10 por hora, recuperar clave 5 cada 15 min | Límites en el API Gateway y WAF |
| Entradas | Validación con zod en cada ruta; textos con caracteres no válidos responden 400; fotos validadas por tipo y tamaño | Igual |
| Navegador | CSP con nonce por respuesta, HSTS en la API, `frame-ancestors 'none'`, `Permissions-Policy`, COOP y CORP (nginx y helmet) | Igual, más WAF |
| Secretos | Solo por variables de entorno; en producción exige secretos de 32 caracteres o más | Secrets Manager con rotación |
| Datos | Tarjetas: solo marca, últimos 4 y token; fotos en un volumen sin acceso directo | Cifrado en reposo (Aurora y S3) y en tránsito |
| Registro | Logs en JSON con identificador por petición, eventos de seguridad, eventos de valor (entradas, cambios de clave, cobros, cancelaciones, pagos), latido de los jobs, errores no capturados del backend y del navegador (con source maps fuera de lo publicado) y alertas por correo de errores graves | CloudWatch con alarmas |
| Dependencias | Dependabot, `npm audit` y SonarCloud en la CI; Actions fijadas por SHA | Igual, más escaneo de imágenes en ECR |
