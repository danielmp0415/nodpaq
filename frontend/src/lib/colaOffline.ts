import { ErrorApi } from "../api/cliente";
import { confirmarEntrega, confirmarRecogida, type Entrega } from "../api/operacion";
import { almacenIndexedDB } from "./almacenCola";

/** Confirmación del conductor hecha sin señal, a la espera de enviarse. */
export type Pendiente = { id: string; usuarioId: number; tipo: "RECOGIDA" | "ENTREGA"; pedidoId: number; rutaId: number; etiqueta: string; hechaEn: string; cuerpo?: Entrega };
export type Aviso = { id: string; usuarioId: number; texto: string };
type Datos = { pendientes: Pendiente[]; avisos: Aviso[] };
export interface Almacen { leer(): Promise<Datos>; guardar(d: Datos): Promise<void> }

const enviarReal = (p: Pendiente) =>
  p.tipo === "RECOGIDA" ? confirmarRecogida(p.pedidoId, p.hechaEn) : confirmarEntrega(p.pedidoId, { ...p.cuerpo!, hechaEn: p.hechaEn });

const AVISOS: Record<number, string> = {
  422: "código incorrecto, vuelve a confirmar la entrega",
  400: "pasó demasiado tiempo sin señal, vuelve a confirmar",
};

const statusDe = (e: unknown) => (e instanceof ErrorApi ? e.status : 0);

/** Qué hacer con un pendiente según cómo respondió el servidor (null = salió bien). */
function decidir(status: number | null): "quitar" | "avisar" | "esperar" | "sesion" {
  if (status === null || status === 409) return "quitar"; // 409: ya estaba registrada (se perdió la respuesta de un envío anterior)
  if (status in AVISOS) return "avisar";
  return status === 401 ? "sesion" : "esperar";
}

type Contexto = { almacen: Almacen; enviar: (p: Pendiente) => Promise<void>; guardar: (d: Datos) => Promise<void> };

async function quitar({ almacen, guardar }: Contexto, p: Pendiente, aviso?: string) {
  const d = await almacen.leer();
  const avisos = aviso ? [...d.avisos, { id: crypto.randomUUID(), usuarioId: p.usuarioId, texto: `${p.etiqueta}: ${aviso}` }] : d.avisos;
  await guardar({ pendientes: d.pendientes.filter((x) => x.id !== p.id), avisos });
}

// Uno a la vez y en orden: la entrega de un pedido nunca sale antes que su recogida.
async function vuelta(c: Contexto, usuarioId: number): Promise<"listo" | "sesion"> {
  for (const p of (await c.almacen.leer()).pendientes.filter((x) => x.usuarioId === usuarioId)) {
    const status = await c.enviar(p).then(() => null, statusDe);
    const accion = decidir(status);
    if (accion === "sesion") return "sesion";
    if (accion === "esperar") return "listo";
    await quitar(c, p, accion === "avisar" ? AVISOS[status!] : undefined);
  }
  return "listo";
}

export function crearCola(almacen: Almacen, enviar: (p: Pendiente) => Promise<void> = enviarReal) {
  const oyentes = new Set<() => void>();
  let enCurso: Promise<"listo" | "sesion"> | null = null;
  const guardar = async (d: Datos) => { await almacen.guardar(d); oyentes.forEach((f) => f()); };
  const c: Contexto = { almacen, enviar, guardar };
  return {
    async encolar(p: Omit<Pendiente, "id">) {
      const d = await almacen.leer();
      await guardar({ ...d, pendientes: [...d.pendientes, { ...p, id: crypto.randomUUID() }] });
    },
    sincronizar(usuarioId: number) {
      enCurso ??= vuelta(c, usuarioId).finally(() => { enCurso = null; });
      return enCurso;
    },
    async estado(usuarioId: number): Promise<Datos> {
      const d = await almacen.leer();
      return { pendientes: d.pendientes.filter((p) => p.usuarioId === usuarioId), avisos: d.avisos.filter((a) => a.usuarioId === usuarioId) };
    },
    async cerrarAviso(id: string) {
      const d = await almacen.leer();
      await guardar({ ...d, avisos: d.avisos.filter((a) => a.id !== id) });
    },
    suscribir(f: () => void) { oyentes.add(f); return () => { oyentes.delete(f); }; },
  };
}

export const cola = crearCola(almacenIndexedDB);
