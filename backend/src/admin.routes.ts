import { Router } from "express";
import { z } from "zod";
import { AppError } from "./http/errores.js";
import { ejecutarJobs } from "./jobs.js";

// Solo para la demo (se monta fuera de producción): permite simular "el día anterior" sin esperar al reloj.
export const adminRouter = Router();

const cuerpo = z.object({ ahora: z.string().datetime({ offset: true }).optional() });

adminRouter.post("/jobs/ejecutar", async (req, res) => {
  const datos = cuerpo.safeParse(req.body ?? {});
  if (!datos.success) throw new AppError(400, "ahora debe ser una fecha ISO válida");
  res.json(await ejecutarJobs(datos.data.ahora ? new Date(datos.data.ahora) : undefined));
});
