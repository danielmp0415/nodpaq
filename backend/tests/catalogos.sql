INSERT INTO tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES
(1, 'Administrador',        'Administrador general de la plataforma'),
(2, 'Cliente Administrador','Gestiona la cuenta y usuarios de la empresa cliente'),
(3, 'Cliente Operador',     'Crea y da seguimiento a solicitudes de envío'),
(4, 'Transportista Admin',  'Gestiona flota, conductores y rutas del transportista'),
(5, 'Conductor',            'Ejecuta las rutas y confirma entregas');

INSERT INTO tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES
(1, 'Retraso',            'La carga llegará después de la hora estimada'),
(2, 'Avería del vehículo','Falla mecánica que impide continuar la ruta'),
(3, 'Carga dañada',       'Bultos con daños visibles al momento de la entrega'),
(4, 'Dirección incorrecta','La dirección de entrega no coincide o no existe'),
(5, 'Destinatario ausente','No hay nadie para recibir la carga'),
(6, 'Transportista no disponible', 'El transportista avisó que no puede hacer la ruta; hay que reasignarla');
