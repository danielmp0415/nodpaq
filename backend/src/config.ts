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
  HORA_MIN_SALIDA: z.coerce.number().int().min(0).max(23).default(6),
  HORA_FIN_RUTA: z.coerce.number().int().min(1).max(24).default(22),
  JORNADA_INICIO: z.coerce.number().int().min(0).max(23).default(9),
  JORNADA_FIN: z.coerce.number().int().min(1).max(24).default(17),
  MINUTOS_POR_PARADA: z.coerce.number().default(20),
  MINUTOS_TRASBORDO: z.coerce.number().default(60),
  MINUTOS_ATRASO_RUTA: z.coerce.number().default(60), // una PROGRAMADA que sigue sin salir este tiempo después está atrasada
  FACTOR_VOLUMETRICO: z.coerce.number().positive().default(250),
  ITBIS: z.coerce.number().min(0).max(1).default(0.18),
  COMISION_PLATAFORMA: z.coerce.number().min(0).max(1).default(0.1),
  NODE_ENV: z.string().default("development"),
  // Las pruebas e2e lo apagan: mueven el reloj con POST /admin/jobs/ejecutar y un tick real cambiaría sus datos a mitad de un caso.
  JOBS_AUTOMATICOS: z.enum(["si", "no"]).default("si"),
}).superRefine((e, ctx) => {
  if (e.NODE_ENV !== "production") return;
  for (const clave of ["JWT_SECRET", "CODIGO_ENTREGA_SECRET"] as const) {
    if (e[clave].length < 32) ctx.addIssue({ code: "custom", path: [clave], message: `${clave} debe tener al menos 32 caracteres en producción` });
  }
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
    comision: e.COMISION_PLATAFORMA,
    alertasCorreo: e.NODE_ENV === "production", // errores graves por correo a los admins de plataforma
    jobsAutomaticos: e.JOBS_AUTOMATICOS === "si",
    simulaciones: e.NODE_ENV !== "production", // «Simular fallo» del pago, solo para la demo
    smtp: { host: e.SMTP_HOST, port: e.SMTP_PORT, user: e.SMTP_USER, pass: e.SMTP_PASS, from: e.MAIL_FROM },
    ruteo: {
      maxDesvioKm: e.MAX_DESVIO_KM,
      umbralCierreCapacidad: e.UMBRAL_CIERRE_CAPACIDAD,
      horaCorte: e.HORA_CORTE,
      horaMinSalida: e.HORA_MIN_SALIDA,
      horaFinRuta: e.HORA_FIN_RUTA,
      jornadaInicio: e.JORNADA_INICIO,
      jornadaFin: e.JORNADA_FIN,
      minutosPorParada: e.MINUTOS_POR_PARADA,
      minutosTrasbordo: e.MINUTOS_TRASBORDO,
      minutosAtrasoRuta: e.MINUTOS_ATRASO_RUTA,
      factorVolumetrico: e.FACTOR_VOLUMETRICO,
    },
  };
}

export const config = cargarConfig(process.env);
