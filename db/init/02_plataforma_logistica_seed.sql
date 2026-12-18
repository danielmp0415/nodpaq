-- Datos de la Plataforma Digital de Optimización Logística.
-- Generado con ./scripts/db-exportar.sh el 2026-11-30 01:15.
-- Docker lo ejecuta después de 01_plataforma_logistica_3FN.sql al crear la BD.
TRUNCATE TABLE public.calificacion,public.cliente,public.codigo_verificacion,public.conductor,public.confirmacion_entrega,public.factura,public.foto_entrega,public.incidencia,public.liquidacion,public.notificacion,public.pago,public.parada,public.ruta,public.solicitud,public.sucursal,public.tarjeta,public.tipo_incidencia,public.tipo_usuario,public.transportista,public.usuario_admin,public.usuario_cliente,public.usuario_conductor,public.vehiculo RESTART IDENTITY CASCADE;
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.16
-- Dumped by pg_dump version 16.16

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Data for Name: cliente; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.cliente (id_cliente, razon_social_cliente, nombre_comercial_cliente, rnc_cliente, nombre_contacto_cliente, correo_cliente, estado_cliente, fecha_registro_cliente) VALUES (1, 'Distribuidora Caribe SRL', 'DistriCaribe', '130456781', 'María Rodríguez', 'contacto@districaribe.do', 'ACTIVO', '2026-11-29 03:02:50.689407');
INSERT INTO public.cliente (id_cliente, razon_social_cliente, nombre_comercial_cliente, rnc_cliente, nombre_contacto_cliente, correo_cliente, estado_cliente, fecha_registro_cliente) VALUES (2, 'Agroindustrial del Cibao SA', 'AgroCibao', '101234567', 'José Peña', 'logistica@agrocibao.do', 'ACTIVO', '2026-11-29 03:02:50.689407');
INSERT INTO public.cliente (id_cliente, razon_social_cliente, nombre_comercial_cliente, rnc_cliente, nombre_contacto_cliente, correo_cliente, estado_cliente, fecha_registro_cliente) VALUES (3, 'Farmacéutica Quisqueya SRL', 'FarmaQuisqueya', '131789456', 'Laura Jiménez', 'despachos@farmaquisqueya.do', 'ACTIVO', '2026-11-29 03:02:50.689407');
INSERT INTO public.cliente (id_cliente, razon_social_cliente, nombre_comercial_cliente, rnc_cliente, nombre_contacto_cliente, correo_cliente, estado_cliente, fecha_registro_cliente) VALUES (4, 'Ferretería Nacional EIRL', 'FerreNacional', '132654987', 'Pedro Almonte', 'ventas@ferrenacional.do', 'ACTIVO', '2026-11-29 03:02:50.689407');
INSERT INTO public.cliente (id_cliente, razon_social_cliente, nombre_comercial_cliente, rnc_cliente, nombre_contacto_cliente, correo_cliente, estado_cliente, fecha_registro_cliente) VALUES (5, 'Textiles del Este SRL', 'TexEste', '130987654', 'Carmen Báez', 'operaciones@texeste.do', 'ACTIVO', '2026-11-29 03:02:50.689407');


--
-- Data for Name: transportista; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.transportista (id_transportista, razon_social_transportista, rnc_transportista, nombre_contacto_transportista, correo_transportista, provincia_transportista, direccion_transportista, calificacion_transportista, banco_transportista, tipo_cuenta_transportista, cuenta_bancaria_transportista, titular_cuenta_transportista, estado_transportista, fecha_registro_transportista) VALUES (6, 'Transportes del Cibao SRL', '131900124', 'Julio Almonte', 'contacto@transcibao.do', 'Santiago', 'Av. Juan Pablo Duarte #210', NULL, 'Banco BHD', 'CORRIENTE', '9606789012', 'Transportes del Cibao SRL', 'PENDIENTE', '2026-11-20 20:30:00');
INSERT INTO public.transportista (id_transportista, razon_social_transportista, rnc_transportista, nombre_contacto_transportista, correo_transportista, provincia_transportista, direccion_transportista, calificacion_transportista, banco_transportista, tipo_cuenta_transportista, cuenta_bancaria_transportista, titular_cuenta_transportista, estado_transportista, fecha_registro_transportista) VALUES (1, 'Transportes Duarte SRL', '130111222', 'Ramón Duarte', 'info@transduarte.do', 'Santo Domingo', 'Av. Charles de Gaulle #300', 5.00, 'Banco Popular Dominicano', 'CORRIENTE', '9601234567', 'Transportes Duarte SRL', 'APROBADO', '2026-01-05 12:00:00');
INSERT INTO public.transportista (id_transportista, razon_social_transportista, rnc_transportista, nombre_contacto_transportista, correo_transportista, provincia_transportista, direccion_transportista, calificacion_transportista, banco_transportista, tipo_cuenta_transportista, cuenta_bancaria_transportista, titular_cuenta_transportista, estado_transportista, fecha_registro_transportista) VALUES (2, 'Carga Express del Sur SRL', '130222333', 'Ana Castillo', 'ops@cargaexpress.do', 'San Cristóbal', 'Carretera Sánchez Km 18', 4.50, 'Banreservas', 'CORRIENTE', '9602345678', 'Carga Express del Sur SRL', 'APROBADO', '2026-01-08 13:00:00');
INSERT INTO public.transportista (id_transportista, razon_social_transportista, rnc_transportista, nombre_contacto_transportista, correo_transportista, provincia_transportista, direccion_transportista, calificacion_transportista, banco_transportista, tipo_cuenta_transportista, cuenta_bancaria_transportista, titular_cuenta_transportista, estado_transportista, fecha_registro_transportista) VALUES (3, 'Fletes del Norte SA', '130333444', 'Luis Taveras', 'fletes@delnorte.do', 'Santiago', 'Av. Circunvalación #55', 4.00, 'Banco BHD', 'AHORROS', '9603456789', 'Fletes del Norte SA', 'APROBADO', '2026-01-12 14:00:00');
INSERT INTO public.transportista (id_transportista, razon_social_transportista, rnc_transportista, nombre_contacto_transportista, correo_transportista, provincia_transportista, direccion_transportista, calificacion_transportista, banco_transportista, tipo_cuenta_transportista, cuenta_bancaria_transportista, titular_cuenta_transportista, estado_transportista, fecha_registro_transportista) VALUES (4, 'Logística Oriental EIRL', '130444555', 'Rosa Mejía', 'contacto@logoriental.do', 'San Pedro de Macorís', 'Av. Independencia #20', 5.00, 'Banco Popular Dominicano', 'CORRIENTE', '9604567890', 'Logística Oriental EIRL', 'APROBADO', '2026-01-18 15:00:00');
INSERT INTO public.transportista (id_transportista, razon_social_transportista, rnc_transportista, nombre_contacto_transportista, correo_transportista, provincia_transportista, direccion_transportista, calificacion_transportista, banco_transportista, tipo_cuenta_transportista, cuenta_bancaria_transportista, titular_cuenta_transportista, estado_transportista, fecha_registro_transportista) VALUES (5, 'TransVega SRL', '130555666', 'Miguel Fernández', 'admin@transvega.do', 'La Vega', 'Autopista Duarte Km 1', 4.50, 'Asociación Popular de Ahorros y Préstamos', 'AHORROS', '9605678901', 'TransVega SRL', 'APROBADO', '2026-01-22 16:00:00');


