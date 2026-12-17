import { listarOperadores } from "../../api/operadores";
import campo from "../../componentes/Campo.module.css";
import { useDatos } from "../../lib/useDatos";
import tablas from "./Pedidos.module.css";

type Props = { sucursalId: number; valor: number | null; alCambiar: (id: number | null) => void };

/** Encargado de la sucursal: uno de sus usuarios activos. Si la lista no carga, no se muestra (el resto se puede guardar). */
export function CampoEncargado({ sucursalId, valor, alCambiar }: Props) {
  const { datos } = useDatos(listarOperadores, []);
  if (!datos) return null;
  const elegibles = datos.filter((o) => o.activo && o.sucursal?.id === sucursalId);
  return (
    <div className={campo.campo}>
      <label htmlFor="encargado-sucursal">Encargado</label>
      <select id="encargado-sucursal" value={valor ?? ""} onChange={(e) => alCambiar(e.target.value ? Number(e.target.value) : null)}>
        <option value="">Sin encargado</option>
        {elegibles.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
      </select>
      <span className={tablas.tenue}>Su teléfono es el que ve el conductor para la recogida. Sin encargado, ve el de quien creó el pedido.</span>
    </div>
  );
}
