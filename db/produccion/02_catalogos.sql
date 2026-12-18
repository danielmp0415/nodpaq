-- Catálogos que la app necesita para funcionar, sin datos de demo.
-- Producción los carga después del esquema (01_plataforma_logistica_3FN.sql).
-- Copiados de init/02_plataforma_logistica_seed.sql: si cambian allá, actualizar aquí.
INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (1, 'Administrador', 'Administrador general de la plataforma');
INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (2, 'Cliente Administrador', 'Gestiona la cuenta y usuarios de la empresa cliente');
INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (3, 'Cliente Operador', 'Crea y da seguimiento a solicitudes de envío');
INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (4, 'Transportista Admin', 'Gestiona flota, conductores y rutas del transportista');
INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (5, 'Conductor', 'Ejecuta las rutas y confirma entregas');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (1, 'Retraso', 'La carga llegará después de la hora estimada');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (2, 'Avería del vehículo', 'Falla mecánica que impide continuar la ruta');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (3, 'Carga dañada', 'Bultos con daños visibles al momento de la entrega');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (4, 'Dirección incorrecta', 'La dirección de entrega no coincide o no existe');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (5, 'Destinatario ausente', 'No hay nadie para recibir la carga');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (6, 'Transportista no disponible', 'El transportista avisó que no puede hacer la ruta; hay que reasignarla');
