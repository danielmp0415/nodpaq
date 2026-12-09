-- Límites de peticiones en la base de datos (antes en memoria: se reiniciaban con cada despliegue).
-- Idempotente: el script de producción aplica db/cambios/ en cada arranque. Mantener igual a 01_plataforma_logistica_3FN.sql.
CREATE TABLE IF NOT EXISTS limite_peticion (
    clave_limite  VARCHAR(200) PRIMARY KEY,   -- "<limitador>:<ip, correo o empresa>"
    cuenta_limite INTEGER      NOT NULL,
    desde_limite  TIMESTAMP(3) NOT NULL       -- inicio de la ventana vigente
);
