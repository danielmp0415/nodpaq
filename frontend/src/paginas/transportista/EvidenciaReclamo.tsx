import { obtenerFotoReclamo, type ReclamoListado } from "../../api/reclamos";
import { Foto } from "../empresa/ResumenPedido";
import estilos from "./EvidenciaReclamo.module.css";

// Estables: Foto recarga si cambia la función.
const fotoRecogida = (id: number) => obtenerFotoReclamo(id, "recogida");
const fotoEntrega = (id: number) => obtenerFotoReclamo(id, "entrega");
const conNota = (texto: string, nota: string | null) => (nota ? `${texto} · ${nota}` : texto);

/** RF-02.11: lo que dejó el conductor al recoger y al entregar el pedido del reclamo. */
export function EvidenciaReclamo({ r }: { r: ReclamoListado }) {
  const { recogida, entrega } = r;
  return (
    <dl className={estilos.evidencia}>
      <div>
        <dt>Al recoger</dt>
        <dd>{recogida ? conNota(`${recogida.bultos} bultos`, recogida.nota) : "Sin evidencia de la recogida"}</dd>
        {recogida?.tieneFoto && <dd><Foto id={r.id} obtener={fotoRecogida} alt="Foto de la recogida" /></dd>}
      </div>
      <div>
        <dt>Al entregar</dt>
        <dd>{entrega ? conNota(entrega.bultosCompletos ? "Bultos completos" : "Bultos incompletos", entrega.nota) : "Sin evidencia de la entrega"}</dd>
        {entrega?.tieneFoto && <dd><Foto id={r.id} obtener={fotoEntrega} alt="Foto de la entrega" /></dd>}
      </div>
    </dl>
  );
}
