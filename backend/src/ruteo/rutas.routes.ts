import type { Ruta } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { rutasVisibles } from "../core/alcance.js";
import type { UsuarioSesion } from "../core/auth/sesion.js";
import { conductorDelTransportista, licenciaVencida } from "../core/camiones/conductores.service.js";
import { conductorFueraDeServicio } from "../core/camiones/indisponibilidad.service.js";
import { EstadoRuta, rutaVigente } from "../core/estados.js";
import { requireAuth } from "../http/autenticacion.js";
import { AppError } from "../http/errores.js";
import { limitar } from "../http/limite.js";
import { diaLocal, esquemaFecha, fechaLocal } from "../lib/fechas.js";
import { serializar } from "../lib/serializar.js";
import { horaLocal, pad4 } from "../notificaciones/notificaciones.service.js";
import { dejarAviso } from "../notificaciones/transportista.service.js";
import { cuentaDe, registrarEvento } from "../lib/registro.js";
import { recuperarAtraso } from "./atrasos.service.js";
import { listarRutas, rutasDTO, type RutaDTO } from "./rutas.consultas.js";
import { esquemaRechazo, rechazarRuta } from "./rechazo.service.js";
import { esquemaPosicion, guardarPosicion, posicionDeRuta } from "./seguimiento.js";
import { documentar } from "../http/docs.js";

export const rutasRouter = Router();

const entero = z.coerce.number().int().positive();
const consulta = z.object({ fecha: esquemaFecha.optional() });
const cambio = z.object({ conductorId: entero });
const iniciadas: string[] = [EstadoRuta.EN_CURSO, EstadoRuta.COMPLETADA];

async function avisarCambioConductor(ruta: Ruta, conductorId: number): Promise<void> {
  const codigo = `R-${pad4(ruta.id)}`;
  await dejarAviso({ conductorId: ruta.conductorId }, { tipo: "RUTA_QUITADA", asunto: `Ya no tienes la ruta ${codigo}`, rutaId: ruta.id });
  await dejarAviso({ conductorId }, { tipo: "RUTA_ASIGNADA", asunto: `Te asignaron la ruta ${codigo}: sale el ${fechaLocal(ruta.fechaSalida)} a las ${horaLocal(ruta.fechaSalida)}`, rutaId: ruta.id });
}

async function reasignarConductor(u: UsuarioSesion, rutaId: number, conductorId: number): Promise<RutaDTO> {
  const ruta = await prisma.ruta.findFirst({ where: { AND: [{ id: rutaId }, rutasVisibles(u)] } });
  if (!ruta) throw new AppError(404, "Ruta no encontrada");
  if (!(await conductorDelTransportista(conductorId, u.transportistaId ?? -1))) throw new AppError(404, "Conductor no encontrado");
  if (iniciadas.includes(ruta.estado)) throw new AppError(409, "La ruta ya está en curso o completada");
  const ocupado = await prisma.ruta.count({ where: { conductorId, id: { not: rutaId }, fechaSalida: diaLocal(ruta.fechaSalida), ...rutaVigente } });
  if (ocupado > 0) throw new AppError(409, "El conductor ya tiene otra ruta ese día");
  if (await conductorFueraDeServicio(conductorId, ruta.fechaSalida)) throw new AppError(409, "El conductor no está disponible ese día");
  if (await licenciaVencida(conductorId, ruta.fechaSalida)) throw new AppError(409, "La licencia del conductor estará vencida ese día");
  const actualizada = await prisma.ruta.update({ where: { id: rutaId }, data: { conductorId } });
  if (ruta.conductorId !== conductorId) await avisarCambioConductor(ruta, conductorId);
  return (await rutasDTO([actualizada]))[0];
}

rutasRouter.get("/", requireAuth("ADMIN_TRANSPORTISTA", "CONDUCTOR", "ADMIN_PLATAFORMA"), async (req, res) => {
  const rutas = await listarRutas(rutasVisibles(req.usuario), consulta.parse(req.query).fecha);
  if (req.usuario.rol === "CONDUCTOR") {
    for (const r of rutas) {
      delete r.costoPorKm;
      delete r.costoTotal;
      delete r.netoEstimado;
    }
  }
  res.json(rutas);
});

rutasRouter.patch("/:id", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  const { id } = z.object({ id: entero }).parse(req.params);
  const { conductorId } = cambio.parse(req.body);
  res.json(await serializar(() => reasignarConductor(req.usuario, id, conductorId))); // no se cruza con una indisponibilidad nueva
});

/** El conductor inicia su ruta cerrada (PROGRAMADA → EN_CURSO). Repetirlo no falla; confirmar una recogida también la inicia. */
async function iniciarRuta(u: UsuarioSesion, rutaId: number): Promise<void> {
  const propia = { id: rutaId, conductorId: u.conductorId ?? -1 };
  const { count } = await prisma.ruta.updateMany({ where: { ...propia, estado: EstadoRuta.PROGRAMADA }, data: { estado: EstadoRuta.EN_CURSO } });
  if (count === 1) return recuperarAtraso(rutaId, new Date());
  const ruta = await prisma.ruta.findFirst({ where: propia, select: { estado: true } });
  if (!ruta) throw new AppError(404, "Ruta no encontrada");
  if (ruta.estado !== EstadoRuta.EN_CURSO) throw new AppError(409, "La ruta no está lista para iniciar");
}

// RF-05.8: «No puedo hacer esta ruta».
rutasRouter.post("/:id/rechazo", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  const { id } = z.object({ id: entero }).parse(req.params);
  await rechazarRuta(req.usuario, { rutaId: id, motivo: esquemaRechazo.parse(req.body).motivo });
  res.status(204).end();
});

rutasRouter.post("/:id/iniciar", requireAuth("CONDUCTOR"), async (req, res) => {
  const { id } = z.object({ id: entero }).parse(req.params);
  await iniciarRuta(req.usuario, id);
  registrarEvento("ruta_iniciada", { cuenta: cuentaDe(req.usuario), ruta: id });
  res.status(204).end();
});

// El teléfono envía cada 10 s (6 por minuto): 8 deja margen para reintentos sin permitir abuso.
const envios = limitar({ nombre: "posicion", max: 8, ventanaMs: 60_000, mensaje: "Demasiados envíos de ubicación", clave: (req) => `conductor:${req.usuario.conductorId ?? -1}` });

rutasRouter.put("/:id/posicion", requireAuth("CONDUCTOR"), envios, async (req, res) => {
  const { id } = z.object({ id: entero }).parse(req.params);
  await guardarPosicion(req.usuario, id, esquemaPosicion.parse(req.body));
  res.status(204).end();
});

rutasRouter.get("/:id/posicion", requireAuth("ADMIN_TRANSPORTISTA", "ADMIN_PLATAFORMA"), async (req, res) => {
  res.json(await posicionDeRuta(req.usuario, z.object({ id: entero }).parse(req.params).id));
});

documentar(rutasRouter, {
  "PATCH /:id": cambio,
  "POST /:id/rechazo": esquemaRechazo,
  "PUT /:id/posicion": esquemaPosicion,
});
