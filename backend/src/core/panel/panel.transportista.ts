import type { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
import { fechaLocal } from "../../lib/fechas.js";
import { claveMes, porMes, rangoDeMes, rangoDeMeses, ultimos12 } from "../../lib/meses.js";
import { round2 } from "../../ruteo/pricing.js";
import { listarRutas, ocupacionMedia, ocupacionPorMes, yaSalieron, type RutaDTO } from "../../ruteo/rutas.consultas.js";
import { rutasVisibles } from "../alcance.js";
import type { UsuarioSesion } from "../auth/sesion.js";
import { conductorHabilitado } from "../camiones/conductores.service.js";
import { noDisponiblesHoy } from "../camiones/indisponibilidad.service.js";
import { estadoDocumento, resumirDocumentos } from "../camiones/vencimientos.js";
import { EstadoLiquidacion, EstadoRuta, EstadoUsuario, rutaVigente } from "../estados.js";
import { entregasDelMes, puntualidadPor, resumirPuntualidad } from "./puntualidad.js";
import { reclamosPorResponder } from "../reclamos/reclamos.service.js";

/** Rutas sin completar (en orden de salida) y camiones; disponible es el que no tiene ruta de hoy en adelante, ni está fuera de servicio hoy, ni tiene el seguro vencido. */
async function operacion(u: UsuarioSesion, transportistaId: number, ahora: Date) {
  const [rutas, camiones, fuera, conductores] = await Promise.all([
    listarRutas({ AND: [rutasVisibles(u), { estado: { not: EstadoRuta.COMPLETADA } }] }),
    prisma.camion.findMany({ where: { transportistaId }, select: { placa: true, vencimientoPoliza: true } }),
    noDisponiblesHoy(transportistaId, ahora),
    prisma.conductor.findMany({ where: { transportistaId, ...conductorHabilitado }, select: { vencimientoLicencia: true } }),
  ]);
  const futuras = rutas.filter((r) => r.fechaRecogida >= fechaLocal(ahora));
  const ocupados = new Set(futuras.map((r) => r.placa));
  const contar = (estado: RutaDTO["estadoOperativo"]) => rutas.filter((r) => r.estadoOperativo === estado).length;
  const libre = (c: (typeof camiones)[number]) => !ocupados.has(c.placa) && !fuera.camiones.has(c.placa) && estadoDocumento(c.vencimientoPoliza, ahora) !== "VENCIDO";
  return {
    rutas: rutas.length, programadas: contar("PROGRAMADA"), enCurso: contar("EN_CURSO"), rutasAtrasadas: rutas.filter((r) => r.atrasada).length,
    proximaSalida: futuras.find((r) => r.estadoOperativo !== "EN_CURSO") ?? null,
    camiones: camiones.length, disponibles: camiones.filter(libre).length,
    camionesFuera: fuera.camiones.size, conductoresFuera: fuera.conductores.size,
    seguros: resumirDocumentos(camiones.map((c) => c.vencimientoPoliza), ahora),
    licencias: resumirDocumentos(conductores.map((c) => c.vencimientoLicencia), ahora),
    netoEstimado: round2(rutas.reduce((s, r) => s + (r.netoEstimado ?? 0), 0)), rutasActivas: rutas,
  };
}

/** Neto de las rutas que salieron en el mes, lo que falta pagarle y las transferencias que fallaron. */
async function dinero(transportistaId: number, mes: string) {
  const pendiente = { transportistaId, estado: EstadoLiquidacion.PENDIENTE };
  const neto = async (where: Prisma.LiquidacionWhereInput) => {
    const { _sum, _count } = await prisma.liquidacion.aggregate({ where, _sum: { montoNeto: true }, _count: true });
    return { n: _count, monto: _sum.montoNeto?.toNumber() ?? 0 };
  };
  const [delMes, porCobrar, fallidas] = await Promise.all([
    neto({ transportistaId, ruta: { fechaSalida: rangoDeMes(mes) } }), neto(pendiente), neto({ ...pendiente, falloEn: { not: null } }),
  ]);
  return { netoMes: delMes.monto, porCobrar: porCobrar.monto, transferenciasFallidas: fallidas.n, montoFallido: fallidas.monto };
}

async function pendientes(u: UsuarioSesion, transportistaId: number) {
  const [reclamos, conductoresInvitados, transportista] = await Promise.all([
    reclamosPorResponder(u),
    prisma.usuarioTransportista.count({ where: { transportistaId, conductorId: { not: null }, estado: EstadoUsuario.INVITADO } }),
    prisma.transportista.findUnique({ where: { id: transportistaId }, select: { cuentaBancaria: true } }),
  ]);
  return { reclamosPorResponder: reclamos, conductoresInvitados, sinCuentaBancaria: !transportista?.cuentaBancaria };
}

async function calidad(u: UsuarioSesion, transportistaId: number, mes: string) {
  const [notas, ocupacionMes, entregas] = await Promise.all([
    prisma.calificacion.aggregate({ where: { conductor: { transportistaId } }, _avg: { notaConductor: true }, _count: true }),
    ocupacionMedia({ AND: [rutasVisibles(u), yaSalieron, { fechaSalida: rangoDeMes(mes) }] }),
    entregasDelMes({ ruta: rutasVisibles(u) }, mes),
  ]);
  const media = notas._avg.notaConductor;
  return {
    calificacion: media === null ? null : round2(media), calificaciones: notas._count, ocupacionMes,
    puntualidad: resumirPuntualidad(entregas), puntualidadPorConductor: puntualidadPor(entregas, "conductor"),
  };
}

/** Rutas, ganancia neta y ocupación de los últimos 12 meses, por fecha de salida. */
async function serie(u: UsuarioSesion, transportistaId: number, ahora: Date) {
  const meses = ultimos12(ahora);
  const fechaSalida = rangoDeMeses(meses);
  const [rutas, liquidaciones, ocupacion] = await Promise.all([
    prisma.ruta.findMany({ where: { AND: [rutasVisibles(u), rutaVigente, { fechaSalida }] }, select: { fechaSalida: true } }),
    prisma.liquidacion.findMany({ where: { transportistaId, ruta: { fechaSalida } }, select: { montoNeto: true, ruta: { select: { fechaSalida: true } } } }),
    ocupacionPorMes({ AND: [rutasVisibles(u), yaSalieron] }, meses),
  ]);
  const rutasN = porMes(rutas, { fecha: (f) => f.fechaSalida, valor: () => 1 }, meses);
  const neto = porMes(liquidaciones, { fecha: (f) => f.ruta.fechaSalida, valor: (f) => f.montoNeto.toNumber() }, meses);
  return meses.map((mes, i) => ({ mes, rutas: rutasN[i], neto: round2(neto[i]), ocupacion: ocupacion[i] }));
}

export async function panelTransportista(u: UsuarioSesion, mes?: string, ahora = new Date()) {
  const id = u.transportistaId ?? -1;
  const elegido = mes ?? claveMes(ahora);
  const [o, d, p, c, s] = await Promise.all([
    operacion(u, id, ahora), dinero(id, elegido), pendientes(u, id), calidad(u, id, elegido), serie(u, id, ahora),
  ]);
  return { ...o, ...d, ...p, ...c, serie: s };
}
