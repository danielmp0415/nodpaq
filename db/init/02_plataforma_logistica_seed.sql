-- =====================================================================
-- Plataforma Digital de Optimización Logística
-- Datos semilla (PostgreSQL) para el modelo 3FN
-- Docker lo ejecuta después de 01_plataforma_logistica_3FN.sql al crear la BD.
-- Para regenerarlo con los datos actuales: ./scripts/db-exportar.sh
-- Los TIMESTAMP están en UTC (hora de Santo Domingo + 4 h): Prisma los lee como UTC, así 10:00 aquí es 06:00 en la app.
-- =====================================================================

BEGIN;

-- Limpia los datos existentes y reinicia los contadores de IDs
TRUNCATE TABLE
    codigo_verificacion, incidencia, liquidacion, pago, factura,
    notificacion, calificacion, foto_entrega, confirmacion_entrega, parada, solicitud,
    ruta, usuario_admin, usuario_conductor, usuario_cliente, vehiculo,
    conductor, transportista, sucursal, cliente, tipo_incidencia, tipo_usuario
RESTART IDENTITY CASCADE;

-- ---------------------------------------------------------------------
-- Catálogos
-- ---------------------------------------------------------------------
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
(5, 'Destinatario ausente','No hay nadie para recibir la carga');

-- ---------------------------------------------------------------------
-- Clientes y sucursales
-- ---------------------------------------------------------------------
INSERT INTO cliente (id_cliente, razon_social_cliente, nombre_comercial_cliente, rnc_cliente, nombre_contacto_cliente, correo_cliente) VALUES
(1, 'Distribuidora Caribe SRL',        'DistriCaribe',      '130456781', 'María Rodríguez', 'contacto@districaribe.do'),
(2, 'Agroindustrial del Cibao SA',     'AgroCibao',         '101234567', 'José Peña',       'logistica@agrocibao.do'),
(3, 'Farmacéutica Quisqueya SRL',      'FarmaQuisqueya',    '131789456', 'Laura Jiménez',   'despachos@farmaquisqueya.do'),
(4, 'Ferretería Nacional EIRL',        'FerreNacional',     '132654987', 'Pedro Almonte',   'ventas@ferrenacional.do'),
(5, 'Textiles del Este SRL',           'TexEste',           '130987654', 'Carmen Báez',     'operaciones@texeste.do');

INSERT INTO sucursal (id_sucursal, id_cliente_sucursal, nombre_sucursal, provincia_sucursal, municipio_sucursal, direccion_recogida_sucursal, latitud_sucursal, longitud_sucursal, es_principal_sucursal, estado_sucursal, fecha_creacion_sucursal) VALUES
(1, 1, 'Sede Central',      'Santo Domingo',          'Santo Domingo Este', 'Av. San Vicente de Paúl #45',        18.495000, -69.857000, TRUE,  'ACTIVA', '2026-01-10 13:00'),
(2, 1, 'Almacén Herrera',   'Santo Domingo',          'Santo Domingo Oeste','Av. Isabel Aguiar #120, Herrera',    18.473000, -69.968000, FALSE, 'ACTIVA', '2026-02-15 14:30'),
(3, 2, 'Planta Santiago',   'Santiago',               'Santiago de los Caballeros','Autopista Duarte Km 3',     19.451000, -70.697000, TRUE,  'ACTIVA', '2026-01-20 12:00'),
(4, 3, 'Centro Logístico',  'Distrito Nacional',      'Distrito Nacional',  'Av. John F. Kennedy #88',            18.488000, -69.931000, TRUE,  'ACTIVA', '2026-01-25 15:00'),
(5, 4, 'Tienda Principal',  'La Vega',                'Concepción de La Vega','Calle Duvergé #12',              19.222000, -70.529000, TRUE,  'ACTIVA', '2026-02-01 13:15'),
(6, 5, 'Planta La Romana',  'La Romana',              'La Romana',          'Zona Franca La Romana, Nave 7',      18.427000, -68.972000, TRUE,  'ACTIVA', '2026-02-05 11:45');

