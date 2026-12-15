-- Última ubicación conocida del camión (seguimiento sencillo, RF nuevo). Se borra al terminar la ruta: sin historial.
-- Idempotente: el script de producción aplica db/cambios/ en cada arranque. Mantener igual a 01_plataforma_logistica_3FN.sql.
CREATE TABLE IF NOT EXISTS posicion_ruta (
    id_ruta_posicion    INTEGER      PRIMARY KEY,   -- una fila por ruta: cada envío la reemplaza
    latitud_posicion    DECIMAL(9,6) NOT NULL,
    longitud_posicion   DECIMAL(9,6) NOT NULL,
    fecha_posicion      TIMESTAMP(3) NOT NULL,      -- cuándo la tomó el teléfono del conductor
    CONSTRAINT fk_posicion_ruta FOREIGN KEY (id_ruta_posicion) REFERENCES ruta (id_ruta) ON DELETE CASCADE
);
