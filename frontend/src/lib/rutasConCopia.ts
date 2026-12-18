import { ErrorApi } from "../api/cliente";
import { listarRutas, type RutaDTO } from "../api/rutas";
import type { TipoParada } from "../api/tipos";
import type { Pendiente } from "./colaOffline";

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

/** Como el servidor: la vuelta al punto de recogida, con su dirección y contacto, al final de la ruta. */
function agregarDevolucion(r: RutaDTO, pedidoId: number): void {
  const recogida = r.paradas.find((p) => p.pedidoId === pedidoId && p.tipo === "RECOGIDA");
  if (!recogida || r.paradas.some((p) => p.pedidoId === pedidoId && p.tipo === "DEVOLUCION")) return;
  const orden = Math.max(...r.paradas.map((p) => p.orden)) + 1;
  r.paradas.push({ ...recogida, tipo: "DEVOLUCION", orden, horaEstimada: null, completadaEn: null, porEnviar: undefined });
}

/** Una confirmación encolada sin señal deja su parada hecha en la copia, para pasar a la siguiente. Una no entrega deja
 * hecha la entrega y agrega la devolución. */
export function marcarPendiente(pedidoId: number, tipo: Pendiente["tipo"], hechaEn: string): void {
  const copia = leer();
  if (!copia) return;
  const parada = tipo === "NO_ENTREGA" ? "ENTREGA" : tipo;
  for (const r of copia.rutas) {
    if (tipo === "NO_ENTREGA") agregarDevolucion(r, pedidoId);
    for (const p of r.paradas) if (p.pedidoId === pedidoId && p.tipo === parada) Object.assign(p, { completadaEn: hechaEn, porEnviar: true });
  }
  guardar(copia);
}

/** La parada de ese tipo del pedido en la ruta (ids como vienen en la URL); undefined si no está. */
export const buscarParada = (rutas: RutaDTO[], { rutaId, pedidoId, tipo }: { rutaId?: string; pedidoId?: string; tipo: TipoParada }) =>
  rutas.find((r) => String(r.id) === rutaId)?.paradas.find((p) => p.tipo === tipo && String(p.pedidoId) === pedidoId);