-- ---------------------------------------------------------------------
-- Transportistas, conductores y vehículos
-- ---------------------------------------------------------------------
INSERT INTO transportista (id_transportista, razon_social_transportista, rnc_transportista, nombre_contacto_transportista, correo_transportista, provincia_transportista, direccion_transportista, calificacion_transportista, cuenta_bancaria_transportista, estado_transportista, fecha_registro_transportista) VALUES
(1, 'Transportes Duarte SRL',       '130111222', 'Ramón Duarte',    'info@transduarte.do',     'Santo Domingo', 'Av. Charles de Gaulle #300',  4.80, '9601234567', 'APROBADO', '2026-01-05 12:00'),
(2, 'Carga Express del Sur SRL',    '130222333', 'Ana Castillo',    'ops@cargaexpress.do',     'San Cristóbal', 'Carretera Sánchez Km 18',     4.55, '9602345678', 'APROBADO', '2026-01-08 13:00'),
(3, 'Fletes del Norte SA',          '130333444', 'Luis Taveras',    'fletes@delnorte.do',      'Santiago',      'Av. Circunvalación #55',      4.70, '9603456789', 'APROBADO', '2026-01-12 14:00'),
(4, 'Logística Oriental EIRL',      '130444555', 'Rosa Mejía',      'contacto@logoriental.do', 'San Pedro de Macorís', 'Av. Independencia #20', 4.30, '9604567890', 'APROBADO', '2026-01-18 15:00'),
(5, 'TransVega SRL',                '130555666', 'Miguel Fernández','admin@transvega.do',      'La Vega',       'Autopista Duarte Km 1',       4.90, '9605678901', 'APROBADO', '2026-01-22 16:00'),
(6, 'Transportes del Cibao SRL',    '131900124', 'Julio Almonte',   'contacto@transcibao.do',  'Santiago',      'Av. Juan Pablo Duarte #210',  NULL, NULL,         'PENDIENTE', '2026-11-20 20:30');

INSERT INTO conductor (id_conductor, id_transportista_conductor, nombre_conductor, cedula_conductor, fecha_nacimiento_conductor, licencia_conducir_conductor) VALUES
(1, 1, 'Juan Pérez',        '001-1234567-1', '1985-03-14', 'LIC-C-100201'),
(2, 1, 'Carlos Guzmán',     '001-2345678-2', '1990-07-22', 'LIC-C-100202'),
(3, 2, 'Héctor Santana',    '002-3456789-3', '1982-11-05', 'LIC-C-100203'),
(4, 3, 'Félix Rosario',     '031-4567890-4', '1988-01-30', 'LIC-C-100204'),
(5, 4, 'Wilson Batista',    '023-5678901-5', '1979-09-18', 'LIC-C-100205'),
(6, 5, 'Rafael Núñez',      '047-6789012-6', '1993-05-09', 'LIC-C-100206'),
(7, 6, 'Edwin Tavárez',     '031-7890123-7', '1991-02-17', 'LIC-C-100207');

INSERT INTO vehiculo (placa_vehiculo, id_transportista_vehiculo, alto_vehiculo, ancho_vehiculo, profundidad_vehiculo, capacidad_peso_kg_vehiculo, capacidad_volumen_m3_vehiculo, poliza_seguro_vehiculo, vencimiento_poliza_vehiculo, costo_km_vehiculo) VALUES
('L000101', 1, 2.60, 2.40, 7.20, 10000.00, 44.93, 'POL-SEG-0001', '2027-03-31', 70.00),
('L000102', 1, 2.20, 2.10, 5.00,  5000.00, 23.10, 'POL-SEG-0002', '2027-05-31', 55.00),
('L000202', 2, 2.50, 2.30, 6.00,  8000.00, 34.50, 'POL-SEG-0003', '2027-01-31', 65.00),
('L000303', 3, 2.60, 2.40, 8.00, 12000.00, 49.92, 'POL-SEG-0004', '2027-06-30', 75.00),
('L000404', 4, 2.10, 2.00, 4.50,  3500.00, 18.90, 'POL-SEG-0005', '2026-12-31', 50.00),
('L000505', 5, 2.60, 2.45, 9.00, 15000.00, 57.33, 'POL-SEG-0006', '2027-08-31', 80.00),
('L331204', 6, 2.20, 2.10, 5.20,  5000.00, 24.00, 'POL-SEG-0007', '2027-09-30', 62.00),
('L331877', 6, 2.40, 2.30, 5.80,  8000.00, 32.00, 'POL-SEG-0008', '2027-09-30', 78.00);

