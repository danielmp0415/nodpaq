import { useState, type FormEvent } from "react";
import { calificarPedido } from "../../api/calificaciones";
import { mensajeDeError } from "../../api/cliente";
import type { Calificacion, PedidoDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { ElegirEstrellas, Estrellas } from "../../componentes/Estrellas";
import { useToast } from "../../componentes/Toast";
import { useBases } from "../../lib/bases";
import { Fila } from "./DetallePedido";
import estilos from "./DetallePedido.module.css";

function Formulario({ id, alGuardar }: { id: number; alGuardar: (c: Calificacion) => void }) {
  const toast = useToast();
  const [notas, setNotas] = useState({ notaConductor: 0, notaServicio: 0 });
  const [comentario, setComentario] = useState("");
  const [estado, setEstado] = useState({ enviando: false, error: "" });
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!notas.notaConductor || !notas.notaServicio) return setEstado({ enviando: false, error: "Elige una nota para el conductor y otra para el servicio." });
    setEstado({ enviando: true, error: "" });
    calificarPedido(id, { ...notas, comentario }).then(
      // Si la respuesta no trae la calificación, se muestra la que se envió (no dejar el botón cargando).
      (p) => { toast("¡Gracias por tu calificación!"); alGuardar(p.calificacion ?? { ...notas, comentario: comentario || null }); },
      (err: unknown) => setEstado({ enviando: false, error: mensajeDeError(err) }),
    );
  };
  return (
    <form className={estilos.tarjeta} onSubmit={enviar} aria-label="Calificar el pedido">
      <p className={estilos.rotulo}>¿CÓMO TE FUE?</p>
      <div className={estilos.columnas}>
        <ElegirEstrellas etiqueta="Conductor" valor={notas.notaConductor} alCambiar={(n) => setNotas({ ...notas, notaConductor: n })} />
        <ElegirEstrellas etiqueta="Servicio (puntualidad y estado de la carga)" valor={notas.notaServicio} alCambiar={(n) => setNotas({ ...notas, notaServicio: n })} />
      </div>
      <label className={estilos.comentario}>
        Comentario (opcional)
        <textarea value={comentario} maxLength={500} rows={3} onChange={(e) => setComentario(e.target.value)} />
      </label>
      {estado.error && <p role="alert" className={estilos.ayuda}>{estado.error}</p>}
      <div><Boton type="submit" cargando={estado.enviando}>Enviar calificación</Boton></div>
    </form>
  );
}

const Resultado = ({ c, plataforma }: { c: Calificacion; plataforma: boolean }) => (
  <section className={estilos.tarjeta}>
    <p className={estilos.rotulo}>{plataforma ? "CALIFICACIÓN DEL CLIENTE" : "TU CALIFICACIÓN"}</p>
    <Fila rotulo="Conductor"><Estrellas valor={c.notaConductor} /></Fila>
    <Fila rotulo="Servicio"><Estrellas valor={c.notaServicio} /></Fila>
    {c.comentario && <Fila rotulo="Comentario">{c.comentario}</Fila>}
  </section>
);

// RF-02.6: una sola calificación por pedido entregado; la plataforma solo la ve.
export function CalificarPedido({ pedido }: { pedido: PedidoDTO }) {
  const { plataforma } = useBases();
  const [guardada, setGuardada] = useState(pedido.calificacion);
  if (pedido.estado !== "ENTREGADO") return null;
  if (guardada) return <Resultado c={guardada} plataforma={plataforma} />;
  return plataforma ? null : <Formulario id={pedido.id} alGuardar={setGuardada} />;
}
