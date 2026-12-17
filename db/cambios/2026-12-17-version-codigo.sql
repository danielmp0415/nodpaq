-- Al cambiar quién recibe (RF-02.10) el código de entrega cambia: entra en su HMAC. 0 = el código de siempre.
-- Idempotente. Mantener igual a 01_plataforma_logistica_3FN.sql.
ALTER TABLE solicitud ADD COLUMN IF NOT EXISTS version_codigo_solicitud SMALLINT NOT NULL DEFAULT 0;
