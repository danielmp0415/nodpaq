-- Ilustración y color que el transportista elige para cada camión (Flota).
-- Idempotente: el script de producción aplica db/cambios/ en cada arranque. Mantener igual a 01_plataforma_logistica_3FN.sql.
ALTER TABLE vehiculo ADD COLUMN IF NOT EXISTS modelo_vehiculo VARCHAR(10) NOT NULL DEFAULT 'carga';
ALTER TABLE vehiculo ADD COLUMN IF NOT EXISTS color_vehiculo  CHAR(7)     NOT NULL DEFAULT '#FDBC22';
