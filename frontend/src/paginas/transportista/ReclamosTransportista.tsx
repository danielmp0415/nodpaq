import { useState } from "react";
import { listarReclamos, responderReclamo, TIPOS_RECLAMO, type ReclamoListado } from "../../api/reclamos";
import { Boton } from "../../componentes/Boton";
import { Cargando } from "../../componentes/Cargando";
import cabecera from "../../componentes/Encabezado.module.css";
import { Insignia } from "../../componentes/Insignia";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { fechaCorta } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import propios from "../plataforma/Plataforma.module.css";
import { EvidenciaReclamo } from "./EvidenciaReclamo";

type Responder = { r: ReclamoListado; alCerrar: () => void; alResponder: (texto: string) => void };

function Responder({ r, alCerrar, alResponder }: Responder) {
  const [texto, setTexto] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    if (!texto.trim()) throw new Error("Escribe tu respuesta");
    await responderReclamo(r.id, texto.trim());
    alResponder(texto.trim());
  });
  return (
    <Modal titulo={`Responder el reclamo de ${r.codigo}`} abierto alCerrar={alCerrar}>
      <form className={propios.formulario} onSubmit={enviar} noValidate>
        <p className={propios.mensaje}>{r.detalle}</p>
        <label htmlFor="respuesta-reclamo">Tu respuesta para la plataforma</label>
        <textarea id="respuesta-reclamo" value={texto} maxLength={500} rows={3} onChange={(e) => setTexto(e.target.value)} />
        {error && <p role="alert" className={propios.error}>{error}</p>}
        <div className={propios.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Enviar respuesta</Boton>
        </div>
      </form>
    </Modal>
  );
}

function Tarjeta({ r, responder }: { r: ReclamoListado; responder: () => void }) {
  return (
    <article className={`${comun.tarjeta} ${propios.formulario}`}>
      <header className={cabecera.encabezado}>
        <div><h2>{r.codigo}</h2><p>{`${TIPOS_RECLAMO[r.tipo]} · ${r.empresa} · ${fechaCorta(r.creadoEn)}`}</p></div>
        <Insignia tono={r.estado === "ABIERTO" ? "secundario" : "exito"} texto={r.estado} />
      </header>
      <p className={propios.mensaje}>{r.detalle}</p>
      <EvidenciaReclamo r={r} />
      {r.respuesta && <p className={propios.nota}>{r.respuesta.texto}</p>}
      {r.estado === "ABIERTO" && !r.respuesta && <div className={propios.acciones}><Boton variante="secundario" onClick={responder}>Responder</Boton></div>}
    </article>
  );
}

// RF-02.11: los reclamos de los pedidos de sus rutas, con lo que dejó el conductor; responde una vez y la plataforma resuelve.
export function ReclamosTransportista() {
  const { datos, error, recargar } = useDatos(listarReclamos, []);
  const [respuestas, setRespuestas] = useState<Record<number, string>>({});
  const [elegido, setElegido] = useState<ReclamoListado | null>(null);
  const avisar = useToast();
  const lista = (datos ?? []).map((r) => (respuestas[r.id] ? { ...r, respuesta: { texto: respuestas[r.id], en: "" } } : r));
  const respondido = (id: number) => (texto: string) => { setRespuestas((x) => ({ ...x, [id]: texto })); setElegido(null); avisar("Respuesta enviada"); };
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Reclamos</h1><p>Faltantes y daños que reportan los clientes de tus rutas. La plataforma lee tu respuesta antes de resolver.</p></div></header>
      {!datos ? <Cargando /> : lista.length === 0 ? <p className={propios.nota}>No hay reclamos de tus rutas.</p> : lista.map((r) => <Tarjeta key={r.id} r={r} responder={() => setElegido(r)} />)}
      {elegido && <Responder r={elegido} alCerrar={() => setElegido(null)} alResponder={respondido(elegido.id)} />}
    </div>
  );
}