--
-- Data for Name: conductor; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.conductor (id_conductor, id_transportista_conductor, nombre_conductor, cedula_conductor, fecha_nacimiento_conductor, licencia_conducir_conductor) VALUES (1, 1, 'Juan Pérez', '001-1234567-1', '1985-03-14', 'LIC-C-100201');
INSERT INTO public.conductor (id_conductor, id_transportista_conductor, nombre_conductor, cedula_conductor, fecha_nacimiento_conductor, licencia_conducir_conductor) VALUES (2, 1, 'Carlos Guzmán', '001-2345678-2', '1990-07-22', 'LIC-C-100202');
INSERT INTO public.conductor (id_conductor, id_transportista_conductor, nombre_conductor, cedula_conductor, fecha_nacimiento_conductor, licencia_conducir_conductor) VALUES (3, 2, 'Héctor Santana', '002-3456789-3', '1982-11-05', 'LIC-C-100203');
INSERT INTO public.conductor (id_conductor, id_transportista_conductor, nombre_conductor, cedula_conductor, fecha_nacimiento_conductor, licencia_conducir_conductor) VALUES (4, 3, 'Félix Rosario', '031-4567890-4', '1988-01-30', 'LIC-C-100204');
INSERT INTO public.conductor (id_conductor, id_transportista_conductor, nombre_conductor, cedula_conductor, fecha_nacimiento_conductor, licencia_conducir_conductor) VALUES (5, 4, 'Wilson Batista', '023-5678901-5', '1979-09-18', 'LIC-C-100205');
INSERT INTO public.conductor (id_conductor, id_transportista_conductor, nombre_conductor, cedula_conductor, fecha_nacimiento_conductor, licencia_conducir_conductor) VALUES (6, 5, 'Rafael Núñez', '047-6789012-6', '1993-05-09', 'LIC-C-100206');
INSERT INTO public.conductor (id_conductor, id_transportista_conductor, nombre_conductor, cedula_conductor, fecha_nacimiento_conductor, licencia_conducir_conductor) VALUES (7, 6, 'Edwin Tavárez', '031-7890123-7', '1991-02-17', 'LIC-C-100207');


--
-- Data for Name: vehiculo; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.vehiculo (placa_vehiculo, id_transportista_vehiculo, alto_vehiculo, ancho_vehiculo, profundidad_vehiculo, capacidad_peso_kg_vehiculo, capacidad_volumen_m3_vehiculo, poliza_seguro_vehiculo, vencimiento_poliza_vehiculo, costo_km_vehiculo) VALUES ('L000101', 1, 2.60, 2.40, 7.20, 10000.00, 44.93, 'POL-SEG-0001', '2027-03-31', 70.00);
INSERT INTO public.vehiculo (placa_vehiculo, id_transportista_vehiculo, alto_vehiculo, ancho_vehiculo, profundidad_vehiculo, capacidad_peso_kg_vehiculo, capacidad_volumen_m3_vehiculo, poliza_seguro_vehiculo, vencimiento_poliza_vehiculo, costo_km_vehiculo) VALUES ('L000102', 1, 2.20, 2.10, 5.00, 5000.00, 23.10, 'POL-SEG-0002', '2027-05-31', 55.00);
INSERT INTO public.vehiculo (placa_vehiculo, id_transportista_vehiculo, alto_vehiculo, ancho_vehiculo, profundidad_vehiculo, capacidad_peso_kg_vehiculo, capacidad_volumen_m3_vehiculo, poliza_seguro_vehiculo, vencimiento_poliza_vehiculo, costo_km_vehiculo) VALUES ('L000202', 2, 2.50, 2.30, 6.00, 8000.00, 34.50, 'POL-SEG-0003', '2027-01-31', 65.00);
INSERT INTO public.vehiculo (placa_vehiculo, id_transportista_vehiculo, alto_vehiculo, ancho_vehiculo, profundidad_vehiculo, capacidad_peso_kg_vehiculo, capacidad_volumen_m3_vehiculo, poliza_seguro_vehiculo, vencimiento_poliza_vehiculo, costo_km_vehiculo) VALUES ('L000303', 3, 2.60, 2.40, 8.00, 12000.00, 49.92, 'POL-SEG-0004', '2027-06-30', 75.00);
INSERT INTO public.vehiculo (placa_vehiculo, id_transportista_vehiculo, alto_vehiculo, ancho_vehiculo, profundidad_vehiculo, capacidad_peso_kg_vehiculo, capacidad_volumen_m3_vehiculo, poliza_seguro_vehiculo, vencimiento_poliza_vehiculo, costo_km_vehiculo) VALUES ('L000404', 4, 2.10, 2.00, 4.50, 3500.00, 18.90, 'POL-SEG-0005', '2026-12-31', 50.00);
INSERT INTO public.vehiculo (placa_vehiculo, id_transportista_vehiculo, alto_vehiculo, ancho_vehiculo, profundidad_vehiculo, capacidad_peso_kg_vehiculo, capacidad_volumen_m3_vehiculo, poliza_seguro_vehiculo, vencimiento_poliza_vehiculo, costo_km_vehiculo) VALUES ('L000505', 5, 2.60, 2.45, 9.00, 15000.00, 57.33, 'POL-SEG-0006', '2027-08-31', 80.00);
INSERT INTO public.vehiculo (placa_vehiculo, id_transportista_vehiculo, alto_vehiculo, ancho_vehiculo, profundidad_vehiculo, capacidad_peso_kg_vehiculo, capacidad_volumen_m3_vehiculo, poliza_seguro_vehiculo, vencimiento_poliza_vehiculo, costo_km_vehiculo) VALUES ('L331204', 6, 2.20, 2.10, 5.20, 5000.00, 24.00, 'POL-SEG-0007', '2027-09-30', 62.00);
INSERT INTO public.vehiculo (placa_vehiculo, id_transportista_vehiculo, alto_vehiculo, ancho_vehiculo, profundidad_vehiculo, capacidad_peso_kg_vehiculo, capacidad_volumen_m3_vehiculo, poliza_seguro_vehiculo, vencimiento_poliza_vehiculo, costo_km_vehiculo) VALUES ('L331877', 6, 2.40, 2.30, 5.80, 8000.00, 32.00, 'POL-SEG-0008', '2027-09-30', 78.00);


--
-- Data for Name: ruta; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES (1, 'L000101', 1, 'Santo Domingo', 'Santiago', '2026-10-05 10:00:00', '2026-10-05 13:30:00', '2026-10-05 13:45:00', 4000.00, 18.00, 2.71, 602.78, 155.00, 10850.00, 'COMPLETADA');
INSERT INTO public.ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES (2, 'L000202', 3, 'Santo Domingo', 'La Romana', '2026-10-08 11:00:00', '2026-10-08 13:00:00', '2026-10-08 12:55:00', 3400.00, 15.00, 2.29, 520.00, 120.00, 7800.00, 'COMPLETADA');
INSERT INTO public.ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES (3, 'L000303', 4, 'Santiago', 'Puerto Plata', '2026-10-12 09:30:00', '2026-10-12 11:00:00', '2026-10-12 11:40:00', 5000.00, 20.00, 1.05, 262.50, 70.00, 5250.00, 'COMPLETADA');
INSERT INTO public.ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES (4, 'L000404', 5, 'Santo Domingo', 'San Pedro de Macorís', '2026-10-15 12:00:00', '2026-10-15 13:30:00', '2026-10-15 13:25:00', 2400.00, 10.00, 1.56, 375.00, 75.00, 3750.00, 'COMPLETADA');
INSERT INTO public.ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES (5, 'L000505', 6, 'La Vega', 'Santo Domingo', '2026-10-20 10:00:00', '2026-10-20 12:30:00', '2026-10-20 12:20:00', 3680.00, 16.00, 2.72, 625.00, 125.00, 10000.00, 'COMPLETADA');
INSERT INTO public.ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES (6, 'L000102', 2, 'Santo Domingo', 'Santiago', '2026-12-02 10:00:00', '2026-12-02 13:30:00', NULL, 2300.00, 11.00, 3.71, 775.00, 155.00, 8525.00, 'ABIERTA');
INSERT INTO public.ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES (7, 'L000303', 4, 'Santiago', 'Santo Domingo', '2026-12-05 11:00:00', '2026-12-05 14:30:00', NULL, 2200.00, 9.00, 5.28, 1291.67, 155.00, 11625.00, 'ABIERTA');
INSERT INTO public.ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES (8, 'L000505', 6, 'Distrito Nacional', 'Distrito Nacional', '2026-11-30 13:00:00', '2026-11-30 13:58:18', NULL, 20.00, 1.30, 28.38, 436.62, 7.10, 567.60, 'CANCELADA');
INSERT INTO public.ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES (9, 'L000505', 6, 'Distrito Nacional', 'Distrito Nacional', '2026-11-30 13:30:00', '2026-11-30 14:24:25', NULL, 10.00, 1.30, 62.99, 484.55, 7.87, 629.92, 'CANCELADA');


