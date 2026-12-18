import { ErrorApi } from "../api/cliente";
import { confirmarDevolucion, confirmarEntrega, confirmarRecogida, registrarNoEntrega, type Devolucion, type Entrega, type NoEntrega, type Recogida } from "../api/operacion";
import { almacenIndexedDB } from "./almacenCola";

/** Confirmación del conductor hecha sin señal, a la espera de enviarse. */
type Base = { id: string; usuarioId: number; pedidoId: number; rutaId: number; etiqueta: string; hechaEn: string };
export type Pendiente = Base & (
  | { tipo: "RECOGIDA"; cuerpo?: Recogida } | { tipo: "ENTREGA"; cuerpo: Entrega } | { tipo: "NO_ENTREGA"; cuerpo: NoEntrega } | { tipo: "DEVOLUCION"; cuerpo: Devolucion }
);
/** Omit que respeta cada variante de Pendiente (el Omit común las junta en una sola y pierde el tipo de cuerpo). */
export type PendienteSin<K extends keyof Base> = Pendiente extends infer P ? (P extends Pendiente ? Omit<P, K> : never) : never;
export type Aviso = { id: string; usuarioId: number; texto: string };
type Datos = { pendientes: Pendiente[]; avisos: Aviso[] };
export interface Almacen { leer(): Promise<Datos>; guardar(d: Datos): Promise<void> }

function enviarReal(p: Pendiente): Promise<void> {
  if (p.tipo === "RECOGIDA") return confirmarRecogida(p.pedidoId, { ...p.cuerpo, hechaEn: p.hechaEn }); // sin cuerpo: cola de una versión anterior
  if (p.tipo === "NO_ENTREGA") return registrarNoEntrega(p.pedidoId, { ...p.cuerpo, hechaEn: p.hechaEn });
  if (p.tipo === "DEVOLUCION") return confirmarDevolucion(p.pedidoId, { ...p.cuerpo, hechaEn: p.hechaEn });
  return confirmarEntrega(p.pedidoId, { ...p.cuerpo, hechaEn: p.hechaEn });
}

const AVISOS: Record<number, string> = {
  422: "código incorrecto, vuelve a confirmar la entrega",
  400: "pasó demasiado tiempo sin señal, vuelve a confirmar",
};

const statusDe = (e: unknown) => (e instanceof ErrorApi ? e.status : 0);

/** Qué hacer con un pendiente según cómo respondió el servidor (null = salió bien). */
function decidir(status: number | null): "quitar" | "avisar" | "esperar" | "sesion" {
  if (status === null || status === 409) return "quitar"; // 409: ya estaba registrada (se perdió la respuesta de un envío anterior)
  if (status === 401) return "sesion";
  // Sin red, demasiados intentos o fallo del servidor: se reintenta. Cualquier otro rechazo (p. ej. 404 si reasignaron
  // la ruta) no se arregla reintentando: se avisa y sigue la cola, para que no quede trabada para siempre.
  return status === 0 || status === 429 || status >= 500 ? "esperar" : "avisar";
}
const HORA_INVALIDA = "La hora de la confirmación no es válida"; // el único 400 que es por el tiempo sin señal
function textoAviso(status: number, e: unknown): string {
  const porHora = status !== 400 || (e instanceof Error && e.message === HORA_INVALIDA);
  return (porHora && AVISOS[status]) || `no se pudo registrar (Error ${status}), avisa a tu transportista`;
}

type Cambio = (d: Datos) => Datos;
type Contexto = { enviar: (p: Pendiente) => Promise<void>; cambiar: (f: Cambio) => Promise<void>; leer: () => Promise<Datos> };

function quitar(c: Contexto, p: Pendiente, aviso?: string) {
  return c.cambiar((d) => ({
    pendientes: d.pendientes.filter((x) => x.id !== p.id),
    avisos: aviso ? [...d.avisos, { id: crypto.randomUUID(), usuarioId: p.usuarioId, texto: `${p.etiqueta}: ${aviso}` }] : d.avisos,
  }));
}

// Uno a la vez y en orden: la entrega de un pedido nunca sale antes que su recogida.
async function vuelta(c: Contexto, usuarioId: number): Promise<"listo" | "sesion"> {
  for (const p of (await c.leer()).pendientes.filter((x) => x.usuarioId === usuarioId)) {
    const error: unknown = await c.enviar(p).then(() => null, (e: unknown) => e ?? new Error("Error"));
    const status = error === null ? null : statusDe(error);
    const accion = decidir(status);
    if (accion === "sesion") return "sesion";
    if (accion === "esperar") return "listo";
    await quitar(c, p, accion === "avisar" ? textoAviso(status!, error) : undefined);
  }
  return "listo";
}

export function crearCola(almacen: Almacen, enviar: (p: Pendiente) => Promise<void> = enviarReal) {
  const oyentes = new Set<() => void>();
  let enCurso: Promise<"listo" | "sesion"> | null = null;
  // Leer-modificar-guardar de a uno: si no, encolar mientras se sincroniza podía pisar (y perder) lo recién encolado.
  let turno = Promise.resolve();
  const cambiar = (f: Cambio) => {
    const hecho = turno.then(async () => { await almacen.guardar(f(await almacen.leer())); oyentes.forEach((o) => o()); });
    turno = hecho.catch(() => undefined);
    return hecho;
  };
  const c: Contexto = { enviar, cambiar, leer: () => almacen.leer() };
  return {
    encolar: (p: PendienteSin<"id">) => cambiar((d) => ({ ...d, pendientes: [...d.pendientes, { ...p, id: crypto.randomUUID() }] })),
    sincronizar(usuarioId: number) {
      enCurso ??= vuelta(c, usuarioId).finally(() => { enCurso = null; });
      return enCurso;
    },
    async estado(usuarioId: number): Promise<Datos> {
      const d = await almacen.leer();
      return { pendientes: d.pendientes.filter((p) => p.usuarioId === usuarioId), avisos: d.avisos.filter((a) => a.usuarioId === usuarioId) };
    },
    cerrarAviso: (id: string) => cambiar((d) => ({ ...d, avisos: d.avisos.filter((a) => a.id !== id) })),
    suscribir(f: () => void) { oyentes.add(f); return () => { oyentes.delete(f); }; },
  };
}

export const cola = crearCola(almacenIndexedDB);
