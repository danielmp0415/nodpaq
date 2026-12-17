import { useState } from "react";
import { abrirReclamo, TIPOS_RECLAMO, type Reclamo, type TipoReclamo } from "../../api/reclamos";
import type { PedidoDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Insignia } from "../../componentes/Insignia";
import { useBases } from "../../lib/bases";
import { fechaLarga, hora } from "../../lib/formato";
import { useEnvio } from "../../lib/useEnvio";
import { Fila } from "./DetallePedido";
import estilos from "./DetallePedido.module.css";

const PLAZO_MS = 72 * 60 * 60_000; // el mismo del backend

function Formulario({ id, alGuardar }: { id: number; alGuardar: (r: Reclamo) => void }) {
  const [tipo, setTipo] = useState<TipoReclamo>("FALTANTE");
  const [detalle, setDetalle] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    if (!detalle.trim()) throw new Error("Cuéntanos qué pasó");
    alGuardar((await abrirReclamo(id, { tipo, detalle: detalle.trim() })).reclamo);
  });
  return (
    <form className={estilos.tarjeta} onSubmit={enviar} aria-label="Reportar un problema">
      <p className={estilos.rotulo}>REPORTAR UN PROBLEMA</p>
      <label className={estilos.comentario}>
        Qué pasó
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoReclamo)}>
          {Object.entries(TIPOS_RECLAMO).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
        </select>
      </label>
      <label className={estilos.comentario}>
        Cuéntanos el problema
        <textarea value={detalle} maxLength={500} rows={3} onChange={(e) => setDetalle(e.target.value)} />
      </label>
      {error && <p role="alert" className={estilos.ayuda}>{error}</p>}
      <div><Boton type="submit" cargando={cargando}>Enviar reclamo</Boton></div>
    </form>
  );
}

const cuando = (iso: string) => `${fechaLarga(iso)} · ${hora(iso)}`;

function Resultado({ r }: { r: Reclamo }) {
  return (
    <section className={estilos.tarjeta} aria-label="Reclamo">
      <p className={estilos.rotulo}>RECLAMO</p>
      <Fila rotulo={TIPOS_RECLAMO[r.tipo]}><Insignia tono={r.estado === "ABIERTO" ? "secundario" : "exito"} texto={r.estado} /></Fila>
      <Fila rotulo="Abierto">{cuando(r.creadoEn)}</Fila>
      <Fila rotulo="Detalle">{r.detalle}</Fila>
      {r.resueltoEn && <Fila rotulo="Resuelto">{cuando(r.resueltoEn)}</Fila>}
      {r.notaResolucion && <Fila rotulo="Respuesta">{r.notaResolucion}</Fila>}
    </section>
  );
}

// RF-02.9: un reclamo por pedido entregado, hasta 72 h después de la entrega; la plataforma lo responde.
export function ReclamoPedido({ pedido }: { pedido: PedidoDTO }) {
  const { plataforma } = useBases();
  const [guardado, setGuardado] = useState(pedido.reclamo);
  const [abierto, setAbierto] = useState(false);
  const [ahora] = useState(Date.now); // la hora al abrir la página basta para el plazo
  if (guardado) return <Resultado r={guardado} />;
  const aTiempo = pedido.entrega !== null && ahora - new Date(pedido.entrega.en).getTime() <= PLAZO_MS;
  if (plataforma || pedido.estado !== "ENTREGADO" || !aTiempo) return null;
  if (abierto) return <Formulario id={pedido.id} alGuardar={setGuardado} />;
  return <div><Boton type="button" variante="secundario" onClick={() => setAbierto(true)}>Reportar un problema</Boton></div>;
}
