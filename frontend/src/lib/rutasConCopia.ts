import { ErrorApi } from "../api/cliente";
import { listarRutas, type RutaDTO } from "../api/rutas";

/** copiaDe: cuándo se guardó la copia (ISO), solo si no hubo red y se usó la copia. */
export type RutasConCopia = { rutas: RutaDTO[]; copiaDe: string | null };
type Copia = { guardadoEn: string; rutas: RutaDTO[] };

const CLAVE = "rutas-conductor";

const leer = (): Copia | null => {
  const crudo = localStorage.getItem(CLAVE);
  return crudo ? (JSON.parse(crudo) as Copia) : null;
};
/** Al cerrar sesión: la copia tiene datos de clientes (nombres, direcciones, teléfonos) y no es del siguiente usuario. */
export const borrarCopiaRutas = () => localStorage.removeItem(CLAVE);
const guardar = (c: Copia) => localStorage.setItem(CLAVE, JSON.stringify(c));

/** Las rutas del conductor; sin señal, la última copia guardada en este teléfono. */
export async function rutasConCopia(): Promise<RutasConCopia> {
  try {
    const rutas = await listarRutas();
    guardar({ guardadoEn: new Date().toISOString(), rutas });
    return { rutas, copiaDe: null };
  } catch (e) {
    const copia = leer();
    if (!(e instanceof ErrorApi && e.status === 0) || !copia) throw e;
    return { rutas: copia.rutas, copiaDe: copia.guardadoEn };
  }
}

/** Una confirmación encolada sin señal deja su parada hecha en la copia, para pasar a la siguiente. */
export function marcarPendiente(pedidoId: number, tipo: "RECOGIDA" | "ENTREGA", hechaEn: string): void {
  const copia = leer();
  if (!copia) return;
  for (const p of copia.rutas.flatMap((r) => r.paradas)) if (p.pedidoId === pedidoId && p.tipo === tipo) Object.assign(p, { completadaEn: hechaEn, porEnviar: true });
  guardar(copia);
}
