import { crearConductor } from "../../api/conductores";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { AVISO_INVITACION, CamposPersona } from "../../componentes/CamposPersona";
import { Modal } from "../../componentes/Modal";
import { useEnvio } from "../../lib/useEnvio";
import { useValores } from "../../lib/useValores";
import formulario from "../empresa/Sucursales.module.css";
import tablas from "../empresa/Pedidos.module.css";

type Props = { alCrear: () => void; alCerrar: () => void };

/** Alta de un conductor del transportista: la persona y su usuario, que recibe una invitación por correo. */
export function ModalConductor({ alCrear, alCerrar }: Props) {
  const { valores: v, enlazar } = useValores({ nombre: "", email: "", telefono: "", cedula: "", licencia: "", vencimientoLicencia: "" });
  const { error, cargando, enviar } = useEnvio(async () => {
    await crearConductor(v); // el backend recorta espacios y toma el teléfono vacío como no dado
    alCrear();
  });
  return (
    <Modal titulo="Agregar conductor" abierto alCerrar={alCerrar}>
      <form className={formulario.formulario} onSubmit={enviar}>
        <CamposPersona enlazar={enlazar} />
        <Campo etiqueta="Cédula" inputMode="numeric" placeholder="001-1234567-8" maxLength={13} required {...enlazar("cedula")} />
        <Campo etiqueta="Licencia de conducir" maxLength={20} required {...enlazar("licencia")} />
        <Campo etiqueta="La licencia vence el" type="date" required {...enlazar("vencimientoLicencia")} />
        <p className={tablas.tenue}>{AVISO_INVITACION}</p>
        {error && <p role="alert" className={formulario.error}>{error}</p>}
        <div className={formulario.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Enviar invitación</Boton>
        </div>
      </form>
    </Modal>
  );
}
