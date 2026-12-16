import { useState } from "react";
import { rastrearPedido, type Rastreo } from "../../api/publico";
import { codigoPedido, ventana } from "../../lib/formato";
import { PASO_ACTUAL, pasosPedido } from "../../lib/pasosPedido";
import { useEnvio } from "../../lib/useEnvio";
import { LineaEstado } from "../empresa/LineaEstado";
import estilos from "./Pruebalo.module.css";

function Seguimiento({ r }: { r: Rastreo }) {
  return (
    <div className={estilos.resultado} aria-live="polite">
      <p className={estilos.cabecera}><b>{codigoPedido(r.id)}</b>{`${r.origen} → ${r.destino}`}</p>
      <LineaEstado pasos={pasosPedido(r)} actual={PASO_ACTUAL[r.estado]} />
      {r.estado === "CANCELADO" && <p className={estilos.nota}>Este pedido se canceló.</p>}
      {!r.recogidoEn && r.ventanaRecogida && r.estado !== "CANCELADO" && <p className={estilos.nota}>{`Ventana de recogida: ${ventana(r.ventanaRecogida)}`}</p>}
    </div>
  );
}

// Rastreo sin cuenta: código y correo de la empresa. Si no coinciden, el servidor no dice cuál de los dos falló.
export function Rastreador() {
  const [codigo, setCodigo] = useState("");
  const [correo, setCorreo] = useState("");
  const [r, setR] = useState<Rastreo | null>(null);
  const { error, cargando, enviar } = useEnvio(async () => setR(await rastrearPedido({ codigo, correo })), () => setR(null));
  return (
    <div className={estilos.panel}>
      <form className={estilos.formulario} onSubmit={enviar}>
        <label className={estilos.campo}>Código del pedido<input required placeholder="PED-0142" autoComplete="off" value={codigo} onChange={(e) => setCodigo(e.target.value)} /></label>
        <label className={estilos.campo}>Correo de tu empresa<input required type="email" placeholder="tu@empresa.do" autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} /></label>
        <button className={estilos.boton} type="submit" disabled={cargando}>{cargando ? "Buscando…" : "Rastrear"}</button>
        {error && <p role="alert" className={estilos.error}>{error}</p>}
      </form>
      {r ? <Seguimiento r={r} /> : <p className={estilos.vacio}>El código está en el correo de confirmación del pedido. Usa el correo de cualquier usuario de tu empresa.</p>}
    </div>
  );
}
