-- NCF de crédito fiscal B01 en cada factura (secuencia simulada). Idempotente. Mantener igual a 01_plataforma_logistica_3FN.sql.
ALTER TABLE factura ADD COLUMN IF NOT EXISTS ncf_factura VARCHAR(13) NULL;
DO $$ BEGIN
  ALTER TABLE factura ADD CONSTRAINT factura_ncf_factura_key UNIQUE (ncf_factura);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL;
END $$;
CREATE TABLE IF NOT EXISTS secuencia_ncf (
    tipo       VARCHAR(3) PRIMARY KEY,
    siguiente  INT        NOT NULL,
    hasta      INT        NOT NULL,
    vence      DATE       NOT NULL
);
INSERT INTO secuencia_ncf (tipo, siguiente, hasta, vence) VALUES ('B01', 1, 99999999, '2027-12-31') ON CONFLICT (tipo) DO NOTHING;
