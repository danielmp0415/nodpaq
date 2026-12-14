-- =====================================================================
-- Alta de usuarios por SQL (Cliente Operador, conductor y admin de plataforma).
-- Plantilla: copia este archivo, cambia los valores marcados con CAMBIAR
-- y bórrale los bloques que no necesites.
--
--   docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/crear-usuario.sql
--
-- La clave 'ClaveTemporal1' es un ejemplo: CAMBIAR por otra, y quien reciba la
-- cuenta debe cambiarla en su primer ingreso. No subas a git este archivo con
-- datos ni claves reales.
-- Los ids se generan solos (nunca se escriben). Todo corre en una sola
-- transacción: si algo falla, no se crea nada.
-- Tipos (tipo_usuario): 1 Administrador, 3 Cliente Operador, 5 Conductor.
-- =====================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

BEGIN;

-- 1) Cliente Operador de una empresa y sucursal existentes.
--    CAMBIAR: id_cliente_usuario (empresa), id_sucursal_usuario (debe ser de esa
--    empresa), nombre, correo y usuario (únicos en toda la tabla y en minúscula: con ellos se entra).
INSERT INTO usuario_cliente (
    id_cliente_usuario, id_tipo_usuario_cliente, id_sucursal_usuario,
    nombre_usuario_cliente, correo_usuario_cliente, usuario_cliente,
    clave_cliente, estado_usuario_cliente, dos_pasos_activo_usuario_cliente
) VALUES (
    1, 3, 2,
    'Ana Ejemplo', 'ana.ejemplo@ejemplo.do', 'aejemplo',
    crypt('ClaveTemporal1', gen_salt('bf', 10)), 'ACTIVO', FALSE
);

-- 2) Conductor: primero la persona (conductor) y luego su usuario, enlazado con
--    id_conductor_transportista. CAMBIAR: transportista (id), nombre, cédula
--    (única), licencia, correo y usuario.
WITH nuevo AS (
    INSERT INTO conductor (id_transportista_conductor, nombre_conductor, cedula_conductor, licencia_conducir_conductor)
    VALUES (1, 'Luis Ejemplo', '001-0000000-0', 'LIC-C-000000')
    RETURNING id_conductor, id_transportista_conductor
)
INSERT INTO usuario_conductor (
    id_transportista_usuario, id_tipo_usuario_transportista,
    nombre_usuario_transportista, correo_usuario_transportista, usuario_transportista,
    clave_transportista, estado_usuario_transportista, dos_pasos_activo_usuario_transportista,
    id_conductor_transportista
)
SELECT
    id_transportista_conductor, 5,
    'Luis Ejemplo', 'luis.ejemplo@ejemplo.do', 'lejemplo',
    crypt('ClaveTemporal1', gen_salt('bf', 10)), 'ACTIVO', FALSE,
    id_conductor
FROM nuevo;

-- 3) Admin de plataforma. CAMBIAR: nombre, correo y usuario.
INSERT INTO usuario_admin (
    id_tipo_usuario_admin_sistema, nombre_admin_sistema, correo_admin_sistema, usuario_admin_sistema,
    clave_admin_sistema, estado_admin_sistema, dos_pasos_activo_admin_sistema
) VALUES (
    1, 'Eva Ejemplo', 'eva.ejemplo@ejemplo.do', 'eejemplo',
    crypt('ClaveTemporal1', gen_salt('bf', 10)), 'ACTIVO', FALSE
);

COMMIT;
