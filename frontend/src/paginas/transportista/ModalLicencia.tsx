import { useState } from "react";
import { guardarVencimientoLicencia, type Conductor } from "../../api/conductores";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { Modal } from "../../componentes/Modal";
import { useEnvio } from "../../lib/useEnvio";
import formulario from "../empresa/Sucursales.module.css";

type Props = { conductor: Conductor; alGuardar: () => void; alCerrar: () => void };

/** RF-05.9: al renovar la licencia se cambia su fecha y el conductor vuelve a recibir rutas. */
export function ModalLicencia({ conductor, alGuardar, alCerrar }: Props) {
  const [vence, setVence] = useState(conductor.vencimientoLicencia ?? "");
  const { error, cargando, enviar } = useEnvio(async () => {
    await guardarVencimientoLicencia(conductor.id, vence);
    alGuardar();
  });
  return (
    <Modal titulo={`Licencia de ${conductor.nombre}`} abierto alCerrar={alCerrar}>
      <form className={formulario.formulario} onSubmit={enviar}>
        <Campo etiqueta="La licencia vence el" type="date" required value={vence} onChange={(e) => setVence(e.target.value)} />
        {error && <p role="alert" className={formulario.error}>{error}</p>}
        <div className={formulario.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Guardar</Boton>
        </div>
      </form>
    </Modal>
  );
}
