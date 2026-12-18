import { useState } from "react";
import { rechazarRuta, type RutaDTO } from "../../api/rutas";
import { Boton } from "../../componentes/Boton";
import { Modal } from "../../componentes/Modal";
import { useEnvio } from "../../lib/useEnvio";
import { useSesion } from "../../sesion/sesion";
import estilos from "./RechazarRuta.module.css";

const AVISADO = "Avisaste que no puedes hacerla. Sigue a tu cargo hasta que la plataforma la reasigne";

function Formulario({ rutaId, alAvisar, alCerrar }: { rutaId: number; alAvisar: () => void; alCerrar: () => void }) {
  const [motivo, setMotivo] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    if (!motivo.trim()) throw new Error("Explica por qué no puedes hacerla");
    await rechazarRuta(rutaId, motivo.trim());
    alAvisar();
  });
  return (
    <Modal titulo="No puedo hacer esta ruta" abierto alCerrar={alCerrar}>
      <form className={estilos.formulario} onSubmit={enviar} noValidate>
        <p className={estilos.nota}>La plataforma buscará otro camión. Hasta que la reasigne, la ruta sigue a tu cargo.</p>
        <label htmlFor="motivo-rechazo">Motivo</label>
        <textarea id="motivo-rechazo" value={motivo} maxLength={500} rows={3} onChange={(e) => setMotivo(e.target.value)} />
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Avisar a la plataforma</Boton>
        </div>
      </form>
    </Modal>
  );
}

/** RF-05.8: solo el transportista, en una ruta programada. */
export function RechazarRuta({ r }: { r: RutaDTO }) {
  const rol = useSesion().usuario?.rol;
  const [abierto, setAbierto] = useState(false);
  const [avisado, setAvisado] = useState(false);
  if (rol !== "ADMIN_TRANSPORTISTA") return null;
  if (avisado || r.rechazoPendiente) return <p role="status" className={estilos.aviso}>{AVISADO}</p>;
  if (r.estadoOperativo !== "PROGRAMADA") return null;
  return (
    <>
      <Boton variante="secundario" onClick={() => setAbierto(true)}>No puedo hacer esta ruta</Boton>
      {abierto && <Formulario rutaId={r.id} alAvisar={() => { setAvisado(true); setAbierto(false); }} alCerrar={() => setAbierto(false)} />}
    </>
  );
}