--
-- Data for Name: sucursal; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.sucursal (id_sucursal, id_cliente_sucursal, nombre_sucursal, provincia_sucursal, municipio_sucursal, direccion_recogida_sucursal, latitud_sucursal, longitud_sucursal, es_principal_sucursal, estado_sucursal, fecha_creacion_sucursal) VALUES (1, 1, 'Sede Central', 'Santo Domingo', 'Santo Domingo Este', 'Av. San Vicente de Paúl #45', 18.495000, -69.857000, true, 'ACTIVA', '2026-01-10 13:00:00');
INSERT INTO public.sucursal (id_sucursal, id_cliente_sucursal, nombre_sucursal, provincia_sucursal, municipio_sucursal, direccion_recogida_sucursal, latitud_sucursal, longitud_sucursal, es_principal_sucursal, estado_sucursal, fecha_creacion_sucursal) VALUES (2, 1, 'Almacén Herrera', 'Santo Domingo', 'Santo Domingo Oeste', 'Av. Isabel Aguiar #120, Herrera', 18.473000, -69.968000, false, 'ACTIVA', '2026-02-15 14:30:00');
INSERT INTO public.sucursal (id_sucursal, id_cliente_sucursal, nombre_sucursal, provincia_sucursal, municipio_sucursal, direccion_recogida_sucursal, latitud_sucursal, longitud_sucursal, es_principal_sucursal, estado_sucursal, fecha_creacion_sucursal) VALUES (3, 2, 'Planta Santiago', 'Santiago', 'Santiago de los Caballeros', 'Autopista Duarte Km 3', 19.451000, -70.697000, true, 'ACTIVA', '2026-01-20 12:00:00');
INSERT INTO public.sucursal (id_sucursal, id_cliente_sucursal, nombre_sucursal, provincia_sucursal, municipio_sucursal, direccion_recogida_sucursal, latitud_sucursal, longitud_sucursal, es_principal_sucursal, estado_sucursal, fecha_creacion_sucursal) VALUES (4, 3, 'Centro Logístico', 'Distrito Nacional', 'Distrito Nacional', 'Av. John F. Kennedy #88', 18.488000, -69.931000, true, 'ACTIVA', '2026-01-25 15:00:00');
INSERT INTO public.sucursal (id_sucursal, id_cliente_sucursal, nombre_sucursal, provincia_sucursal, municipio_sucursal, direccion_recogida_sucursal, latitud_sucursal, longitud_sucursal, es_principal_sucursal, estado_sucursal, fecha_creacion_sucursal) VALUES (5, 4, 'Tienda Principal', 'La Vega', 'Concepción de La Vega', 'Calle Duvergé #12', 19.222000, -70.529000, true, 'ACTIVA', '2026-02-01 13:15:00');
INSERT INTO public.sucursal (id_sucursal, id_cliente_sucursal, nombre_sucursal, provincia_sucursal, municipio_sucursal, direccion_recogida_sucursal, latitud_sucursal, longitud_sucursal, es_principal_sucursal, estado_sucursal, fecha_creacion_sucursal) VALUES (6, 5, 'Planta La Romana', 'La Romana', 'La Romana', 'Zona Franca La Romana, Nave 7', 18.427000, -68.972000, true, 'ACTIVA', '2026-02-05 11:45:00');


--
-- Data for Name: tipo_usuario; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (1, 'Administrador', 'Administrador general de la plataforma');
INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (2, 'Cliente Administrador', 'Gestiona la cuenta y usuarios de la empresa cliente');
INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (3, 'Cliente Operador', 'Crea y da seguimiento a solicitudes de envío');
INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (4, 'Transportista Admin', 'Gestiona flota, conductores y rutas del transportista');
INSERT INTO public.tipo_usuario (id_tipo_usuario, nombre_tipo_usuario, descripcion_tipo_usuario) VALUES (5, 'Conductor', 'Ejecuta las rutas y confirma entregas');


