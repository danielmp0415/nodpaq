import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { rutasVisibles } from "../core/alcance.js";
import type { UsuarioSesion } from "../core/auth/sesion.js";
import { conductorDelTransportista } from "../core/camiones/conductores.service.js";
import { EstadoRuta, rutaVigente } from "../core/estados.js";
import { requireAuth } from "../http/autenticacion.js";
import { AppError } from "../http/errores.js";
import { diaLocal, esquemaFecha } from "../lib/fechas.js";
import { listarRutas, rutasDTO, type RutaDTO } from "./rutas.consultas.js";

export const rutasRouter = Router();

const entero = z.coerce.number().int().positive();
const consulta = z.object({ fecha: esquemaFecha.optional() });
const cambio = z.object({ conductorId: entero });
const iniciadas: string[] = [EstadoRuta.EN_CURSO, EstadoRuta.COMPLETADA];

async function reasignarConductor(u: UsuarioSesion, rutaId: number, conductorId: number): Promise<RutaDTO> {
  const ruta = await prisma.ruta.findFirst({ where: { AND: [{ id: rutaId }, rutasVisibles(u)] } });
  if (!ruta) throw new AppError(404, "Ruta no encontrada");
  if (!(await conductorDelTransportista(conductorId, u.transportistaId ?? -1))) throw new AppError(404, "Conductor no encontrado");
  if (iniciadas.includes(ruta.estado)) throw new AppError(409, "La ruta ya está en curso o completada");
  const ocupado = await prisma.ruta.count({ where: { conductorId, id: { not: rutaId }, fechaSalida: diaLocal(ruta.fechaSalida), ...rutaVigente } });
  if (ocupado > 0) throw new AppError(409, "El conductor ya tiene otra ruta ese día");
  const actualizada = await prisma.ruta.update({ where: { id: rutaId }, data: { conductorId } });
  return (await rutasDTO([actualizada]))[0];
}

rutasRouter.get("/", requireAuth("ADMIN_TRANSPORTISTA", "CONDUCTOR", "ADMIN_PLATAFORMA"), async (req, res) => {
  const rutas = await listarRutas(rutasVisibles(req.usuario), consulta.parse(req.query).fecha);
  if (req.usuario.rol === "CONDUCTOR") {
    for (const r of rutas) {
      delete r.costoPorKm;
      delete r.costoTotal;
    }
  }
  res.json(rutas);
});

rutasRouter.patch("/:id", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  const { id } = z.object({ id: entero }).parse(req.params);
  res.json(await reasignarConductor(req.usuario, id, cambio.parse(req.body).conductorId));
});
