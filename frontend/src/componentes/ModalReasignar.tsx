import { useState } from "react";
import { camionesParaReasignar, reasignar, type CamionOpcion } from "../api/admin";
import type { IncidenciaDTO } from "../api/incidencias";
import { kg, m3 } from "../lib/formato";
import { useDatos } from "../lib/useDatos";
import { useEnvio } from "../lib/useEnvio";
import { Boton } from "./Boton";
import { Modal } from "./Modal";
import estilos from "./ModalReasignar.module.css";
import { Cargando } from "./Cargando";

type Props = { incidenciaId: number; alCerrar: () => void; alReasignar: (i: IncidenciaDTO) => void };

function Opcion({ c, elegida, elegir }: { c: CamionOpcion; elegida: boolean; elegir: () => void }) {
  return (
    <label className={estilos.opcion}>
      <input type="radio" name="camion" checked={elegida} onChange={elegir} />
      <span>
        <strong>{c.placa}</strong>
        <span>{`${c.transportista} · ${kg(c.capacidadPesoKg)} · ${m3(c.capacidadVolumenM3)}`}</span>
        <span>{`Conductor: ${c.conductorLibre.nombre}`}</span>
      </span>
    </label>
  );
}

/** Elige el camión al que pasa la carga de la ruta (los pedidos conservan su precio). */
export function ModalReasignar({ incidenciaId, alCerrar, alReasignar }: Props) {
  const { datos, error: errorCarga, recargar } = useDatos(() => camionesParaReasignar(incidenciaId), [incidenciaId]);
  const [placa, setPlaca] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => alReasignar(await reasignar(incidenciaId, placa)));
  return (
    <Modal titulo="Reasignar pedidos" abierto alCerrar={alCerrar}>
      <form className={estilos.formulario} onSubmit={enviar}>
        {!datos && !errorCarga && <Cargando forma="tabla" filas={3} />}
        {datos?.length === 0 && <p>No hay camiones libres con capacidad para esa fecha</p>}
        <fieldset className={estilos.opciones}>
          <legend className={estilos.leyenda}>Camión que recibe la carga</legend>
          {datos?.map((c) => <Opcion key={c.placa} c={c} elegida={placa === c.placa} elegir={() => setPlaca(c.placa)} />)}
        </fieldset>
        {(error || errorCarga) && <p role="alert" className={estilos.error}>{error || errorCarga}</p>}
        {errorCarga && <Boton type="button" variante="secundario" onClick={recargar}>Reintentar</Boton>}
        <div className={estilos.botones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" disabled={!placa} cargando={cargando}>Confirmar</Boton>
        </div>
      </form>
    </Modal>
  );
}
