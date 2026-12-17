-- Quién recibe el pedido: nombre, teléfono y correo opcional. NULL en los pedidos anteriores.
-- Idempotente: el script de producción aplica db/cambios/ en cada arranque. Mantener igual a 01_plataforma_logistica_3FN.sql.
ALTER TABLE solicitud ADD COLUMN IF NOT EXISTS destinatario_nombre_solicitud   VARCHAR(100) NULL;
ALTER TABLE solicitud ADD COLUMN IF NOT EXISTS destinatario_telefono_solicitud VARCHAR(20)  NULL;
ALTER TABLE solicitud ADD COLUMN IF NOT EXISTS destinatario_correo_solicitud   VARCHAR(120) NULL;
ALTER TABLE solicitud ADD COLUMN IF NOT EXISTS seguimiento_hash_solicitud      CHAR(64)     NULL UNIQUE;
