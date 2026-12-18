-- Entrega fallida y devolución al origen (RF-07.6). Idempotente.
CREATE TABLE IF NOT EXISTS intento_entrega (
    id_solicitud_intento          INT          PRIMARY KEY,   -- Solicitud 1 : 0..1
    motivo_intento                VARCHAR(20)  NOT NULL,      -- AUSENTE, RECHAZADO, DIRECCION u OTRO
    nota_intento                  VARCHAR(255) NULL,
    foto_intento                  VARCHAR(255) NULL,          -- nombre del archivo en el volumen de fotos
    fecha_intento                 TIMESTAMP    NOT NULL,
    recibido_devolucion_intento   VARCHAR(100) NULL,
    fecha_devolucion_intento      TIMESTAMP    NULL,
    CONSTRAINT fk_intento_solicitud
        FOREIGN KEY (id_solicitud_intento) REFERENCES solicitud (id_solicitud)
);
