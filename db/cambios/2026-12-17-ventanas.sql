-- Ventana de entrega del pedido (RF-03.7): opcional; los pedidos anteriores quedan sin ella.
-- Idempotente: el script de producción aplica db/cambios/ en cada arranque. Mantener igual a 01_plataforma_logistica_3FN.sql.
ALTER TABLE solicitud ADD COLUMN IF NOT EXISTS entrega_inicio_solicitud TIMESTAMP NULL;
ALTER TABLE solicitud ADD COLUMN IF NOT EXISTS entrega_fin_solicitud    TIMESTAMP NULL;
