import { useState } from "react";
import { borrarIndisponibilidad, crearIndisponibilidad, de, listarIndisponibilidades, noDisponibleHoy, type Indisponibilidad, type Para } from "../../api/indisponibilidad";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { Modal } from "../../componentes/Modal";
import { diaLocal, fechaCorta } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import estilos from "./ModalNoDisponible.module.css";

type Props = { para: Para & { nombre: string }; lista: Indisponibilidad[]; alCambiar: () => void; alCerrar: () => void };

const rango = (i: Indisponibilidad) => (i.hasta ? `${fechaCorta(i.desde)} → ${fechaCorta(i.hasta)}` : `Desde ${fechaCorta(i.desde)}, hasta nuevo aviso`);

function Lista({ lista, alCambiar }: Pick<Props, "lista" | "alCambiar">) {
  if (lista.length === 0) return <p className={estilos.vacio}>Sin días no disponibles.</p>;
  return (
    <ul className={estilos.lista}>
      {lista.map((i) => (
        <li key={i.id}>
          <span>{rango(i)}{i.motivo && <span className={estilos.motivo}>{i.motivo}</span>}</span>
          <button type="button" className={estilos.quitar} aria-label={`Quitar ${rango(i)}`} onClick={() => void borrarIndisponibilidad(i.id).then(alCambiar, alCambiar)}>Quitar</button>
        </li>
      ))}
    </ul>
  );
}

// RF-05.7: días en que el camión o el conductor no recibe rutas. Sin «Hasta», queda fuera hasta que se quite.
export function ModalNoDisponible({ para, lista, alCambiar, alCerrar }: Props) {
  const [f, setF] = useState({ desde: "", hasta: "", motivo: "" });
  const { error, cargando, enviar } = useEnvio(async () => {
    if (!f.desde) throw new Error("Indica desde qué día");
    const objetivo: Para = "placa" in para ? { placa: para.placa } : { conductorId: para.conductorId };
    await crearIndisponibilidad({ ...objetivo, desde: f.desde, ...(f.hasta && { hasta: f.hasta }), ...(f.motivo.trim() && { motivo: f.motivo.trim() }) });
    setF({ desde: "", hasta: "", motivo: "" });
    alCambiar();
  });
  return (
    <Modal titulo={`Días no disponibles · ${para.nombre}`} abierto alCerrar={alCerrar}>
      <Lista lista={lista} alCambiar={alCambiar} />
      <form className={estilos.formulario} onSubmit={enviar} noValidate>
        <Campo etiqueta="Desde" type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} />
        <Campo etiqueta="Hasta (opcional)" type="date" min={f.desde || undefined} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} />
        <Campo etiqueta="Motivo (opcional)" maxLength={100} value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} />
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cerrar</Boton>
          <Boton type="submit" cargando={cargando}>Agregar</Boton>
        </div>
      </form>
    </Modal>
  );
}

/** Lo que Flota y Conductores comparten: la lista (si falla, la página se ve igual), quién está fuera hoy y el modal. */
export function useNoDisponible() {
  const fuera = useDatos(() => listarIndisponibilidades().catch(() => []), []);
  const [para, setPara] = useState<Props["para"] | null>(null);
  const lista = fuera.datos ?? [];
  const hoy = diaLocal(new Date().toISOString());
  return {
    fueraHoy: (p: Para) => noDisponibleHoy(de(lista, p), hoy),
    marcar: setPara,
    modal: para && <ModalNoDisponible para={para} lista={de(lista, para)} alCambiar={fuera.recargar} alCerrar={() => setPara(null)} />,
  };
}
