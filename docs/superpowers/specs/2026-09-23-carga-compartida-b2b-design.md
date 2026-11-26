# Diseño: Plataforma de Carga Compartida B2B (Prototipo de Grado)

## 1. Contexto y objetivo

Proyecto de grado desarrollado por un equipo de 4 personas en un plazo aproximado
de 3 meses, con apoyo intensivo de IA para acelerar el desarrollo. Ninguno de los
miembros tiene experiencia previa significativa en backend.

El objetivo del prototipo es demostrar, con una aplicación funcional (datos de
prueba/inventados donde sea necesario), el punto central de la tesis: **consolidar
pedidos de distintas empresas en un mismo camión reduce el costo del transporte, y
ese ahorro puede trasladarse de forma justa a los clientes.**

La plataforma es un **marketplace de carga compartida orientado a B2B**: conecta
empresas que necesitan enviar carga (demanda) con transportistas dueños de camiones
que ofrecen su capacidad (oferta). La plataforma no es dueña de los camiones ni
depende de rutas fijas preexistentes de los transportistas: es el propio sistema
quien arma y optimiza las rutas a partir de los pedidos que van llegando.

## 2. Alcance del prototipo

**Incluido:**
- Registro/gestión de Empresas (clientes B2B), Transportistas y Camiones
- Creación de pedidos con origen, destino, volumen, peso y fecha deseada de recogida
- Motor de consolidación de pedidos en rutas (algoritmo de inserción más barata)
- Cálculo de precio por pedido basado en costo compartido real de la ruta
- Cotización de precio fija al momento de crear el pedido
- Cálculo de hora estimada por parada al cerrar una ruta, con notificación por correo un día antes
- Vista de mapa estático del plan de ruta para el cliente
- Vista de factura/recibo simple por pedido
- Arquitectura de referencia (documentada, no implementada) de microservicios y despliegue en AWS

**Explícitamente fuera de alcance:**
- Pagos reales / pasarela de pago
- Diseño responsive / versión móvil (solo web de escritorio)
- Transportistas con rutas propias preexistentes
- Bin-packing 3D real (acomodo físico exacto de paquetes)
- Despliegue real en AWS (solo diagrama de arquitectura)
- Re-cotización de precio después de que un pedido ya fue cotizado
- Optimización por lotes (batch); el sistema opera en tiempo real (greedy)
- Tracking en vivo de la posición del camión (GPS simulado en movimiento)
- Notificación telefónica (solo correo automático)
- Facturación con integración contable real

## 3. Modelo de negocio y flujo principal

1. Una Empresa crea un **Pedido**: especifica origen, destino, volumen, peso y
   **fecha deseada de recogida** (un día específico, no una hora).
2. El sistema evalúa el pedido contra las **rutas abiertas** que tengan una fecha
   de recogida compatible, usando el algoritmo de inserción más barata (sección 5).
3. Si el pedido cabe en una ruta existente (por capacidad y por costo-beneficio de
   la inserción), se asigna a esa ruta.
4. Si no cabe en ninguna ruta abierta, se crea una **ruta nueva** con ese pedido
   como único miembro (por ahora).
5. En cualquiera de los dos casos, se calcula y se **congela** el precio del
   pedido en ese momento (sección 6).
6. Las rutas permanecen abiertas hasta que se cierran (por capacidad llena o por
   corte de tiempo para esa fecha). Al cerrarse una ruta:
   - Se asigna un Camión/Transportista disponible.
   - Se calcula el orden de paradas y la hora estimada de cada una.
   - Se envía un correo automático a cada Empresa un día antes de su fecha de
     recogida, informando la hora estimada.
7. El cliente puede consultar en todo momento: el mapa estático del plan de su
   ruta y la factura/recibo de su pedido.

## 4. Modelo de capacidad y carga

Cada Camión tiene una **capacidad agregada** de volumen (m³) y peso (kg). Un
pedido solo puede asignarse a una ruta si la suma de volumen y de peso de todos
los pedidos ya asignados, más el nuevo, no excede la capacidad del camión.

