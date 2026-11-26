import { obtenerRuta } from "../../api/pedidos";
import { ListaParadas } from "../../componentes/ListaParadas";
import { MapaRuta } from "../../componentes/MapaRuta";
import { km } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import { usePedido } from "./DetallePedido";
import estilos from "./DetallePedido.module.css";

// 09b: mapa estático y paradas con hora estimada (sin seguimiento en vivo).
export function PlanDeRuta() {
  const { id } = usePedido();
  const { datos: plan, error, recargar } = useDatos(() => obtenerRuta(id), [id]);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!plan) return <p>Cargando…</p>;
  return (
    <div className={estilos.columnas}>
      <section className={`${estilos.tarjeta} ${estilos.mapa}`}>
        <MapaRuta paradas={plan.paradas} />
        <p className={estilos.pie}>{`${plan.paradas.length} paradas · ${km(plan.distanciaTotalKm)} · sin seguimiento en vivo`}</p>
      </section>
      <section className={`${estilos.tarjeta} ${estilos.paradas}`}>
        <p className={estilos.rotulo}>PARADAS Y HORA ESTIMADA</p>
        <ListaParadas paradas={plan.paradas} enCurso={plan.estadoOperativo === "EN_CURSO" || plan.estadoOperativo === "COMPLETADA"} />
      </section>
    </div>
  );
}
