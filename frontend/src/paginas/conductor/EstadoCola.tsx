import { useCallback, useEffect, useState } from "react";
import { cola, type Aviso } from "../../lib/colaOffline";
import { useSesion } from "../../sesion/sesion";
import estilos from "./EstadoCola.module.css";

const CADA_MS = 60_000;
type Vista = { pendientes: number; avisos: Aviso[] };

/** Lee la cola del conductor y la reintenta: al montar, al volver la señal y cada minuto mientras haya pendientes. */
function useCola(usuarioId: number): Vista {
  const [vista, setVista] = useState<Vista>({ pendientes: 0, avisos: [] });
  const leer = useCallback(() => {
    // Sin IndexedDB (p. ej. modo privado) no hay cola: no se muestra nada.
    cola.estado(usuarioId).then((d) => setVista({ pendientes: d.pendientes.length, avisos: d.avisos }), () => undefined);
  }, [usuarioId]);
  const sincronizar = useCallback(() => {
    cola.estado(usuarioId)
      .then(async (antes) => {
        if (!antes.pendientes.length) return;
        await cola.sincronizar(usuarioId);
        if (!(await cola.estado(usuarioId)).pendientes.length) window.dispatchEvent(new Event("cola-enviada"));
      })
      .catch(() => undefined);
  }, [usuarioId]);
  useEffect(() => {
    leer();
    sincronizar();
    const quitar = cola.suscribir(leer);
    window.addEventListener("online", sincronizar);
    const intervalo = setInterval(sincronizar, CADA_MS);
    return () => { quitar(); window.removeEventListener("online", sincronizar); clearInterval(intervalo); };
  }, [leer, sincronizar]);
  return vista;
}

// Confirmaciones hechas sin señal que faltan por enviar, y las que el servidor rechazó al enviarlas.
export function EstadoCola() {
  const { usuario } = useSesion();
  const { pendientes, avisos } = useCola(usuario!.id);
  if (!pendientes && !avisos.length) return null;
  return (
    <div className={estilos.cola}>
      {pendientes > 0 && <p role="status">{pendientes === 1 ? "1 confirmación pendiente de enviar" : `${pendientes} confirmaciones pendientes de enviar`}</p>}
      {avisos.map((a) => (
        <div key={a.id} role="alert" className={estilos.aviso}>
          <span>{a.texto}</span>
          <button type="button" onClick={() => void cola.cerrarAviso(a.id)}>Entendido</button>
        </div>
      ))}
    </div>
  );
}
