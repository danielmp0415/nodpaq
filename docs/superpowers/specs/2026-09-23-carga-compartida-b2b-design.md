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
- Motor de consolidación de pedidos en rutas (inserción más barata y reoptimización de la ruta completa)
- Cálculo de precio por pedido basado en costo compartido real de la ruta, por peso cobrable
- Precio de referencia que se recalcula mientras la ruta está abierta, con tope en el envío individual
- Hora de recogida sugerida con ventana garantizada, hora estimada por parada y notificación por correo un día antes
- Cancelación de pedidos con cargo escalonado
- Cobro simulado al completar la ruta (sin pasarela real)
- Vista de mapa estático del plan de ruta para el cliente
- Vista de factura/recibo simple por pedido
- Arquitectura de referencia (documentada, no implementada) de microservicios y despliegue en AWS

**Explícitamente fuera de alcance:**
- Pagos reales / pasarela de pago real (se simula; ver sección 13)
- Diseño responsive / versión móvil (solo web de escritorio)
- Transportistas con rutas propias preexistentes
- Bin-packing 3D real (acomodo físico exacto de paquetes)
- Despliegue real en AWS (solo diagrama de arquitectura)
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
5. En cualquiera de los dos casos, se recalcula el precio de **todos** los
   pedidos de la ruta (sección 6). Es un precio de referencia hasta que la ruta
   cierra; nunca supera el envío individual.
6. Las rutas permanecen abiertas hasta que se cierran (por capacidad llena o por
   corte de tiempo para esa fecha). Al cerrarse una ruta:
   - Pasa al camión libre más barato donde cabe su carga real (sección 5).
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
(eso sería un problema de bin-packing 3D, fuera de alcance).

**Orden de paradas (cambio de alcance, 2026-11):** la versión inicial exigía
LIFO (los paquetes se cargan en orden inverso al de entrega) para descargar sin
mover otras cargas. Se eliminó: la única regla es **recoger antes de entregar**.
En esta etapa se prioriza la optimización de la ruta sobre la comodidad de carga;
a veces el conductor tendrá que mover cajas para sacar una del fondo.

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
4. Se descartan las rutas donde el pedido rompería la ventana garantizada de
   otro pedido o haría terminar la ruta después de la hora máxima (sección 12).
5. Tras insertar el pedido, se **reoptimiza la ruta completa** con una búsqueda
   local "sacar y volver a meter": cada pedido se saca y se reinserta en su mejor
   lugar mientras la ruta se acorte. El aumento de costo se mide contra la ruta
   tal como estaba.
6. Se elige la ruta con el menor aumento de costo entre las candidatas válidas.
7. Si ninguna ruta califica, se crea una ruta nueva con el pedido como único
   miembro.

**Qué camión usa la ruta (cambio de alcance, 2026-12):** la ruta nueva se abre con
el camión libre de **mayor capacidad**, para que quepan más pedidos. Al **cerrar**,
cuando ya se conoce la carga real, pasa al camión libre ese día con **menor costo
por km** donde cabe toda la carga, si cuesta menos que el actual:
- Solo camiones de transportistas aprobados. Si es de otro transportista hace falta
  un conductor libre; si es del mismo, sigue el conductor de la ruta.
- El orden, los km y las horas de las paradas no cambian. El costo de la ruta, el
  precio y el precio individual de cada pedido bajan en la misma proporción: el
  precio **nunca sube al cerrar** ni supera el envío individual.
- Las rutas que vencen juntas se cierran empezando por la del camión más barato,
  para que el camión que libera sirva a las que van en uno más caro.
- La reasignación por incidencias no usa esta regla: sigue ofreciendo primero los
  camiones de mayor capacidad.

Se eligió con una simulación de 10 semillas frente a otras cuatro opciones (ver
`docs/plan-de-pruebas.md`, sección 11.1). Abrir con un camión pequeño lo llena
antes: salen más rutas, se recorren más km y, con mucha demanda, se rechazan pedidos.

Las distancias y tiempos de viaje se calculan usando la **API de Google Maps**
(Distance Matrix / Directions), tanto para evaluar el costo de inserción como
para estimar tiempos de llegada a cada parada.

## 6. Modelo de pricing

El costo total de una ruta (combustible, tiempo, uso del camión) se **prorratea
entre los pedidos que efectivamente comparten esa ruta**, ponderado por
**ton-km cobrables**: peso cobrable × distancia recorrida dentro de la ruta por
ese pedido específico.

**Peso cobrable** (como los couriers): el mayor entre el peso real y el peso
volumétrico (m³ × 250 kg, factor estándar de carga por carretera, configurable).
Así una carga liviana pero voluminosa paga por el espacio que ocupa y una carga
densa paga por su peso, sin importar la densidad.

