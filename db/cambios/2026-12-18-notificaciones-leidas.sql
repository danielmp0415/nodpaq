-- Campana de notificaciones (Tarea 7): hasta cuándo leyó cada usuario de cliente. Idempotente.
ALTER TABLE usuario_cliente ADD COLUMN IF NOT EXISTS notificaciones_leidas_hasta TIMESTAMP NULL;