No se modela la geometría real de los paquetes ni su acomodo físico exacto
(eso sería un problema de bin-packing 3D, fuera de alcance). En su lugar, se
aplica una regla simple para el orden de acceso durante las entregas: **los
paquetes se cargan en orden inverso al de entrega** (lo último que se entrega
se carga primero), lo cual es una práctica real y estándar en logística de
última milla y resuelve el problema de acceso sin necesidad de simular la
geometría del camión.

## 5. Algoritmo de consolidación: inserción más barata

Dado que los pedidos tienen **orígenes y destinos arbitrarios** (no parten de un
almacén único), el problema de consolidación es una variante simplificada de un
problema de ruteo con recogidas y entregas (Pickup & Delivery Problem). Resolverlo
de forma óptima es NP-difícil; el prototipo usa una heurística de inserción,
que es el enfoque estándar para este tipo de problema en sistemas de ruteo
dinámico en tiempo real:

Cuando llega un pedido nuevo:
1. Para cada ruta abierta con fecha de recogida compatible, se calcula cuánto
   aumentaría la distancia/costo total de la ruta al insertar el punto de
   recogida y el punto de entrega del nuevo pedido en la mejor posición posible
   dentro de la secuencia de paradas ya existente.
2. Se descartan las rutas donde el pedido no quepa por capacidad (sección 4).
3. Se descartan las rutas donde el aumento de costo supere un umbral máximo
   configurable (para evitar desvíos excesivos).
4. Se elige la ruta con el menor aumento de costo entre las candidatas válidas.
5. Si ninguna ruta califica, se crea una ruta nueva con el pedido como único
   miembro.

Las distancias y tiempos de viaje se calculan usando la **API de Google Maps**
(Distance Matrix / Directions), tanto para evaluar el costo de inserción como
para estimar tiempos de llegada a cada parada.

## 6. Modelo de pricing

El costo total de una ruta (combustible, tiempo, uso del camión) se **prorratea
entre los pedidos que efectivamente comparten esa ruta**, ponderado por
**ton-km** (volumen/peso ocupado × distancia recorrida dentro de la ruta por
ese pedido específico).

Punto de diseño clave: el prorrateo se calcula sobre la carga real asignada a
la ruta, **no contra la capacidad total del camión**. Esto garantiza que:
- Un pedido que termina viajando solo en una ruta absorbe el 100% del costo de
  esa ruta (evitando que la empresa pierda dinero en viajes sin consolidar).
- Pedidos que sí logran consolidarse pagan una porción proporcional a cuánto
  espacio y distancia realmente consumen, resultando en un precio menor.

**Momento de cotización:** el precio se calcula y se **congela** en el momento
en que el pedido se asigna a una ruta (nueva o existente), usando la composición
de esa ruta en ese instante. Si más adelante se suman más pedidos a la misma
ruta (reduciendo el costo por ton-km), el precio ya cotizado a los pedidos
anteriores no se recalcula. Esta decisión prioriza la simplicidad de
implementación y la certeza para el cliente sobre la precisión financiera
perfecta, lo cual es aceptable para un prototipo.

## 7. Modelo de datos

Entidades principales:

- **Empresa**: cliente B2B que crea pedidos (nombre, datos de contacto)
- **Usuario**: pertenece a una Empresa, usado para autenticación básica
- **Transportista**: empresa o persona dueña de camiones, se registra en la
  plataforma para ofrecer capacidad
- **Camion**: pertenece a un Transportista; capacidad de volumen, capacidad de
  peso, costo estimado por km
- **Pedido**: pertenece a una Empresa; origen (dirección + lat/lng), destino
  (dirección + lat/lng), volumen, peso, fecha deseada de recogida, estado,
  precio cotizado, ruta asignada
- **Ruta**: camión asignado, estado (abierta/cerrada), fecha de recogida,
  costo total estimado, distancia total
- **ParadaRuta**: secuencia ordenada de paradas de una ruta; cada Pedido genera
  dos paradas (recogida y entrega); incluye orden de secuencia y hora estimada
- **Factura**: generada a partir de un Pedido cerrado; contiene el desglose de
  precio y los datos de la ruta asociada

## 8. Arquitectura técnica (implementación real)

