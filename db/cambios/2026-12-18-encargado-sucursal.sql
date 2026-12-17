-- Encargado de la sucursal (Tarea 10). Idempotente.
ALTER TABLE sucursal ADD COLUMN IF NOT EXISTS id_encargado_sucursal INT NULL;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sucursal_encargado') THEN
        ALTER TABLE sucursal ADD CONSTRAINT fk_sucursal_encargado
            FOREIGN KEY (id_encargado_sucursal) REFERENCES usuario_cliente (id_usuario_cliente);
    END IF;
END $$;
