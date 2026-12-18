-- «No puedo hacer esta ruta» (RF-05.8): tipo de incidencia que solo crea el transportista. Idempotente.
INSERT INTO tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES
(6, 'Transportista no disponible', 'El transportista avisó que no puede hacer la ruta; hay que reasignarla')
ON CONFLICT (nombre_tipo_incidencia) DO NOTHING;
