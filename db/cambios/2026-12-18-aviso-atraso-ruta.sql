-- Aviso de ruta que no salió a tiempo (RF-05.6). Idempotente.
ALTER TABLE ruta ADD COLUMN IF NOT EXISTS aviso_atraso_ruta TIMESTAMP NULL;
