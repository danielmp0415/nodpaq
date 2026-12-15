-- Último intento fallido de transferir una liquidación (cuándo y por qué). Se limpia al pagarla.
-- Idempotente: el script de producción aplica db/cambios/ en cada arranque. Mantener igual a 01_plataforma_logistica_3FN.sql.
ALTER TABLE liquidacion ADD COLUMN IF NOT EXISTS fecha_fallo_liquidacion  TIMESTAMP    NULL;
ALTER TABLE liquidacion ADD COLUMN IF NOT EXISTS motivo_fallo_liquidacion VARCHAR(120) NULL;
