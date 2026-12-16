import { Boton } from "./Boton";
import { Modal } from "./Modal";
import estilos from "./Modal.module.css";

type Textos = { titulo: string; texto: string; boton: string };
type Props = { textos: Textos; alConfirmar: () => void; alCerrar: () => void };

// Segundo paso antes de una acción que corta el acceso a alguien, para no hacerla por un clic errado.
export function Confirmar({ textos, alConfirmar, alCerrar }: Props) {
  return (
    <Modal titulo={textos.titulo} abierto alCerrar={alCerrar}>
      <p>{textos.texto}</p>
      <div className={estilos.acciones}>
        <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
        <Boton type="button" className={estilos.peligro} onClick={() => { alCerrar(); alConfirmar(); }}>{textos.boton}</Boton>
      </div>
    </Modal>
  );
}
