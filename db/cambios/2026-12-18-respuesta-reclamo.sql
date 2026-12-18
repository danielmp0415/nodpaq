-- RF-02.11: el transportista responde los reclamos de sus rutas. Idempotente.
ALTER TABLE reclamo ADD COLUMN IF NOT EXISTS respuesta_transportista_reclamo VARCHAR(500) NULL;
ALTER TABLE reclamo ADD COLUMN IF NOT EXISTS fecha_respuesta_reclamo TIMESTAMP NULL;