-- ---------------------------------------------------------------------
-- Usuarios  (clave_* = hash bcrypt de ejemplo, NO usar en producción)
-- ---------------------------------------------------------------------
INSERT INTO usuario_cliente (id_usuario_cliente, id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario, nombre_usuario_cliente, correo_usuario_cliente, telefono_cliente, usuario_cliente, clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente) VALUES
(1, 1, 2, 1,    'María Rodríguez', 'maria.rodriguez@districaribe.do', '809-555-0101', 'mrodriguez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE),
(2, 1, 3, 2,    'Kelvin Sosa',     'kelvin.sosa@districaribe.do',     '809-555-0102', 'ksosa',      '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE),
(3, 2, 2, 3,    'José Peña',       'jose.pena@agrocibao.do',          '809-555-0103', 'jpena',      '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', TRUE),
(4, 3, 2, 4,    'Laura Jiménez',   'laura.jimenez@farmaquisqueya.do', '809-555-0104', 'ljimenez',   '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', TRUE),
(5, 4, 3, 5,    'Pedro Almonte',   'pedro.almonte@ferrenacional.do',  '829-555-0105', 'palmonte',   '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE),
(6, 5, 2, 6,    'Carmen Báez',     'carmen.baez@texeste.do',          '849-555-0106', 'cbaez',      '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE);

INSERT INTO usuario_conductor (id_usuario_transportista, id_transportista_usuario, id_tipo_usuario_transportista, nombre_usuario_transportista, correo_usuario_transportista, telefono_transportista, usuario_transportista, clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista, id_conductor_transportista) VALUES
(1, 1, 4, 'Ramón Duarte',     'ramon.duarte@transduarte.do',  '809-555-0201', 'rduarte',   '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE, NULL),
(2, 1, 5, 'Juan Pérez',       'juan.perez@transduarte.do',    '809-555-0202', 'jperez',    '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE, 1),
(3, 1, 5, 'Carlos Guzmán',    'carlos.guzman@transduarte.do', '809-555-0203', 'cguzman',   '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE, 2),
(4, 2, 5, 'Héctor Santana',   'hector.santana@cargaexpress.do','829-555-0204','hsantana',  '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE, 3),
(5, 3, 5, 'Félix Rosario',    'felix.rosario@delnorte.do',    '809-555-0205', 'frosario',  '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', TRUE,  4),
(6, 4, 5, 'Wilson Batista',   'wilson.batista@logoriental.do','849-555-0206', 'wbatista',  '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE, 5),
(7, 5, 5, 'Rafael Núñez',     'rafael.nunez@transvega.do',    '809-555-0207', 'rnunez',    '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE, 6),
(8, 6, 4, 'Julio Almonte',    'julio.almonte@transcibao.do',  '809-555-0311', 'jalmonte',  '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE, NULL),
(9, 6, 5, 'Edwin Tavárez',    'edwin.tavarez@transcibao.do',  '809-555-0312', 'etavarez',  '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO', FALSE, 7);

INSERT INTO usuario_admin (id_admin_sistema, id_tipo_usuario_admin_sistema, nombre_admin_sistema, correo_admin_sistema, telefono_admin_sistema, usuario_admin_sistema, clave_admin_sistema, estado_admin_sistema, fecha_registro_admin_sistema, dos_pasos_activo_admin_sistema) VALUES
(1, 1, 'Andrea Cabrera',  'andrea.cabrera@plataformalog.do', '809-555-0301', 'acabrera', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO',   '2026-01-01 12:00', FALSE),
(2, 1, 'Manuel Ortiz',    'manuel.ortiz@plataformalog.do',   '809-555-0302', 'mortiz',   '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO',   '2026-01-01 12:30', TRUE),
(3, 1, 'Paola Vásquez',   'paola.vasquez@plataformalog.do',  '829-555-0303', 'pvasquez', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO',   '2026-01-15 13:00', TRUE),
(4, 1, 'Diego Herrera',   'diego.herrera@plataformalog.do',  '849-555-0304', 'dherrera', '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'ACTIVO',   '2026-03-01 14:00', FALSE),
(5, 1, 'Sofía Marte',     'sofia.marte@plataformalog.do',    '809-555-0305', 'smarte',   '$2a$10$QgkpLd/eegXO04T4j7XAD.CyGVgLgULkuJXGILDERVCOqhpJiSirC', 'INACTIVO', '2026-04-10 15:00', FALSE);

-- ---------------------------------------------------------------------
-- Rutas (vehículo y conductor del mismo transportista)
-- ---------------------------------------------------------------------
INSERT INTO ruta (id_ruta, placa_vehiculo_ruta, id_conductor_ruta, origen_provincia_ruta, destino_provincia_ruta, fecha_salida_ruta, fecha_llegada_estimada_ruta, fecha_llegada_real_ruta, peso_ocupado_kg_ruta, volumen_ocupado_m3_ruta, tarifa_kg_ruta, tarifa_m3_ruta, distancia_km_ruta, costo_total_ruta, estado_ruta) VALUES
(1, 'L000101', 1, 'Santo Domingo', 'Santiago',             '2026-10-05 10:00', '2026-10-05 13:30', '2026-10-05 13:45', 4000.00, 18.00, 2.71, 602.78, 155.00, 10850.00, 'COMPLETADA'),
(2, 'L000202', 3, 'Santo Domingo', 'La Romana',            '2026-10-08 11:00', '2026-10-08 13:00', '2026-10-08 12:55', 3400.00, 15.00, 2.29, 520.00, 120.00, 7800.00, 'COMPLETADA'),
(3, 'L000303', 4, 'Santiago',      'Puerto Plata',         '2026-10-12 09:30', '2026-10-12 11:00', '2026-10-12 11:40', 5000.00, 20.00, 1.05, 262.50,  70.00, 5250.00, 'COMPLETADA'),
(4, 'L000404', 5, 'Santo Domingo', 'San Pedro de Macorís', '2026-10-15 12:00', '2026-10-15 13:30', '2026-10-15 13:25', 2400.00, 10.00, 1.56, 375.00,  75.00, 3750.00, 'COMPLETADA'),
(5, 'L000505', 6, 'La Vega',       'Santo Domingo',        '2026-10-20 10:00', '2026-10-20 12:30', '2026-10-20 12:20', 3680.00, 16.00, 2.72, 625.00, 125.00, 10000.00, 'COMPLETADA'),
(6, 'L000102', 2, 'Santo Domingo', 'Santiago',             '2026-12-02 10:00', '2026-12-02 13:30', NULL,              2300.00, 11.00, 3.71, 775.00, 155.00, 8525.00, 'ABIERTA'),
(7, 'L000303', 4, 'Santiago',      'Santo Domingo',        '2026-12-05 11:00', '2026-12-05 14:30', NULL,              2200.00,  9.00, 5.28, 1291.67, 155.00, 11625.00, 'ABIERTA');

-- ---------------------------------------------------------------------
-- Solicitudes (1-5 entregadas, 6-7 asignadas a ruta futura, 8 pendiente)
-- ---------------------------------------------------------------------
INSERT INTO solicitud (id_solicitud, origen_provincia_solicitud, id_usuario_cliente_solicitud, origen_direccion_solicitud, id_ruta_solicitud, fecha_creacion_solicitud, origen_latitud_solicitud, origen_longitud_solicitud, destino_provincia_solicitud, destino_direccion_solicitud, destino_latitud_solicitud, destino_longitud_solicitud, fecha_recogida_solicitud, fecha_entrega_requerida_solicitud, descripcion_carga_solicitud, tipo_mercancia_solicitud, peso_kg_solicitud, volumen_m3_solicitud, cantidad_bultos_solicitud, valor_declarado_solicitud, requiere_refrigeracion_solicitud, instrucciones_especiales_solicitud, distancia_compartida_km_solicitud, precio_cotizado_solicitud, precio_individual_solicitud, estado_solicitud) VALUES
(1, 'Santo Domingo', 1, 'Av. San Vicente de Paúl #45',     1,    '2026-10-01 14:00', 18.495000, -69.857000, 'Santiago',             'Av. 27 de Febrero #210, Santiago',    19.457000, -70.689000, '2026-10-05', '2026-10-06', 'Cajas de productos de consumo masivo', 'Consumo masivo', 4000.00, 18.00, 120,  350000.00, FALSE, 'Entregar por puerta lateral',      155.00, 10850.00, 10850.00, 'ENTREGADO'),
(2, 'Santo Domingo', 2, 'Av. Isabel Aguiar #120, Herrera', 2,    '2026-10-03 18:20', 18.473000, -69.968000, 'La Romana',            'Calle Duarte #15, La Romana',         18.428000, -68.970000, '2026-10-08', '2026-10-08', 'Electrodomésticos pequeños',           'Electrónica',    3400.00, 15.00,  60,  780000.00, FALSE, 'Frágil, no apilar',                120.00, 7800.00, 7800.00, 'ENTREGADO'),
(3, 'Santiago',      3, 'Autopista Duarte Km 3',           3,    '2026-10-07 13:10', 19.451000, -70.697000, 'Puerto Plata',         'Av. Luis Ginebra #40, Puerto Plata',  19.793000, -70.688000, '2026-10-12', '2026-10-13', 'Sacos de arroz y habichuelas',         'Agrícola',       5000.00, 20.00, 200,  210000.00, FALSE, NULL,                              70.00, 5250.00, 5250.00, 'ENTREGADO'),
(4, 'Distrito Nacional', 4, 'Av. John F. Kennedy #88',     4,    '2026-10-10 20:45', 18.488000, -69.931000, 'San Pedro de Macorís', 'Calle Sánchez #7, San Pedro',         18.461000, -69.308000, '2026-10-15', '2026-10-15', 'Medicamentos refrigerados',            'Farmacéutico',   2400.00, 10.00,  80, 1250000.00, TRUE,  'Mantener entre 2 °C y 8 °C',        75.00, 3750.00, 3750.00, 'ENTREGADO'),
(5, 'La Vega',       5, 'Calle Duvergé #12',               5,    '2026-10-14 12:30', 19.222000, -70.529000, 'Santo Domingo',        'Av. Máximo Gómez #150, Santo Domingo',18.480000, -69.910000, '2026-10-20', '2026-10-21', 'Varillas y materiales de ferretería', 'Construcción',   3680.00, 16.00,  45,  420000.00, FALSE, 'Requiere montacargas en destino',  125.00, 10000.00, 10000.00, 'ENTREGADO'),
(6, 'Santo Domingo', 1, 'Av. San Vicente de Paúl #45',     6,    '2026-11-20 15:00', 18.495000, -69.857000, 'Santiago',             'Calle del Sol #80, Santiago',         19.450000, -70.694000, '2026-12-02', '2026-12-03', 'Bebidas embotelladas',                 'Consumo masivo', 1500.00,  7.00,  90,  150000.00, FALSE, NULL,                              155.00, 5753.45, 8525.00, 'ASIGNADO'),
(7, 'Santo Domingo', 6, 'Zona Franca Las Américas, Nave 3',6,    '2026-11-21 19:30', 18.450000, -69.670000, 'Santiago',             'Zona Franca Santiago, Nave 12',       19.470000, -70.710000, '2026-12-02', '2026-12-03', 'Rollos de tela',                       'Textil',          800.00,  4.00,  30,   95000.00, FALSE, 'Proteger de la humedad',           140.00, 2771.55, 7700.00, 'ASIGNADO'),
(8, 'Santiago',      3, 'Autopista Duarte Km 3',           7,    '2026-11-24 13:00', 19.451000, -70.697000, 'Santo Domingo',        'Mercado Nuevo, Av. Duarte',           18.500000, -69.905000, '2026-12-05', '2026-12-06', 'Plátanos y vegetales',                 'Agrícola',       2200.00,  9.00, 150,   60000.00, FALSE, 'Entregar antes de las 6:00 a. m.', 155.00, 11625.00, 11625.00, 'ASIGNADO');

INSERT INTO parada (id_solicitud_parada, tipo_parada, orden_parada, hora_estimada_parada, hora_real_parada) VALUES
(1, 'RECOGIDA', 0, '2026-10-05 10:00', '2026-10-05 10:10'),
(1, 'ENTREGA',  1, '2026-10-05 13:30', '2026-10-05 13:45'),
(2, 'RECOGIDA', 0, '2026-10-08 11:00', '2026-10-08 11:05'),
(2, 'ENTREGA',  1, '2026-10-08 13:00', '2026-10-08 12:55'),
(3, 'RECOGIDA', 0, '2026-10-12 09:30', '2026-10-12 09:40'),
(3, 'ENTREGA',  1, '2026-10-12 11:00', '2026-10-12 11:40'),
(4, 'RECOGIDA', 0, '2026-10-15 12:00', '2026-10-15 12:00'),
(4, 'ENTREGA',  1, '2026-10-15 13:30', '2026-10-15 13:25'),
(5, 'RECOGIDA', 0, '2026-10-20 10:00', '2026-10-20 10:15'),
(5, 'ENTREGA',  1, '2026-10-20 12:30', '2026-10-20 12:20'),
(6, 'RECOGIDA', 0, NULL, NULL),
(7, 'RECOGIDA', 1, NULL, NULL),
(7, 'ENTREGA',  2, NULL, NULL),
(6, 'ENTREGA',  3, NULL, NULL),
(8, 'RECOGIDA', 0, NULL, NULL),
(8, 'ENTREGA',  1, NULL, NULL);

-- ---------------------------------------------------------------------
-- Entregas y notificaciones
-- ---------------------------------------------------------------------
INSERT INTO confirmacion_entrega (id_confirmacion_entrega, id_solicitud_confirmacion, recibido_por_confirmacion, bultos_completos_confirmacion, nota_confirmacion, fecha_confirmacion) VALUES
(1, 1, 'Luis Estévez (encargado de almacén)', TRUE,  NULL, '2026-10-05 13:45'),
(2, 2, 'Yaniris Polanco',                     TRUE,  'Recibido en buen estado', '2026-10-08 12:55'),
(3, 3, 'Manuel Tejada',                       FALSE, 'Faltaron 2 sacos, se reportó incidencia', '2026-10-12 11:40'),
(4, 4, 'Dra. Patricia Acosta',                TRUE,  'Cadena de frío verificada: 5 °C', '2026-10-15 13:25'),
(5, 5, 'Ernesto Valdez',                      TRUE,  NULL, '2026-10-20 12:20');

INSERT INTO foto_entrega (id_foto_entrega, id_confirmacion_foto, ruta_archivo_foto, tipo_foto, tamano_bytes_foto, fecha_subida_foto) VALUES
(1, 1, '/entregas/2026/10/sol1_carga.jpg',      'CARGA',  845230, '2026-10-05 13:50'),
(2, 1, '/entregas/2026/10/sol1_firma.png',      'FIRMA',  120440, '2026-10-05 13:51'),
(3, 2, '/entregas/2026/10/sol2_carga.jpg',      'CARGA',  910115, '2026-10-08 13:00'),
(4, 3, '/entregas/2026/10/sol3_faltante.jpg',   'DANO',   765800, '2026-10-12 11:45'),
(5, 4, '/entregas/2026/10/sol4_termometro.jpg', 'CARGA',  532900, '2026-10-15 13:30'),
(6, 5, '/entregas/2026/10/sol5_firma.png',      'FIRMA',  118700, '2026-10-20 12:25');

INSERT INTO notificacion (id_notificacion, id_solicitud_notificacion, tipo_notificacion, mensaje_notificacion, fecha_envio_notificacion, leida_notificacion) VALUES
(1, 1, 'ASIGNACION', 'Su solicitud #1 fue asignada a la ruta #1',              '2026-10-02 12:00', TRUE),
(2, 1, 'ENTREGA',    'Su solicitud #1 fue entregada',                          '2026-10-05 13:50', TRUE),
(3, 3, 'INCIDENCIA', 'Se reportó una incidencia en la solicitud #3',          '2026-10-12 11:50', TRUE),
(4, 4, 'ENTREGA',    'Su solicitud #4 fue entregada con cadena de frío OK',   '2026-10-15 13:35', FALSE),
(5, 6, 'ASIGNACION', 'Su solicitud #6 fue asignada a la ruta #6',              '2026-11-22 14:00', FALSE),
(6, 8, 'ASIGNACION', 'Su solicitud #8 fue asignada a la ruta #7',              '2026-11-24 13:01', FALSE);

-- ---------------------------------------------------------------------
-- Facturas (ITBIS 18 %), pagos y liquidaciones (comisión 10 %)
-- ---------------------------------------------------------------------
INSERT INTO factura (num_factura, fecha_emision_factura, subtotal_factura, itbis_factura, total_factura, estado_factura, id_solicitud_factura) VALUES
(1, '2026-10-05 16:00', 10850.00, 1953.00, 12803.00, 'PAGADA', 1),
(2, '2026-10-08 16:00', 7800.00, 1404.00, 9204.00, 'PAGADA', 2),
(3, '2026-10-12 16:00', 5250.00, 945.00, 6195.00, 'PAGADA', 3),
(4, '2026-10-15 16:00', 3750.00, 675.00, 4425.00, 'PAGADA', 4),
(5, '2026-10-20 16:00', 10000.00, 1800.00, 11800.00, 'PENDIENTE', 5);

INSERT INTO pago (id_pago, num_factura_pago, fecha_pago, monto_pago, metodo_pago, referencia_pago, estado_pago) VALUES
(1, 1, '2026-10-07 14:15', 12803.00, 'TRANSFERENCIA', 'TRF-BPD-880011', 'APROBADO'),
(2, 2, '2026-10-09 19:40', 9204.00, 'TARJETA',       'TXN-4455-2201',  'APROBADO'),
(3, 3, '2026-10-14 13:05', 6195.00, 'TRANSFERENCIA', 'TRF-BHD-771203', 'APROBADO'),
(4, 4, '2026-10-16 15:30',  4425.00, 'TARJETA',       'TXN-4455-2290',  'APROBADO'),
(5, 5, '2026-10-22 20:00', 11800.00, 'TRANSFERENCIA', 'TRF-BRS-660415', 'EN_PROCESO');

INSERT INTO liquidacion (id_liquidacion, id_ruta_liquidacion, monto_bruto_liquidacion, comision_liquidacion, monto_neto_liquidacion, fecha_liquidacion, estado_liquidacion, id_transportista_liquidacion) VALUES
(1, 1, 10850.00, 1085.00, 9765.00, '2026-10-10 14:00', 'PAGADA',    1),
(2, 2, 7800.00, 780.00, 7020.00, '2026-10-13 14:00', 'PAGADA',    2),
(3, 3, 5250.00, 525.00, 4725.00, '2026-10-17 14:00', 'PAGADA',    3),
(4, 4, 3750.00, 375.00, 3375.00, '2026-10-20 14:00', 'PAGADA',    4),
(5, 5, 10000.00, 1000.00, 9000.00, NULL,               'PENDIENTE', 5);

-- ---------------------------------------------------------------------
-- Incidencias y códigos de verificación
-- ---------------------------------------------------------------------
INSERT INTO incidencia (id_incidencia, id_tipo_incidencia, id_solicitud_incidencia, id_admin_incidencia, detalle_incidencia, requiere_reasignacion_incidencia, latitud_incidencia, longitud_incidencia, fecha_reporte_incidencia, estado_incidencia, fecha_resolucion_incidencia, nota_resolucion_incidencia) VALUES
(1, 1, 1,    1,    'Tapón en la Autopista Duarte a la altura de Bonao',           FALSE, 18.936000, -70.409000, '2026-10-05 12:10', 'RESUELTA', '2026-10-05 14:00', 'Retraso justificado por tráfico; sin penalización.'),
(2, 3, 3,    2,    'Dos sacos rotos detectados en la entrega',                    FALSE, 19.793000, -70.688000, '2026-10-12 11:45', 'RESUELTA', '2026-10-13 20:00', 'Se reembolsó al cliente el valor de los 2 sacos.'),
(3, 2, 5,    1,    'Pinchazo de goma, cambio realizado en 25 minutos',           FALSE, 19.050000, -70.150000, '2026-10-20 11:00', 'RESUELTA', '2026-10-20 11:30', 'Neumático cambiado; la ruta continuó.'),
(4, 4, 2,    3,    'Número de local incorrecto, se contactó al cliente',          FALSE, 18.428000, -68.970000, '2026-10-08 12:50', 'RESUELTA', '2026-10-08 13:10', 'Se confirmó la dirección con el cliente y se entregó.'),
(5, 2, 6,    NULL, 'Vehículo L000102 con falla en frenos durante inspección',     TRUE,  NULL,      NULL,       '2026-11-23 18:00', 'ABIERTA', NULL, NULL),
(6, 5, 4,    1,    'Primer intento sin receptor, se esperó 10 minutos',           FALSE, 18.461000, -69.308000, '2026-10-15 13:20', 'RESUELTA', '2026-10-15 13:30', 'El receptor llegó y se completó la entrega.');

INSERT INTO codigo_verificacion (id_codigo, id_usuario_cliente_codigo, id_usuario_transportista_codigo, id_admin_codigo, proposito_codigo, codigo_hash_codigo, correo_destino_codigo, fecha_creacion_codigo, fecha_expiracion_codigo, fecha_uso_codigo) VALUES
(1, 1,    NULL, NULL, 'LOGIN_2FA',      '$2b$12$hashcodigo000000000001', 'maria.rodriguez@districaribe.do', '2026-11-20 12:00', '2026-11-20 12:10', '2026-11-20 12:02'),
(2, 3,    NULL, NULL, 'LOGIN_2FA',      '$2b$12$hashcodigo000000000002', 'jose.pena@agrocibao.do',          '2026-11-21 13:00', '2026-11-21 13:10', '2026-11-21 13:03'),
(3, NULL, 1,    NULL, 'LOGIN_2FA',      '$2b$12$hashcodigo000000000003', 'ramon.duarte@transduarte.do',     '2026-11-22 11:30', '2026-11-22 11:40', '2026-11-22 11:31'),
(4, NULL, 5,    NULL, 'RECUPERAR_CLAVE','$2b$12$hashcodigo000000000004', 'felix.rosario@delnorte.do',       '2026-11-23 22:00', '2026-11-23 22:30', NULL),
(5, NULL, NULL, 1,    'LOGIN_2FA',      '$2b$12$hashcodigo000000000005', 'andrea.cabrera@plataformalog.do', '2026-11-24 12:00', '2026-11-24 12:10', '2026-11-24 12:01'),
(6, NULL, NULL, 2,    'LOGIN_2FA','$2b$12$hashcodigo000000000006','manuel.ortiz@plataformalog.do',   '2026-11-25 14:00', '2026-11-26 14:00', NULL);

-- ---------------------------------------------------------------------
-- Ajusta las secuencias de identidad para que los próximos INSERT
-- sin ID continúen después de los datos semilla
-- ---------------------------------------------------------------------
SELECT setval(pg_get_serial_sequence('tipo_usuario',         'id_tipo_usuario'),          (SELECT MAX(id_tipo_usuario)          FROM tipo_usuario));
SELECT setval(pg_get_serial_sequence('tipo_incidencia',      'id_tipo_incidencia'),       (SELECT MAX(id_tipo_incidencia)       FROM tipo_incidencia));
SELECT setval(pg_get_serial_sequence('cliente',              'id_cliente'),               (SELECT MAX(id_cliente)               FROM cliente));
SELECT setval(pg_get_serial_sequence('sucursal',             'id_sucursal'),              (SELECT MAX(id_sucursal)              FROM sucursal));
SELECT setval(pg_get_serial_sequence('transportista',        'id_transportista'),         (SELECT MAX(id_transportista)         FROM transportista));
SELECT setval(pg_get_serial_sequence('conductor',            'id_conductor'),             (SELECT MAX(id_conductor)             FROM conductor));
SELECT setval(pg_get_serial_sequence('usuario_cliente',      'id_usuario_cliente'),       (SELECT MAX(id_usuario_cliente)       FROM usuario_cliente));
SELECT setval(pg_get_serial_sequence('usuario_conductor',    'id_usuario_transportista'), (SELECT MAX(id_usuario_transportista) FROM usuario_conductor));
SELECT setval(pg_get_serial_sequence('usuario_admin',        'id_admin_sistema'),         (SELECT MAX(id_admin_sistema)         FROM usuario_admin));
SELECT setval(pg_get_serial_sequence('ruta',                 'id_ruta'),                  (SELECT MAX(id_ruta)                  FROM ruta));
SELECT setval(pg_get_serial_sequence('solicitud',            'id_solicitud'),             (SELECT MAX(id_solicitud)             FROM solicitud));
SELECT setval(pg_get_serial_sequence('confirmacion_entrega', 'id_confirmacion_entrega'),  (SELECT MAX(id_confirmacion_entrega)  FROM confirmacion_entrega));
SELECT setval(pg_get_serial_sequence('foto_entrega',         'id_foto_entrega'),          (SELECT MAX(id_foto_entrega)          FROM foto_entrega));
SELECT setval(pg_get_serial_sequence('notificacion',         'id_notificacion'),          (SELECT MAX(id_notificacion)          FROM notificacion));
SELECT setval(pg_get_serial_sequence('factura',              'num_factura'),              (SELECT MAX(num_factura)              FROM factura));
SELECT setval(pg_get_serial_sequence('pago',                 'id_pago'),                  (SELECT MAX(id_pago)                  FROM pago));
SELECT setval(pg_get_serial_sequence('liquidacion',          'id_liquidacion'),           (SELECT MAX(id_liquidacion)           FROM liquidacion));
SELECT setval(pg_get_serial_sequence('incidencia',           'id_incidencia'),            (SELECT MAX(id_incidencia)            FROM incidencia));
SELECT setval(pg_get_serial_sequence('codigo_verificacion',  'id_codigo'),                (SELECT MAX(id_codigo)                FROM codigo_verificacion));

COMMIT;
