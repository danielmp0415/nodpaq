-- Logo de la empresa (Tarea 11). Idempotente.
ALTER TABLE cliente ADD COLUMN IF NOT EXISTS logo_cliente VARCHAR(60) NULL;
