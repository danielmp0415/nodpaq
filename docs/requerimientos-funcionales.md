# Requerimientos Funcionales

Tabla en formato Markdown delimitada por `|` — se puede pegar directamente en
Excel/Google Sheets usando "Dividir texto en columnas" con el delimitador `|`.

Un requerimiento por cada objetivo de usuario definido en
`docs/procesos-objetivos-usuario.md`.

| Código | Categoría | Descripción | Prioridad | Proceso (ID) |
|---|---|---|---|---|
| RF-01.1 | Registro de empresa cliente | El sistema debe permitir crear la cuenta de una empresa cliente con sus datos fiscales y de contacto, su sucursal principal y su usuario administrador. | Alta | ID:01 Perfiles y Acceso |
| RF-01.2 | Registro de transportista y camiones | El sistema debe permitir crear la cuenta de un transportista con su usuario administrador y registrar uno o más camiones, indicando capacidad de volumen, capacidad de peso y costo por km. La cuenta queda pendiente de aprobación. | Alta | ID:01 Perfiles y Acceso |
| RF-01.3 | Inicio de sesión | El sistema debe permitir iniciar sesión de forma segura mediante correo y contraseña. | Alta | ID:01 Perfiles y Acceso |
| RF-01.4 | Gestión de perfil | El sistema debe permitir a cada usuario actualizar su información de contacto y cambiar su contraseña, y a los administradores de empresa y de transportista actualizar los datos de su organización. | Media | ID:01 Perfiles y Acceso |
| RF-01.5 | Recuperación de acceso | El sistema debe permitir recuperar las credenciales de acceso mediante un enlace de un solo uso enviado al correo del usuario. | Alta | ID:01 Perfiles y Acceso |
| RF-01.6 | Verificación en dos pasos | El sistema debe permitir a cada usuario activar o desactivar la verificación en dos pasos, que exige un código de 6 dígitos enviado por correo al iniciar sesión, con la opción de recordar el dispositivo durante 30 días. | Alta | ID:01 Perfiles y Acceso |
| RF-01.7 | Gestión de sucursales | El sistema debe permitir al administrador de una empresa cliente crear y editar sus sucursales con su dirección de recogida. | Media | ID:01 Perfiles y Acceso |
| RF-01.8 | Control de acceso por rol | El sistema debe restringir las funciones y los datos visibles según el rol del usuario: administrador de plataforma, administrador de transportista, conductor, administrador de cliente o usuario de sucursal. | Alta | ID:01 Perfiles y Acceso |
| RF-02.1 | Creación de pedido | El sistema debe permitir a un usuario de una empresa cliente crear un pedido para su sucursal especificando origen, destino, volumen, peso, cantidad de bultos y fecha deseada de recogida. | Alta | ID:02 Gestión de Pedidos |
| RF-02.2 | Estado de pedido | El sistema debe permitir consultar el estado actual de un pedido: asignado a ruta, programado, en tránsito o entregado. | Alta | ID:02 Gestión de Pedidos |
| RF-02.3 | Historial de pedidos | El sistema debe permitir consultar el historial de pedidos: el usuario de sucursal, los de su sucursal; el administrador de la empresa, los de todas sus sucursales. | Media | ID:02 Gestión de Pedidos |
| RF-02.4 | Visualización de ruta | El sistema debe permitir visualizar en un mapa estático el plan de ruta asignado al pedido, sin mostrar las direcciones de los pedidos de otras empresas. | Media | ID:02 Gestión de Pedidos |
| RF-02.5 | Panel de ahorro | El sistema debe mostrar a la empresa cliente el ahorro acumulado y del mes frente al envío individual, por sucursal y para toda la empresa. | Media | ID:02 Gestión de Pedidos |
| RF-03.1 | Evaluación de rutas candidatas | El sistema debe evaluar cada pedido nuevo contra las rutas abiertas que tengan una fecha de recogida compatible. | Alta | ID:03 Consolidación y Ruteo |
| RF-03.2 | Cálculo de inserción | El sistema debe calcular, usando la API de Google Maps, el aumento de costo/distancia de insertar el pedido en cada ruta candidata. | Alta | ID:03 Consolidación y Ruteo |
| RF-03.3 | Validación de capacidad | El sistema debe descartar rutas candidatas donde el pedido exceda la capacidad de volumen o peso disponible del camión. | Alta | ID:03 Consolidación y Ruteo |
| RF-03.4 | Asignación de ruta | El sistema debe asignar el pedido a la ruta candidata válida con el menor aumento de costo. | Alta | ID:03 Consolidación y Ruteo |
| RF-03.5 | Creación de ruta nueva | El sistema debe crear una ruta nueva con el pedido como único miembro cuando ninguna ruta candidata califique, usando un camión de un transportista aprobado. | Alta | ID:03 Consolidación y Ruteo |
| RF-04.1 | Cálculo de precio | El sistema debe calcular el precio del pedido prorrateando el costo total de la ruta entre los pedidos que la comparten, ponderado por ton-km. | Alta | ID:04 Pricing y Facturación |
| RF-04.2 | Congelamiento de precio | El sistema debe congelar el precio cotizado en el momento de la asignación del pedido a una ruta, sin recalcularlo posteriormente. | Alta | ID:04 Pricing y Facturación |
| RF-04.3 | Generación de factura | El sistema debe generar al cerrar la ruta una factura/recibo por pedido con el desglose del precio cotizado, el ITBIS y los datos de la ruta asociada. | Alta | ID:04 Pricing y Facturación |
| RF-05.1 | Cierre de ruta | El sistema debe cerrar una ruta automáticamente cuando se llene su capacidad o se alcance el corte de tiempo definido para su fecha de recogida. | Alta | ID:05 Gestión de Rutas |
| RF-05.2 | Asignación de camión y conductor | El sistema debe asignar a cada ruta un camión de un transportista aprobado y un conductor disponible de ese transportista. | Alta | ID:05 Gestión de Rutas |
| RF-05.3 | Secuenciación de paradas | El sistema debe calcular el orden de las paradas de una ruta, respetando la regla de carga en orden inverso al de entrega. | Alta | ID:05 Gestión de Rutas |
| RF-05.4 | Estimación de horarios | El sistema debe calcular la hora estimada de llegada a cada parada de la ruta cerrada, usando la API de Google Maps para los tiempos de viaje. | Media | ID:05 Gestión de Rutas |
| RF-05.5 | Cambio de conductor | El sistema debe permitir al administrador de transportista cambiar el conductor de una ruta que aún no ha comenzado. | Media | ID:05 Gestión de Rutas |
| RF-06.1 | Notificación de recogida | El sistema debe enviar un correo automático a quien creó el pedido un día antes de su fecha de recogida, informando la hora estimada y el código de entrega. | Alta | ID:06 Notificaciones |
| RF-06.2 | Notificación de avance | El sistema debe enviar un correo a quien creó el pedido cuando este se recoge y cuando se entrega, con la hora, quién recibió y la foto de la entrega si existe. | Media | ID:06 Notificaciones |
| RF-06.3 | Notificación de incidencias | El sistema debe enviar un correo a los administradores de la plataforma y a los clientes afectados cuando se reporta una incidencia o se cambia el camión de una ruta, indicando la nueva hora estimada si cambia. | Media | ID:06 Notificaciones |
| RF-06.4 | Notificación de aprobación | El sistema debe enviar un correo al transportista cuando su cuenta es aprobada o rechazada. | Baja | ID:06 Notificaciones |
| RF-07.1 | Rutas del conductor | El sistema debe permitir al conductor consultar sus rutas asignadas y la ruta del día, con las paradas en orden, la carga y el contacto de cada parada, sin mostrar costos ni precios. | Alta | ID:07 Operación de Entrega |
| RF-07.2 | Confirmación de recogida | El sistema debe permitir al conductor confirmar la recogida de un pedido, que pasa a estado en tránsito. | Alta | ID:07 Operación de Entrega |
| RF-07.3 | Confirmación de entrega | El sistema debe permitir al conductor confirmar la entrega de un pedido con el código de entrega del cliente, el nombre de quien recibe, si llegaron todos los bultos, una nota y una foto opcionales. | Alta | ID:07 Operación de Entrega |
| RF-07.4 | Reporte de incidencia | El sistema debe permitir al conductor reportar una incidencia sobre un pedido de su ruta, indicando el tipo, el detalle y si necesita que la carga pase a otro camión. | Alta | ID:07 Operación de Entrega |
| RF-08.1 | Aprobación de transportistas | El sistema debe permitir al administrador de la plataforma revisar, aprobar o rechazar las cuentas de transportistas nuevos; solo los camiones de transportistas aprobados reciben pedidos. | Alta | ID:08 Administración de la Plataforma |
| RF-08.2 | Supervisión de la operación | El sistema debe permitir al administrador de la plataforma consultar todos los pedidos y todas las rutas. | Media | ID:08 Administración de la Plataforma |
| RF-08.3 | Gestión de incidencias | El sistema debe permitir al administrador de la plataforma consultar las incidencias y marcarlas como resueltas con una nota de resolución. | Media | ID:08 Administración de la Plataforma |
| RF-08.4 | Reasignación de camión | El sistema debe permitir al administrador de la plataforma reasignar una ruta con incidencia a otro camión disponible con capacidad suficiente, recalculando las horas de las paradas pendientes sin cambiar el precio de los pedidos. | Media | ID:08 Administración de la Plataforma |
| RF-08.5 | Panel de la plataforma | El sistema debe mostrar al administrador de la plataforma un panel con los pedidos activos, las rutas del día, la ocupación promedio, los transportistas pendientes, las incidencias abiertas y el ahorro total generado. | Baja | ID:08 Administración de la Plataforma |
---

¿Agregamos, quitamos o reclasificamos alguna prioridad antes de seguir con los requerimientos no funcionales?