**Monolito modular**, organizado internamente en dos módulos con fronteras
claras, comunicados entre sí únicamente a través de una capa de servicio
(nunca acceso directo a las tablas del otro módulo). Esta disciplina es
intencional: permite que, si en el futuro se decide separar en microservicios
reales, el esfuerzo sea de días/semanas (mover código, reemplazar llamadas de
función por HTTP) en vez de una reescritura.

- **Módulo Core/Negocio**: Empresas, Usuarios, Transportistas, Pedidos, Camiones
- **Módulo Ruteo y Pricing**: motor de consolidación (inserción más barata),
  integración con Google Maps, cálculo de precios, generación de facturas

**Stack:**
- Frontend: React (aplicación web de escritorio, sin diseño responsive)
- Backend: Node.js + TypeScript + Express
- ORM / Base de datos: Prisma + **una única base de datos PostgreSQL
  normalizada**, compartida por ambos módulos internos. No se usa el patrón
  "database per service": en un monolito no aporta aislamiento real (no hay
  despliegue independiente que proteger) y sí añade complejidad innecesaria
  —por ejemplo, el algoritmo de consolidación necesita consultar rutas
  abiertas junto con sus pedidos y paradas en una sola operación, lo cual es
  trivial con una BD única y forzaría joins a nivel de aplicación si la data
  estuviera repartida en bases separadas. La disciplina de no cruzar tablas
  entre módulos se mantiene a nivel de código (capa de servicio), no de base
  de datos.
- Envío de correos: proveedor SMTP simple (ej. Nodemailer con un servicio como
  SendGrid o Mailtrap para pruebas)
- Control de versiones: Git + GitHub
- Contenedores: Docker + Docker Compose (aplicación + PostgreSQL) para
  desarrollo y demo local

## 9. Arquitectura de referencia (solo documentación, no implementada)

Para efectos de la tesis, se documenta una arquitectura de destino en
microservicios, presentada explícitamente como la evolución natural del
monolito si el proyecto continuara más allá del prototipo, justificada por
las limitaciones de tiempo del desarrollo actual:

- Servicio de Autenticación
- Servicio de Pedidos
- Servicio de Transportistas y Camiones
- Servicio de Ruteo y Consolidación
- Servicio de Pricing y Facturación
- API Gateway como punto de entrada único

Siguiendo el patrón estándar de microservicios, cada servicio tendría su
**propia base de datos** ("database per service"), a diferencia de la base
de datos única y normalizada usada en la implementación real del prototipo
(sección 7.1). Esta separación de datos es lo que en la práctica justificaría
el aislamiento de despliegue y escalado independiente de cada servicio.

**Despliegue de referencia en AWS** (diagrama únicamente, sin implementación):
- Cada servicio corriendo en ECS/Fargate
- Base de datos PostgreSQL en RDS
- Application Load Balancer al frente de los servicios
- (Opcional) Amazon SES para el envío de correos de notificación

## 10. Notificaciones

Al cerrarse una ruta, el sistema calcula el orden de paradas y la hora
estimada de cada una (usando Google Maps para tiempos de viaje entre paradas).
Un día antes de la fecha de recogida de cada pedido, se envía un **correo
automático** a la Empresa correspondiente con la hora estimada de recogida.
No se simula ni implementa notificación telefónica.

## 11. Riesgos y decisiones de simplificación

Estas simplificaciones son deliberadas para mantener el prototipo viable en 3
meses, y deben mencionarse explícitamente en la tesis como decisiones de
alcance, no como limitaciones no consideradas:

- El modelo de capacidad agregado (sin geometría 3D) es una aproximación
  razonable, no una solución de bin-packing real.
- El precio congelado al momento de cotización puede no reflejar el costo
  real final de la ruta si se consolidan más pedidos después — se acepta este
  margen de error a cambio de simplicidad y certeza para el cliente.
- La heurística de inserción más barata no garantiza una solución óptima
  global (como lo haría un solver de VRP), pero es representativa de cómo
  funcionan sistemas reales de consolidación dinámica.
- El monolito reemplaza a los microservicios en la implementación real; la
  arquitectura de microservicios y AWS es un ejercicio de diseño documentado,
  no construido.
