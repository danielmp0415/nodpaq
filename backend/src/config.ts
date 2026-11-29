import { z } from "zod";

const esquema = z.object({
  PORT: z.coerce.number().default(3000),
  JWT_SECRET: z.string().min(1),
  CODIGO_ENTREGA_SECRET: z.string().min(1),
  FRONTEND_URL: z.string().default("http://localhost:5173"),
  GOOGLE_MAPS_API_KEY: z.string().default(""),
  UPLOADS_DIR: z.string().default("/app/uploads"),
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().default(2525),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  MAIL_FROM: z.string().default("no-reply@carga-compartida.local"),
  MAX_DESVIO_KM: z.coerce.number().default(30),
  UMBRAL_CIERRE_CAPACIDAD: z.coerce.number().default(0.9),
  HORA_CORTE: z.coerce.number().default(18),
  HORA_SALIDA: z.coerce.number().default(7),
  MINUTOS_POR_PARADA: z.coerce.number().default(20),
  MINUTOS_TRASBORDO: z.coerce.number().default(60),
  FACTOR_VOLUMETRICO: z.coerce.number().positive().default(250),
  ITBIS: z.coerce.number().min(0).max(1).default(0.18),
});

export function cargarConfig(env: NodeJS.ProcessEnv) {
  const e = esquema.parse(env);
  return {
    port: e.PORT,
    jwtSecret: e.JWT_SECRET,
    codigoEntregaSecret: e.CODIGO_ENTREGA_SECRET,
    frontendUrl: e.FRONTEND_URL,
    googleMapsApiKey: e.GOOGLE_MAPS_API_KEY,
    uploadsDir: e.UPLOADS_DIR,
    itbis: e.ITBIS,
    smtp: { host: e.SMTP_HOST, port: e.SMTP_PORT, user: e.SMTP_USER, pass: e.SMTP_PASS, from: e.MAIL_FROM },
    ruteo: {
      maxDesvioKm: e.MAX_DESVIO_KM,
      umbralCierreCapacidad: e.UMBRAL_CIERRE_CAPACIDAD,
      horaCorte: e.HORA_CORTE,
      horaSalida: e.HORA_SALIDA,
      minutosPorParada: e.MINUTOS_POR_PARADA,
      minutosTrasbordo: e.MINUTOS_TRASBORDO,
      factorVolumetrico: e.FACTOR_VOLUMETRICO,
    },
  };
}

export const config = cargarConfig(process.env);
