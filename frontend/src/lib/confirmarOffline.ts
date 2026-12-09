import { ErrorApi } from "../api/cliente";
import type { ParadaRutaDTO } from "../api/rutas";
import { cola, type Pendiente } from "./colaOffline";
import { codigoPedido } from "./formato";
import { marcarPendiente } from "./rutasConCopia";

export const AVISO_ENCOLADA = "Guardada sin conexión: se enviará al volver la señal";
export const etiquetaParada = (p: ParadaRutaDTO) => `${codigoPedido(p.pedidoId)} · ${p.contacto.empresa}`;

type Confirmacion = Omit<Pendiente, "id" | "usuarioId" | "hechaEn">;

/** Envía la confirmación; si no hay señal, la guarda en la cola con la hora del toque y marca la parada en la copia. */
export async function enviarOEncolar(usuarioId: number, c: Confirmacion, enviar: () => Promise<void>): Promise<"enviada" | "encolada"> {
  const hechaEn = new Date().toISOString(); // la hora del toque, no la de cuando falle (el timeout tarda hasta 60 s)
  try {
    await enviar();
    return "enviada";
  } catch (e) {
    if (!(e instanceof ErrorApi && e.status === 0)) throw e;
    await cola.encolar({ ...c, usuarioId, hechaEn }).catch(() => { throw e; }); // sin almacén (p. ej. modo privado): el error de red de siempre
    marcarPendiente(c.pedidoId, c.tipo, hechaEn);
    return "encolada";
  }
}