--
-- Data for Name: usuario_cliente; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (1, 1, 2, 1, 'María Rodríguez', 'maria.rodriguez@districaribe.do', '809-555-0101', 'mrodriguez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0);
INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (2, 1, 3, 2, 'Kelvin Sosa', 'kelvin.sosa@districaribe.do', '809-555-0102', 'ksosa', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0);
INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (3, 2, 2, 3, 'José Peña', 'jose.pena@agrocibao.do', '809-555-0103', 'jpena', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', true, 0);
INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (4, 3, 2, 4, 'Laura Jiménez', 'laura.jimenez@farmaquisqueya.do', '809-555-0104', 'ljimenez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', true, 0);
INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (5, 4, 3, 5, 'Pedro Almonte', 'pedro.almonte@ferrenacional.do', '829-555-0105', 'palmonte', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0);
INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (6, 5, 2, 6, 'Carmen Báez', 'carmen.baez@texeste.do', '849-555-0106', 'cbaez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0);
INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (7, 2, 3, 3, 'Ramón Liriano', 'ramon.liriano@agrocibao.do', '809-555-0107', 'rliriano', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0);
INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (8, 3, 3, 4, 'Yesenia Mota', 'yesenia.mota@farmaquisqueya.do', '809-555-0108', 'ymota', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0);
INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (9, 5, 3, 6, 'Joel Paulino', 'joel.paulino@texeste.do', '849-555-0109', 'jpaulino', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0);
INSERT INTO public.usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente, version_sesion_usuario_cliente) VALUES (10, 4, 2, 5, 'Elena Ruiz', 'elena.ruiz@ferrenacional.do', '829-555-0110', 'eruiz', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0);


--
-- Data for Name: solicitud; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (1, 'Santo Domingo', 1, 'Av. San Vicente de Paúl #45', 1, '2026-10-01 14:00:00', 18.495000, -69.857000, 'Santiago', 'Av. 27 de Febrero #210, Santiago', 19.457000, -70.689000, '2026-10-05', '2026-10-06', 'Cajas de productos de consumo masivo', 'Consumo masivo', 4000.00, 18.00, 120, 350000.00, false, 'Entregar por puerta lateral', 155.00, 10850.00, 10850.00, '2026-10-05 08:30:00', '2026-10-05 11:30:00', 'ENTREGADO');
INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (2, 'Santo Domingo', 2, 'Av. Isabel Aguiar #120, Herrera', 2, '2026-10-03 18:20:00', 18.473000, -69.968000, 'La Romana', 'Calle Duarte #15, La Romana', 18.428000, -68.970000, '2026-10-08', '2026-10-08', 'Electrodomésticos pequeños', 'Electrónica', 3400.00, 15.00, 60, 780000.00, false, 'Frágil, no apilar', 120.00, 7800.00, 7800.00, '2026-10-08 09:30:00', '2026-10-08 12:30:00', 'ENTREGADO');
INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (4, 'Distrito Nacional', 4, 'Av. John F. Kennedy #88', 4, '2026-10-10 20:45:00', 18.488000, -69.931000, 'San Pedro de Macorís', 'Calle Sánchez #7, San Pedro', 18.461000, -69.308000, '2026-10-15', '2026-10-15', 'Medicamentos refrigerados', 'Farmacéutico', 2400.00, 10.00, 80, 1250000.00, true, 'Mantener entre 2 °C y 8 °C', 75.00, 3750.00, 3750.00, '2026-10-15 10:30:00', '2026-10-15 13:30:00', 'ENTREGADO');
INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (5, 'La Vega', 5, 'Calle Duvergé #12', 5, '2026-10-14 12:30:00', 19.222000, -70.529000, 'Santo Domingo', 'Av. Máximo Gómez #150, Santo Domingo', 18.480000, -69.910000, '2026-10-20', '2026-10-21', 'Varillas y materiales de ferretería', 'Construcción', 3680.00, 16.00, 45, 420000.00, false, 'Requiere montacargas en destino', 125.00, 10000.00, 10000.00, '2026-10-20 08:30:00', '2026-10-20 11:30:00', 'ENTREGADO');
INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (7, 'Santo Domingo', 6, 'Zona Franca Las Américas, Nave 3', 6, '2026-11-21 19:30:00', 18.450000, -69.670000, 'Santiago', 'Zona Franca Santiago, Nave 12', 19.470000, -70.710000, '2026-12-02', '2026-12-03', 'Rollos de tela', 'Textil', 800.00, 4.00, 30, 95000.00, false, 'Proteger de la humedad', 140.00, 2771.55, 7700.00, '2026-12-02 08:30:00', '2026-12-02 11:30:00', 'ASIGNADO');
INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (8, 'Santiago', 3, 'Autopista Duarte Km 3', 7, '2026-11-24 13:00:00', 19.451000, -70.697000, 'Santo Domingo', 'Mercado Nuevo, Av. Duarte', 18.500000, -69.905000, '2026-12-05', '2026-12-06', 'Plátanos y vegetales', 'Agrícola', 2200.00, 9.00, 150, 60000.00, false, 'Entregar antes de las 6:00 a. m.', 155.00, 11625.00, 11625.00, '2026-12-05 09:30:00', '2026-12-05 12:30:00', 'ASIGNADO');
INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (9, 'Distrito Nacional', 1, 'Av. Abraham Lincoln 21, Santo Domingo, República Dominicana', NULL, '2026-11-29 04:50:23.378', 18.455716, -69.924204, 'Distrito Nacional', 'Av. de los Próceres 49, Santo Domingo 10602, República Dominicana', 18.488004, -69.962495, '2026-11-30', '2026-11-30', 'Cajas de detergente y artículos de limpieza', 'Consumo masivo', 20.00, 1.30, 3, 120000.00, false, 'Llamar al llegar', 7.10, 567.60, 567.60, '2026-11-30 11:30:00', '2026-11-30 14:30:00', 'CANCELADO');
INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (10, 'Distrito Nacional', 5, 'Av. de los Próceres 49, Santo Domingo 10602, República Dominicana', NULL, '2026-11-29 18:22:59.096', 18.488004, -69.962495, 'Distrito Nacional', 'Av. Francia 129, Santo Domingo 10203, República Dominicana', 18.474755, -69.909764, '2026-11-30', '2026-11-30', 'Tubos PVC y accesorios', 'Construcción', 10.00, 1.30, 3, 85000.00, false, 'Descarga por la rampa trasera', 7.87, 629.92, 629.92, '2026-11-30 12:00:00', '2026-11-30 15:00:00', 'CANCELADO');
INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (3, 'Santiago', 3, 'Autopista Duarte Km 3', 3, '2026-10-07 13:10:00', 19.451000, -70.697000, 'Puerto Plata', 'Av. Luis Ginebra #40, Puerto Plata', 19.793000, -70.688000, '2026-10-12', '2026-10-13', 'Sacos de arroz y habichuelas', 'Agrícola', 5000.00, 20.00, 200, 210000.00, false, 'Entregar en el almacén 2', 70.00, 5250.00, 5250.00, '2026-10-12 08:00:00', '2026-10-12 11:00:00', 'ENTREGADO');
INSERT INTO public.solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, ventana_inicio_solicitud, ventana_fin_solicitud, estado_solicitud) VALUES (6, 'Santo Domingo', 1, 'Av. San Vicente de Paúl #45', 6, '2026-11-20 15:00:00', 18.495000, -69.857000, 'Santiago', 'Calle del Sol #80, Santiago', 19.450000, -70.694000, '2026-12-02', '2026-12-03', 'Bebidas embotelladas', 'Consumo masivo', 1500.00, 7.00, 90, 150000.00, false, 'Mantener en posición vertical', 155.00, 5753.45, 8525.00, '2026-12-02 08:30:00', '2026-12-02 11:30:00', 'ASIGNADO');


--
-- Data for Name: calificacion; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.calificacion (id_calificacion, id_solicitud_calificacion, id_conductor_calificacion, nota_conductor_calificacion, nota_servicio_calificacion, comentario_calificacion, fecha_calificacion) VALUES (1, 1, 1, 5, 5, 'Llegó a tiempo y el conductor fue muy amable.', '2026-10-05 16:00:00');
INSERT INTO public.calificacion (id_calificacion, id_solicitud_calificacion, id_conductor_calificacion, nota_conductor_calificacion, nota_servicio_calificacion, comentario_calificacion, fecha_calificacion) VALUES (2, 2, 3, 5, 4, 'Buen trato; la ventana de recogida se movió un poco.', '2026-10-08 15:30:00');
INSERT INTO public.calificacion (id_calificacion, id_solicitud_calificacion, id_conductor_calificacion, nota_conductor_calificacion, nota_servicio_calificacion, comentario_calificacion, fecha_calificacion) VALUES (3, 3, 4, 4, 4, 'Faltaron dos sacos, pero avisaron de inmediato.', '2026-10-12 14:00:00');
INSERT INTO public.calificacion (id_calificacion, id_solicitud_calificacion, id_conductor_calificacion, nota_conductor_calificacion, nota_servicio_calificacion, comentario_calificacion, fecha_calificacion) VALUES (4, 4, 5, 5, 5, 'Cadena de frío impecable.', '2026-10-15 16:10:00');
INSERT INTO public.calificacion (id_calificacion, id_solicitud_calificacion, id_conductor_calificacion, nota_conductor_calificacion, nota_servicio_calificacion, comentario_calificacion, fecha_calificacion) VALUES (5, 5, 6, 4, 5, 'Entrega correcta; el montacargas llegó tarde por nuestra parte.', '2026-10-20 15:00:00');


--
-- Data for Name: usuario_admin; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.usuario_admin (id_admin_sistema, id_tipo_usuario_admin_sistema, nombre_admin_sistema, correo_admin_sistema, telefono_admin_sistema, usuario_admin_sistema, clave_admin_sistema, estado_admin_sistema, fecha_registro_admin_sistema, dos_pasos_activo_admin_sistema, version_sesion_admin_sistema) VALUES (1, 1, 'Andrea Cabrera', 'andrea.cabrera@plataformalog.do', '809-555-0301', 'acabrera', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', '2026-01-01 12:00:00', false, 0);
INSERT INTO public.usuario_admin (id_admin_sistema, id_tipo_usuario_admin_sistema, nombre_admin_sistema, correo_admin_sistema, telefono_admin_sistema, usuario_admin_sistema, clave_admin_sistema, estado_admin_sistema, fecha_registro_admin_sistema, dos_pasos_activo_admin_sistema, version_sesion_admin_sistema) VALUES (2, 1, 'Manuel Ortiz', 'manuel.ortiz@plataformalog.do', '809-555-0302', 'mortiz', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', '2026-01-01 12:30:00', true, 0);
INSERT INTO public.usuario_admin (id_admin_sistema, id_tipo_usuario_admin_sistema, nombre_admin_sistema, correo_admin_sistema, telefono_admin_sistema, usuario_admin_sistema, clave_admin_sistema, estado_admin_sistema, fecha_registro_admin_sistema, dos_pasos_activo_admin_sistema, version_sesion_admin_sistema) VALUES (3, 1, 'Paola Vásquez', 'paola.vasquez@plataformalog.do', '829-555-0303', 'pvasquez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', '2026-01-15 13:00:00', true, 0);
INSERT INTO public.usuario_admin (id_admin_sistema, id_tipo_usuario_admin_sistema, nombre_admin_sistema, correo_admin_sistema, telefono_admin_sistema, usuario_admin_sistema, clave_admin_sistema, estado_admin_sistema, fecha_registro_admin_sistema, dos_pasos_activo_admin_sistema, version_sesion_admin_sistema) VALUES (4, 1, 'Diego Herrera', 'diego.herrera@plataformalog.do', '849-555-0304', 'dherrera', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', '2026-03-01 14:00:00', false, 0);
INSERT INTO public.usuario_admin (id_admin_sistema, id_tipo_usuario_admin_sistema, nombre_admin_sistema, correo_admin_sistema, telefono_admin_sistema, usuario_admin_sistema, clave_admin_sistema, estado_admin_sistema, fecha_registro_admin_sistema, dos_pasos_activo_admin_sistema, version_sesion_admin_sistema) VALUES (5, 1, 'Sofía Marte', 'sofia.marte@plataformalog.do', '809-555-0305', 'smarte', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'INACTIVO', '2026-04-10 15:00:00', false, 0);


--
-- Data for Name: usuario_conductor; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (1, 1, 4, 'Ramón Duarte', 'ramon.duarte@transduarte.do', '809-555-0201', 'rduarte', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, NULL);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (2, 1, 5, 'Juan Pérez', 'juan.perez@transduarte.do', '809-555-0202', 'jperez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, 1);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (3, 1, 5, 'Carlos Guzmán', 'carlos.guzman@transduarte.do', '809-555-0203', 'cguzman', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, 2);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (4, 2, 5, 'Héctor Santana', 'hector.santana@cargaexpress.do', '829-555-0204', 'hsantana', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, 3);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (5, 3, 5, 'Félix Rosario', 'felix.rosario@delnorte.do', '809-555-0205', 'frosario', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', true, 0, 4);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (6, 4, 5, 'Wilson Batista', 'wilson.batista@logoriental.do', '849-555-0206', 'wbatista', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, 5);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (7, 5, 5, 'Rafael Núñez', 'rafael.nunez@transvega.do', '809-555-0207', 'rnunez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, 6);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (8, 6, 4, 'Julio Almonte', 'julio.almonte@transcibao.do', '809-555-0311', 'jalmonte', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, NULL);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (9, 6, 5, 'Edwin Tavárez', 'edwin.tavarez@transcibao.do', '809-555-0312', 'etavarez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, 7);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (10, 2, 4, 'Ana Castillo', 'ana.castillo@cargaexpress.do', '809-555-0201', 'acastillo', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, NULL);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (11, 3, 4, 'Luis Taveras', 'luis.taveras@delnorte.do', '809-555-0202', 'ltaveras', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, NULL);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (12, 4, 4, 'Rosa Mejía', 'rosa.mejia@logoriental.do', '809-555-0203', 'rmejia', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, NULL);
INSERT INTO public.usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, version_sesion_usuario_transportista, id_conductor_transportista) VALUES (13, 5, 4, 'Miguel Fernández', 'miguel.fernandez@transvega.do', '809-555-0204', 'mfernandez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', false, 0, NULL);


--
-- Data for Name: codigo_verificacion; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.codigo_verificacion (id_codigo, id_usuario_cliente_codigo, id_usuario_transportista_codigo, id_admin_codigo, proposito_codigo, codigo_hash_codigo, correo_destino_codigo, fecha_creacion_codigo, fecha_expiracion_codigo, fecha_uso_codigo, intentos_codigo) VALUES (1, 1, NULL, NULL, 'LOGIN_2FA', '$2b$12$hashcodigo000000000001', 'maria.rodriguez@districaribe.do', '2026-11-20 12:00:00', '2026-11-20 12:10:00', '2026-11-20 12:02:00', 0);
INSERT INTO public.codigo_verificacion (id_codigo, id_usuario_cliente_codigo, id_usuario_transportista_codigo, id_admin_codigo, proposito_codigo, codigo_hash_codigo, correo_destino_codigo, fecha_creacion_codigo, fecha_expiracion_codigo, fecha_uso_codigo, intentos_codigo) VALUES (2, 3, NULL, NULL, 'LOGIN_2FA', '$2b$12$hashcodigo000000000002', 'jose.pena@agrocibao.do', '2026-11-21 13:00:00', '2026-11-21 13:10:00', '2026-11-21 13:03:00', 0);
INSERT INTO public.codigo_verificacion (id_codigo, id_usuario_cliente_codigo, id_usuario_transportista_codigo, id_admin_codigo, proposito_codigo, codigo_hash_codigo, correo_destino_codigo, fecha_creacion_codigo, fecha_expiracion_codigo, fecha_uso_codigo, intentos_codigo) VALUES (3, NULL, 1, NULL, 'LOGIN_2FA', '$2b$12$hashcodigo000000000003', 'ramon.duarte@transduarte.do', '2026-11-22 11:30:00', '2026-11-22 11:40:00', '2026-11-22 11:31:00', 0);
INSERT INTO public.codigo_verificacion (id_codigo, id_usuario_cliente_codigo, id_usuario_transportista_codigo, id_admin_codigo, proposito_codigo, codigo_hash_codigo, correo_destino_codigo, fecha_creacion_codigo, fecha_expiracion_codigo, fecha_uso_codigo, intentos_codigo) VALUES (4, NULL, 5, NULL, 'RECUPERAR_CLAVE', '$2b$12$hashcodigo000000000004', 'felix.rosario@delnorte.do', '2026-11-23 22:00:00', '2026-11-23 22:30:00', NULL, 0);
INSERT INTO public.codigo_verificacion (id_codigo, id_usuario_cliente_codigo, id_usuario_transportista_codigo, id_admin_codigo, proposito_codigo, codigo_hash_codigo, correo_destino_codigo, fecha_creacion_codigo, fecha_expiracion_codigo, fecha_uso_codigo, intentos_codigo) VALUES (5, NULL, NULL, 1, 'LOGIN_2FA', '$2b$12$hashcodigo000000000005', 'andrea.cabrera@plataformalog.do', '2026-11-24 12:00:00', '2026-11-24 12:10:00', '2026-11-24 12:01:00', 0);
INSERT INTO public.codigo_verificacion (id_codigo, id_usuario_cliente_codigo, id_usuario_transportista_codigo, id_admin_codigo, proposito_codigo, codigo_hash_codigo, correo_destino_codigo, fecha_creacion_codigo, fecha_expiracion_codigo, fecha_uso_codigo, intentos_codigo) VALUES (6, NULL, NULL, 2, 'LOGIN_2FA', '$2b$12$hashcodigo000000000006', 'manuel.ortiz@plataformalog.do', '2026-11-25 14:00:00', '2026-11-26 14:00:00', NULL, 0);


--
-- Data for Name: confirmacion_entrega; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.confirmacion_entrega (id_confirmacion_entrega, id_solicitud_confirmacion, recibido_por_confirmacion, bultos_completos_confirmacion, nota_confirmacion, fecha_confirmacion) VALUES (2, 2, 'Yaniris Polanco', true, 'Recibido en buen estado', '2026-10-08 12:55:00');
INSERT INTO public.confirmacion_entrega (id_confirmacion_entrega, id_solicitud_confirmacion, recibido_por_confirmacion, bultos_completos_confirmacion, nota_confirmacion, fecha_confirmacion) VALUES (3, 3, 'Manuel Tejada', false, 'Faltaron 2 sacos, se reportó incidencia', '2026-10-12 11:40:00');
INSERT INTO public.confirmacion_entrega (id_confirmacion_entrega, id_solicitud_confirmacion, recibido_por_confirmacion, bultos_completos_confirmacion, nota_confirmacion, fecha_confirmacion) VALUES (4, 4, 'Dra. Patricia Acosta', true, 'Cadena de frío verificada: 5 °C', '2026-10-15 13:25:00');
INSERT INTO public.confirmacion_entrega (id_confirmacion_entrega, id_solicitud_confirmacion, recibido_por_confirmacion, bultos_completos_confirmacion, nota_confirmacion, fecha_confirmacion) VALUES (1, 1, 'Luis Estévez (encargado de almacén)', true, 'Recibido completo, sin daños', '2026-10-05 13:45:00');
INSERT INTO public.confirmacion_entrega (id_confirmacion_entrega, id_solicitud_confirmacion, recibido_por_confirmacion, bultos_completos_confirmacion, nota_confirmacion, fecha_confirmacion) VALUES (5, 5, 'Ernesto Valdez', true, 'Recibido completo, sin daños', '2026-10-20 12:20:00');


--
-- Data for Name: factura; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.factura (num_factura, fecha_emision_factura, subtotal_factura, itbis_factura, total_factura, estado_factura, id_solicitud_factura) VALUES (1, '2026-10-05 16:00:00', 10850.00, 1953.00, 12803.00, 'PAGADA', 1);
INSERT INTO public.factura (num_factura, fecha_emision_factura, subtotal_factura, itbis_factura, total_factura, estado_factura, id_solicitud_factura) VALUES (2, '2026-10-08 16:00:00', 7800.00, 1404.00, 9204.00, 'PAGADA', 2);
INSERT INTO public.factura (num_factura, fecha_emision_factura, subtotal_factura, itbis_factura, total_factura, estado_factura, id_solicitud_factura) VALUES (3, '2026-10-12 16:00:00', 5250.00, 945.00, 6195.00, 'PAGADA', 3);
INSERT INTO public.factura (num_factura, fecha_emision_factura, subtotal_factura, itbis_factura, total_factura, estado_factura, id_solicitud_factura) VALUES (4, '2026-10-15 16:00:00', 3750.00, 675.00, 4425.00, 'PAGADA', 4);
INSERT INTO public.factura (num_factura, fecha_emision_factura, subtotal_factura, itbis_factura, total_factura, estado_factura, id_solicitud_factura) VALUES (6, '2026-11-29 04:51:15.618', 113.52, 20.43, 133.95, 'PAGADA', 9);
INSERT INTO public.factura (num_factura, fecha_emision_factura, subtotal_factura, itbis_factura, total_factura, estado_factura, id_solicitud_factura) VALUES (7, '2026-11-29 18:23:31.438', 188.98, 34.02, 223.00, 'PAGADA', 10);
INSERT INTO public.factura (num_factura, fecha_emision_factura, subtotal_factura, itbis_factura, total_factura, estado_factura, id_solicitud_factura) VALUES (5, '2026-10-20 16:00:00', 10000.00, 1800.00, 11800.00, 'PENDIENTE_PAGO', 5);


--
-- Data for Name: foto_entrega; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.foto_entrega (id_foto_entrega, id_confirmacion_foto, ruta_archivo_foto, tipo_foto, tamano_bytes_foto, fecha_subida_foto) VALUES (1, 1, '/entregas/2026/10/sol1_carga.jpg', 'CARGA', 845230, '2026-10-05 13:50:00');
INSERT INTO public.foto_entrega (id_foto_entrega, id_confirmacion_foto, ruta_archivo_foto, tipo_foto, tamano_bytes_foto, fecha_subida_foto) VALUES (2, 1, '/entregas/2026/10/sol1_firma.png', 'FIRMA', 120440, '2026-10-05 13:51:00');
INSERT INTO public.foto_entrega (id_foto_entrega, id_confirmacion_foto, ruta_archivo_foto, tipo_foto, tamano_bytes_foto, fecha_subida_foto) VALUES (3, 2, '/entregas/2026/10/sol2_carga.jpg', 'CARGA', 910115, '2026-10-08 13:00:00');
INSERT INTO public.foto_entrega (id_foto_entrega, id_confirmacion_foto, ruta_archivo_foto, tipo_foto, tamano_bytes_foto, fecha_subida_foto) VALUES (4, 3, '/entregas/2026/10/sol3_faltante.jpg', 'DANO', 765800, '2026-10-12 11:45:00');
INSERT INTO public.foto_entrega (id_foto_entrega, id_confirmacion_foto, ruta_archivo_foto, tipo_foto, tamano_bytes_foto, fecha_subida_foto) VALUES (5, 4, '/entregas/2026/10/sol4_termometro.jpg', 'CARGA', 532900, '2026-10-15 13:30:00');
INSERT INTO public.foto_entrega (id_foto_entrega, id_confirmacion_foto, ruta_archivo_foto, tipo_foto, tamano_bytes_foto, fecha_subida_foto) VALUES (6, 5, '/entregas/2026/10/sol5_firma.png', 'FIRMA', 118700, '2026-10-20 12:25:00');


--
-- Data for Name: tipo_incidencia; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (1, 'Retraso', 'La carga llegará después de la hora estimada');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (2, 'Avería del vehículo', 'Falla mecánica que impide continuar la ruta');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (3, 'Carga dañada', 'Bultos con daños visibles al momento de la entrega');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (4, 'Dirección incorrecta', 'La dirección de entrega no coincide o no existe');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (5, 'Destinatario ausente', 'No hay nadie para recibir la carga');
INSERT INTO public.tipo_incidencia (id_tipo_incidencia, nombre_tipo_incidencia, descripcion_tipo_incidencia) VALUES (6, 'Transportista no disponible', 'El transportista avisó que no puede hacer la ruta; hay que reasignarla');


--
-- Data for Name: incidencia; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.incidencia (id_incidencia, id_tipo_incidencia, id_solicitud_incidencia, id_admin_incidencia, detalle_incidencia, requiere_reasignacion_incidencia, latitud_incidencia, longitud_incidencia, fecha_reporte_incidencia, estado_incidencia, fecha_resolucion_incidencia, nota_resolucion_incidencia) VALUES (1, 1, 1, 1, 'Tapón en la Autopista Duarte a la altura de Bonao', false, 18.936000, -70.409000, '2026-10-05 12:10:00', 'RESUELTA', '2026-10-05 14:00:00', 'Retraso justificado por tráfico; sin penalización.');
INSERT INTO public.incidencia (id_incidencia, id_tipo_incidencia, id_solicitud_incidencia, id_admin_incidencia, detalle_incidencia, requiere_reasignacion_incidencia, latitud_incidencia, longitud_incidencia, fecha_reporte_incidencia, estado_incidencia, fecha_resolucion_incidencia, nota_resolucion_incidencia) VALUES (2, 3, 3, 2, 'Dos sacos rotos detectados en la entrega', false, 19.793000, -70.688000, '2026-10-12 11:45:00', 'RESUELTA', '2026-10-13 20:00:00', 'Se reembolsó al cliente el valor de los 2 sacos.');
INSERT INTO public.incidencia (id_incidencia, id_tipo_incidencia, id_solicitud_incidencia, id_admin_incidencia, detalle_incidencia, requiere_reasignacion_incidencia, latitud_incidencia, longitud_incidencia, fecha_reporte_incidencia, estado_incidencia, fecha_resolucion_incidencia, nota_resolucion_incidencia) VALUES (3, 2, 5, 1, 'Pinchazo de goma, cambio realizado en 25 minutos', false, 19.050000, -70.150000, '2026-10-20 11:00:00', 'RESUELTA', '2026-10-20 11:30:00', 'Neumático cambiado; la ruta continuó.');
INSERT INTO public.incidencia (id_incidencia, id_tipo_incidencia, id_solicitud_incidencia, id_admin_incidencia, detalle_incidencia, requiere_reasignacion_incidencia, latitud_incidencia, longitud_incidencia, fecha_reporte_incidencia, estado_incidencia, fecha_resolucion_incidencia, nota_resolucion_incidencia) VALUES (4, 4, 2, 3, 'Número de local incorrecto, se contactó al cliente', false, 18.428000, -68.970000, '2026-10-08 12:50:00', 'RESUELTA', '2026-10-08 13:10:00', 'Se confirmó la dirección con el cliente y se entregó.');
INSERT INTO public.incidencia (id_incidencia, id_tipo_incidencia, id_solicitud_incidencia, id_admin_incidencia, detalle_incidencia, requiere_reasignacion_incidencia, latitud_incidencia, longitud_incidencia, fecha_reporte_incidencia, estado_incidencia, fecha_resolucion_incidencia, nota_resolucion_incidencia) VALUES (6, 5, 4, 1, 'Primer intento sin receptor, se esperó 10 minutos', false, 18.461000, -69.308000, '2026-10-15 13:20:00', 'RESUELTA', '2026-10-15 13:30:00', 'El receptor llegó y se completó la entrega.');
INSERT INTO public.incidencia (id_incidencia, id_tipo_incidencia, id_solicitud_incidencia, id_admin_incidencia, detalle_incidencia, requiere_reasignacion_incidencia, latitud_incidencia, longitud_incidencia, fecha_reporte_incidencia, estado_incidencia, fecha_resolucion_incidencia, nota_resolucion_incidencia) VALUES (5, 2, 6, NULL, 'Vehículo L000102 con falla en frenos durante inspección', true, 18.512000, -69.874000, '2026-11-23 18:00:00', 'ABIERTA', NULL, NULL);


--
-- Data for Name: liquidacion; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.liquidacion (id_liquidacion, id_ruta_liquidacion, monto_bruto_liquidacion, comision_liquidacion, monto_neto_liquidacion, fecha_liquidacion, referencia_liquidacion, estado_liquidacion, id_transportista_liquidacion) VALUES (1, 1, 10850.00, 1085.00, 9765.00, '2026-10-10 14:00:00', 'SIM-TRF-1', 'PAGADA', 1);
INSERT INTO public.liquidacion (id_liquidacion, id_ruta_liquidacion, monto_bruto_liquidacion, comision_liquidacion, monto_neto_liquidacion, fecha_liquidacion, referencia_liquidacion, estado_liquidacion, id_transportista_liquidacion) VALUES (2, 2, 7800.00, 780.00, 7020.00, '2026-10-13 14:00:00', 'SIM-TRF-2', 'PAGADA', 2);
INSERT INTO public.liquidacion (id_liquidacion, id_ruta_liquidacion, monto_bruto_liquidacion, comision_liquidacion, monto_neto_liquidacion, fecha_liquidacion, referencia_liquidacion, estado_liquidacion, id_transportista_liquidacion) VALUES (3, 3, 5250.00, 525.00, 4725.00, '2026-10-17 14:00:00', 'SIM-TRF-3', 'PAGADA', 3);
INSERT INTO public.liquidacion (id_liquidacion, id_ruta_liquidacion, monto_bruto_liquidacion, comision_liquidacion, monto_neto_liquidacion, fecha_liquidacion, referencia_liquidacion, estado_liquidacion, id_transportista_liquidacion) VALUES (4, 4, 3750.00, 375.00, 3375.00, NULL, NULL, 'PENDIENTE', 4);
INSERT INTO public.liquidacion (id_liquidacion, id_ruta_liquidacion, monto_bruto_liquidacion, comision_liquidacion, monto_neto_liquidacion, fecha_liquidacion, referencia_liquidacion, estado_liquidacion, id_transportista_liquidacion) VALUES (5, 5, 10000.00, 1000.00, 9000.00, NULL, NULL, 'PENDIENTE', 5);


--
-- Data for Name: notificacion; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.notificacion (id_notificacion, id_solicitud_notificacion, tipo_notificacion, mensaje_notificacion, fecha_envio_notificacion, leida_notificacion) VALUES (1, 1, 'ASIGNACION', 'Su solicitud #1 fue asignada a la ruta #1', '2026-10-02 12:00:00', true);
INSERT INTO public.notificacion (id_notificacion, id_solicitud_notificacion, tipo_notificacion, mensaje_notificacion, fecha_envio_notificacion, leida_notificacion) VALUES (2, 1, 'ENTREGA', 'Su solicitud #1 fue entregada', '2026-10-05 13:50:00', true);
INSERT INTO public.notificacion (id_notificacion, id_solicitud_notificacion, tipo_notificacion, mensaje_notificacion, fecha_envio_notificacion, leida_notificacion) VALUES (3, 3, 'INCIDENCIA', 'Se reportó una incidencia en la solicitud #3', '2026-10-12 11:50:00', true);
INSERT INTO public.notificacion (id_notificacion, id_solicitud_notificacion, tipo_notificacion, mensaje_notificacion, fecha_envio_notificacion, leida_notificacion) VALUES (4, 4, 'ENTREGA', 'Su solicitud #4 fue entregada con cadena de frío OK', '2026-10-15 13:35:00', false);
INSERT INTO public.notificacion (id_notificacion, id_solicitud_notificacion, tipo_notificacion, mensaje_notificacion, fecha_envio_notificacion, leida_notificacion) VALUES (5, 6, 'ASIGNACION', 'Su solicitud #6 fue asignada a la ruta #6', '2026-11-22 14:00:00', false);
INSERT INTO public.notificacion (id_notificacion, id_solicitud_notificacion, tipo_notificacion, mensaje_notificacion, fecha_envio_notificacion, leida_notificacion) VALUES (6, 8, 'ASIGNACION', 'Su solicitud #8 fue asignada a la ruta #7', '2026-11-24 13:01:00', false);


--
-- Data for Name: pago; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.pago (id_pago, num_factura_pago, fecha_pago, monto_pago, metodo_pago, referencia_pago, estado_pago) VALUES (1, 1, '2026-10-07 14:15:00', 12803.00, 'VISA •••• 4242', 'TRF-BPD-880011', 'APROBADO');
INSERT INTO public.pago (id_pago, num_factura_pago, fecha_pago, monto_pago, metodo_pago, referencia_pago, estado_pago) VALUES (2, 2, '2026-10-09 19:40:00', 9204.00, 'VISA •••• 4242', 'TXN-4455-2201', 'APROBADO');
INSERT INTO public.pago (id_pago, num_factura_pago, fecha_pago, monto_pago, metodo_pago, referencia_pago, estado_pago) VALUES (4, 4, '2026-10-16 15:30:00', 4425.00, 'MASTERCARD •••• 5100', 'TXN-4455-2290', 'APROBADO');
INSERT INTO public.pago (id_pago, num_factura_pago, fecha_pago, monto_pago, metodo_pago, referencia_pago, estado_pago) VALUES (6, 6, '2026-11-29 04:51:15.666', 133.95, 'VISA •••• 4242', 'SIM-6-1795927875666', 'APROBADO');
INSERT INTO public.pago (id_pago, num_factura_pago, fecha_pago, monto_pago, metodo_pago, referencia_pago, estado_pago) VALUES (7, 7, '2026-11-29 18:23:31.478', 223.00, 'VISA •••• 0077', 'SIM-7-1795976611478', 'APROBADO');
INSERT INTO public.pago (id_pago, num_factura_pago, fecha_pago, monto_pago, metodo_pago, referencia_pago, estado_pago) VALUES (3, 3, '2026-10-14 13:05:00', 6195.00, 'VISA •••• 1881', 'TRF-BHD-771203', 'APROBADO');
INSERT INTO public.pago (id_pago, num_factura_pago, fecha_pago, monto_pago, metodo_pago, referencia_pago, estado_pago) VALUES (5, 5, '2026-10-22 20:00:00', 11800.00, 'VISA •••• 0077', 'TRF-BRS-660415', 'RECHAZADO');


--
-- Data for Name: parada; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (1, 'RECOGIDA', 0, '2026-10-05 10:00:00', '2026-10-05 10:10:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (1, 'ENTREGA', 1, '2026-10-05 13:30:00', '2026-10-05 13:45:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (2, 'RECOGIDA', 0, '2026-10-08 11:00:00', '2026-10-08 11:05:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (2, 'ENTREGA', 1, '2026-10-08 13:00:00', '2026-10-08 12:55:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (3, 'RECOGIDA', 0, '2026-10-12 09:30:00', '2026-10-12 09:40:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (3, 'ENTREGA', 1, '2026-10-12 11:00:00', '2026-10-12 11:40:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (4, 'RECOGIDA', 0, '2026-10-15 12:00:00', '2026-10-15 12:00:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (4, 'ENTREGA', 1, '2026-10-15 13:30:00', '2026-10-15 13:25:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (5, 'RECOGIDA', 0, '2026-10-20 10:00:00', '2026-10-20 10:15:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (5, 'ENTREGA', 1, '2026-10-20 12:30:00', '2026-10-20 12:20:00');
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (6, 'RECOGIDA', 0, NULL, NULL);
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (7, 'RECOGIDA', 1, NULL, NULL);
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (7, 'ENTREGA', 2, NULL, NULL);
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (6, 'ENTREGA', 3, NULL, NULL);
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (8, 'RECOGIDA', 0, NULL, NULL);
INSERT INTO public.parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES (8, 'ENTREGA', 1, NULL, NULL);


--
-- Data for Name: tarjeta; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.tarjeta (id_tarjeta, id_cliente_tarjeta, marca_tarjeta, ultimos4_tarjeta, mes_vencimiento_tarjeta, anio_vencimiento_tarjeta, titular_tarjeta, token_pasarela_tarjeta, es_predeterminada_tarjeta, fecha_registro_tarjeta) VALUES (1, 1, 'VISA', '4242', 8, 2029, 'María Rodríguez', 'tok_sim_seed_1', true, '2026-02-10 12:00:00');
INSERT INTO public.tarjeta (id_tarjeta, id_cliente_tarjeta, marca_tarjeta, ultimos4_tarjeta, mes_vencimiento_tarjeta, anio_vencimiento_tarjeta, titular_tarjeta, token_pasarela_tarjeta, es_predeterminada_tarjeta, fecha_registro_tarjeta) VALUES (2, 1, 'MASTERCARD', '4444', 3, 2028, 'María Rodríguez', 'tok_sim_seed_2', false, '2026-02-10 12:00:00');
INSERT INTO public.tarjeta (id_tarjeta, id_cliente_tarjeta, marca_tarjeta, ultimos4_tarjeta, mes_vencimiento_tarjeta, anio_vencimiento_tarjeta, titular_tarjeta, token_pasarela_tarjeta, es_predeterminada_tarjeta, fecha_registro_tarjeta) VALUES (3, 2, 'VISA', '1881', 11, 2028, 'José Peña', 'tok_sim_seed_3', true, '2026-02-10 12:00:00');
INSERT INTO public.tarjeta (id_tarjeta, id_cliente_tarjeta, marca_tarjeta, ultimos4_tarjeta, mes_vencimiento_tarjeta, anio_vencimiento_tarjeta, titular_tarjeta, token_pasarela_tarjeta, es_predeterminada_tarjeta, fecha_registro_tarjeta) VALUES (4, 3, 'MASTERCARD', '5100', 6, 2030, 'Laura Jiménez', 'tok_sim_seed_4', true, '2026-02-10 12:00:00');
INSERT INTO public.tarjeta (id_tarjeta, id_cliente_tarjeta, marca_tarjeta, ultimos4_tarjeta, mes_vencimiento_tarjeta, anio_vencimiento_tarjeta, titular_tarjeta, token_pasarela_tarjeta, es_predeterminada_tarjeta, fecha_registro_tarjeta) VALUES (5, 4, 'VISA', '0077', 1, 2029, 'Pedro Almonte', 'tok_sim_seed_5', true, '2026-02-10 12:00:00');
INSERT INTO public.tarjeta (id_tarjeta, id_cliente_tarjeta, marca_tarjeta, ultimos4_tarjeta, mes_vencimiento_tarjeta, anio_vencimiento_tarjeta, titular_tarjeta, token_pasarela_tarjeta, es_predeterminada_tarjeta, fecha_registro_tarjeta) VALUES (6, 5, 'AMEX', '0005', 9, 2028, 'Carmen Báez', 'tok_sim_seed_6', true, '2026-02-10 12:00:00');


--
-- Name: calificacion_id_calificacion_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.calificacion_id_calificacion_seq', 5, true);


--
-- Name: cliente_id_cliente_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.cliente_id_cliente_seq', 5, true);


--
-- Name: codigo_verificacion_id_codigo_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.codigo_verificacion_id_codigo_seq', 6, true);


--
-- Name: conductor_id_conductor_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.conductor_id_conductor_seq', 7, true);


--
-- Name: confirmacion_entrega_id_confirmacion_entrega_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.confirmacion_entrega_id_confirmacion_entrega_seq', 5, true);


--
-- Name: factura_num_factura_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.factura_num_factura_seq', 7, true);


--
-- Name: foto_entrega_id_foto_entrega_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.foto_entrega_id_foto_entrega_seq', 6, true);


--
-- Name: incidencia_id_incidencia_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.incidencia_id_incidencia_seq', 6, true);


--
-- Name: liquidacion_id_liquidacion_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.liquidacion_id_liquidacion_seq', 5, true);


--
-- Name: notificacion_id_notificacion_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.notificacion_id_notificacion_seq', 6, true);


--
-- Name: pago_id_pago_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.pago_id_pago_seq', 7, true);


--
-- Name: ruta_id_ruta_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.ruta_id_ruta_seq', 9, true);


--
-- Name: solicitud_id_solicitud_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.solicitud_id_solicitud_seq', 10, true);


--
-- Name: sucursal_id_sucursal_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.sucursal_id_sucursal_seq', 6, true);


--
-- Name: tarjeta_id_tarjeta_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.tarjeta_id_tarjeta_seq', 6, true);


--
-- Name: tipo_incidencia_id_tipo_incidencia_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.tipo_incidencia_id_tipo_incidencia_seq', 6, true);


--
-- Name: tipo_usuario_id_tipo_usuario_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.tipo_usuario_id_tipo_usuario_seq', 5, true);


--
-- Name: transportista_id_transportista_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.transportista_id_transportista_seq', 6, true);


--
-- Name: usuario_admin_id_admin_sistema_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.usuario_admin_id_admin_sistema_seq', 5, true);


--
-- Name: usuario_cliente_id_usuario_cliente_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.usuario_cliente_id_usuario_cliente_seq', 10, true);


--
-- Name: usuario_conductor_id_usuario_transportista_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.usuario_conductor_id_usuario_transportista_seq', 13, true);


--
-- PostgreSQL database dump complete
--


