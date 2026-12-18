-- Evidencia al recoger (RF-07.7). Idempotente.
CREATE TABLE IF NOT EXISTS confirmacion_recogida (
    id_solicitud_recogida       INT          PRIMARY KEY,   -- Solicitud 1 : 0..1
    bultos_recogida             INT          NOT NULL,
    nota_recogida               VARCHAR(255) NULL,          -- obligatoria si los bultos no coinciden con los del pedido
    foto_recogida               VARCHAR(255) NULL,          -- nombre del archivo en el volumen de fotos
    fecha_recogida_confirmada   TIMESTAMP    NOT NULL,
    CONSTRAINT fk_recogida_solicitud
        FOREIGN KEY (id_solicitud_recogida) REFERENCES solicitud (id_solicitud)
);

