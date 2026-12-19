-- Vencimiento de la licencia del conductor (RF-05.9). El del seguro ya existía: vehiculo.vencimiento_poliza_vehiculo. Idempotente.
ALTER TABLE conductor ADD COLUMN IF NOT EXISTS vencimiento_licencia_conductor DATE NULL;