Punto de diseño clave: el prorrateo se calcula sobre la carga real asignada a
la ruta, **no contra la capacidad total del camión**. Esto garantiza que:
- Un pedido que termina viajando solo en una ruta absorbe el 100% del costo de
  esa ruta (evitando que la empresa pierda dinero en viajes sin consolidar).
- Pedidos que sí logran consolidarse pagan una porción proporcional a cuánto
  espacio y distancia realmente consumen, resultando en un precio menor.

**Precio variable con tope (cambio de alcance, 2026-11):** la versión inicial
congelaba el precio al cotizar. Ahora, cada vez que la ruta cambia (entra o se
cancela un pedido) se recalcula el precio de **todos** sus pedidos. El precio
puede bajar (se suman pedidos) o subir (se cancela uno), pero **nunca supera el
precio del envío individual** (el pedido viajando solo). El cliente lo ve como
**ESTIMADO** mientras la ruta está abierta y como **FINAL** cuando la ruta
cierra; con ese precio se emite la factura. Así el ahorro de la consolidación
llega a todos los pedidos de la ruta, no solo a los que entran después.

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
- El tope del envío individual hace que, cuando un pedido paga menos que su
  parte del costo, la suma de los precios quede por debajo del costo de la ruta:
  esa diferencia la absorbe la plataforma.
- Sin LIFO, la heurística sacrifica la comodidad de carga (descargar sin mover
  otras cargas) a cambio de rutas más cortas.
- La reoptimización "sacar y volver a meter" es una búsqueda local: mejora la
  ruta pero no garantiza el óptimo global.
- La heurística de inserción más barata no garantiza una solución óptima
  global (como lo haría un solver de VRP), pero es representativa de cómo
  funcionan sistemas reales de consolidación dinámica.
- El monolito reemplaza a los microservicios en la implementación real; la
  arquitectura de microservicios y AWS es un ejercicio de diseño documentado,
  no construido.

## 12. Horarios de recogida

- Al cotizar (antes de crear el pedido) el sistema **sugiere una hora de
  recogida** dentro de la franja de 9:00 a 17:00: la mejor según la ruta donde
  entraría. El cliente puede elegir otra hora.
- La hora acordada da una **ventana garantizada de ± 1.5 h**. Los pedidos que
  entren después no pueden romperla: si lo harían, esa ruta se descarta para
  ellos.
- Si el cliente elige una hora que ninguna ruta compartida cumple, va a una
  **ruta nueva** y paga el envío individual; se le avisa antes de confirmar.
- El camión **no tiene hora de salida fija**: llega a la primera parada a su
  hora acordada, nunca antes de las 6:00, y la ruta debe terminar a más tardar a
  las 22:00. Si llega antes de una ventana, espera.
- La hora estimada de cada parada se recalcula con cada cambio de la ruta y el
  cliente la ve siempre, no solo al cierre.
- La ruta cierra al corte (18:00 del día anterior) o al llenarse (90 %).
  Al cerrar puede cambiar de camión (sección 5), pero no de horas.

## 13. Pagos (simulados)

- Al **completar la ruta** se cobran sus facturas por una pasarela de pago
  **simulada** (una interfaz lista para conectar una real, p. ej. Azul).
- Si el cobro se rechaza, la factura queda **PENDIENTE_PAGO** y el cliente lo
  reintenta desde el recibo, en una pantalla de pasarela simulada con
  «Pagar» y «Simular fallo» (para la demo).
- Estados de factura: EMITIDA (ruta cerrada), PAGADA, PENDIENTE_PAGO, ANULADA.

## 14. Cancelación de pedidos

El cliente puede cancelar mientras la carga no se haya recogido. El cargo se
calcula sobre el precio vigente según las horas que faltan para la recogida
estimada y se cobra al momento de cancelar:

| Momento | Cargo |
|---|---|
| Más de 72 h | Gratis |
| 72–48 h | 10 % |
| 48–24 h | 20 % |
| 24–12 h | 30 % |
| Menos de 12 h, ruta sin iniciar | 40 % |
| Ruta iniciada, carga sin recoger | 85 % |
| Carga recogida | No se puede |

El 85 % aplica aunque falten más de 12 h, porque ese pedido ya abarató el precio
de los demás. En una ruta abierta, los demás pedidos se reoptimizan y recotizan
(su precio puede subir, con el mismo tope). En una ruta cerrada sus facturas no
cambian. Si la ruta queda sin pedidos pasa a **CANCELADA** y libera el camión y
el conductor ese día.
