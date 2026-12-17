import express, { type Express, type RequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { authRouter } from "./core/auth/auth.routes.js";
import { perfilRouter } from "./core/perfil/perfil.routes.js";
import { tarjetasRouter } from "./pagos/tarjetas.routes.js";
import { cobrosRouter } from "./pagos/cobros.routes.js";
import { liquidacionesRouter } from "./pagos/liquidaciones.routes.js";
import { sucursalesRouter } from "./core/sucursales/sucursales.routes.js";
import { camionesRouter } from "./core/camiones/camiones.routes.js";
import { conductoresRouter } from "./core/camiones/conductores.routes.js";
import { operadoresRouter } from "./core/usuarios/operadores.routes.js";
import { pedidosRouter } from "./core/pedidos/pedidos.routes.js";
import { panelRouter } from "./core/panel/panel.routes.js";
import { publicoRouter } from "./core/publico/publico.routes.js";
import { reclamosRouter } from "./core/reclamos/reclamos.routes.js";
import { manejadorErrores } from "./http/errores.js";
import { registrarPeticiones } from "./http/peticiones.js";
import { erroresNavegadorRouter } from "./http/erroresNavegador.js";
import { rechazarNulos } from "./http/validacion.js";
import { adminRouter } from "./admin.routes.js";
import { transportistasAdminRouter } from "./admin/transportistas.routes.js";
import { empresasAdminRouter } from "./admin/empresas.routes.js";
import { rutasRouter } from "./ruteo/rutas.routes.js";
import { calificacionesRouter } from "./core/calificaciones/calificaciones.routes.js";
import { incidenciasRouter, tiposIncidenciaRouter } from "./ruteo/incidencias.routes.js";
import { registrarError } from "./lib/registro.js";


const salud: RequestHandler = async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    registrarError("Health check failed:", error);
    res.status(503).json({ status: "error", database: "unreachable" });
  }
};

// Lo que va antes de las rutas: proxy, registro, headers de seguridad, CORS y los parsers del cuerpo.
function base(app: Express): void {
  // Un solo salto de confianza: nginx, que fija la IP del cliente (frontend/nginx.conf). Más saltos dejarían falsearla.
  app.set("trust proxy", 1);
  app.use(registrarPeticiones);
  app.use(helmet()); // headers de seguridad (nosniff, HSTS, frameguard, sin X-Powered-By)
  app.use(cors({ origin: config.frontendUrl, credentials: true }));
  app.use("/errores-cliente", erroresNavegadorRouter); // antes del parser general: el suyo acepta como mucho 8 KB
  app.use(express.json({ reviver: rechazarNulos })); // 100 KB: la foto de entrega va aparte, como archivo (multer en su ruta)
}

export function createApp(): Express {
  const app = express();
  base(app);

  app.get("/health", salud);

  app.use("/auth", authRouter);
  app.use("/perfil", perfilRouter);
  app.use("/tarjetas", tarjetasRouter);
  app.use("/liquidaciones", liquidacionesRouter);
  app.use("/cobros", cobrosRouter);
  app.use("/sucursales", sucursalesRouter);
  app.use("/camiones", camionesRouter);
  app.use("/conductores", conductoresRouter);
  app.use("/operadores", operadoresRouter);
  app.use("/pedidos", pedidosRouter);
  app.use("/panel", panelRouter);
  app.use("/publico", publicoRouter);
  app.use("/rutas", rutasRouter);
  app.use("/incidencias", incidenciasRouter);
  app.use("/calificaciones", calificacionesRouter);
  app.use("/reclamos", reclamosRouter);
  app.use("/tipos-incidencia", tiposIncidenciaRouter);
  app.use("/admin/transportistas", transportistasAdminRouter);
  app.use("/admin/empresas", empresasAdminRouter);
  if (process.env.NODE_ENV !== "production") app.use("/admin", adminRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "Ruta no encontrada" });
  });
  app.use(manejadorErrores);
  return app;
}
