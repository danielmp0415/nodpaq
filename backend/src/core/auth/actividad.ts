import { prisma } from "../../db.js";
import { registrarError } from "../../lib/registro.js";
import type { UsuarioRef } from "./usuarios.js";

export type TipoActividad = "LOGIN" | "LOGIN_FALLIDO" | "CLAVE_CAMBIADA" | "DOS_PASOS_ACTIVADO" | "DOS_PASOS_DESACTIVADO" | "SESIONES_CERRADAS";

const DIA = 24 * 60 * 60_000;
const ULTIMAS = 20;
// El orden importa: Edge y Opera dicen también «Chrome», y Chrome dice también «Safari».
const NAVEGADORES: [RegExp, string][] = [[/Edg\//, "Edge"], [/OPR\//, "Opera"], [/Firefox\//, "Firefox"], [/Chrome\//, "Chrome"], [/Safari\//, "Safari"]];
const SISTEMAS: [RegExp, string][] = [[/iPhone|iPad/, "iOS"], [/Android/, "Android"], [/Mac OS X/, "macOS"], [/Windows/, "Windows"], [/Linux/, "Linux"]];
const primero = (ua: string, lista: [RegExp, string][]) => lista.find(([re]) => re.test(ua))?.[1];

/** «Chrome · macOS»: lo justo para reconocer el equipo, sin guardar la cadena entera (minimización de datos). */
export function resumirNavegador(ua: string | undefined): string {
  const partes = ua ? [primero(ua, NAVEGADORES), primero(ua, SISTEMAS)].filter(Boolean) : [];
  return partes.length ? partes.join(" · ") : "Desconocido";
}

/** Deja la actividad en la cuenta (sin IP; `agente` es el User-Agent, que se guarda resumido). Un fallo solo se registra: no debe tumbar el login ni el cambio. */
export async function registrarActividad(ref: UsuarioRef, tipo: TipoActividad, agente: string | undefined): Promise<void> {
  try {
    await prisma.actividadCuenta.create({ data: { tabla: ref.tabla, usuarioId: ref.id, tipo, navegador: resumirNavegador(agente) } });
  } catch (e) {
    registrarError(`No se pudo registrar la actividad ${tipo}:`, e instanceof Error ? e.message : e);
  }
}

/** Las últimas 20 del propio usuario, la más reciente primero. */
export async function actividadDe(ref: UsuarioRef) {
  const filas = await prisma.actividadCuenta.findMany({
    where: { tabla: ref.tabla, usuarioId: ref.id }, orderBy: [{ en: "desc" }, { id: "desc" }], take: ULTIMAS,
    select: { tipo: true, en: true, navegador: true },
  });
  return filas.map((f) => ({ ...f, en: f.en.toISOString() }));
}

/** Job: borra la de más de 90 días. */
export const limpiarActividad = async (ahora: Date) =>
  void (await prisma.actividadCuenta.deleteMany({ where: { en: { lt: new Date(ahora.getTime() - 90 * DIA) } } }));
