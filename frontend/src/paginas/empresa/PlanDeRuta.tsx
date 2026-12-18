import { useCallback } from "react";
import { obtenerRuta } from "../../api/pedidos";
import { posicionDelPedido } from "../../api/seguimiento";
import { ListaParadas } from "../../componentes/ListaParadas";
import { MapaRuta } from "../../componentes/MapaRuta";
import { km } from "../../lib/formato";
import { textoUbicacion } from "../../lib/ubicacionCamion";
import { usePosicionCamion } from "../../lib/usePosicionCamion";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import { usePedido } from "./DetallePedido";
import estilos from "./DetallePedido.module.css";
import { Cargando } from "../../componentes/Cargando";

const sinSeguimiento: string[] = ["ENTREGADO", "DEVUELTO", "CANCELADO"];

// 09b: mapa y paradas con hora estimada; con la ruta en curso, la última ubicación conocida del camión
// hasta que el pedido se entrega (no es un rastreo continuo).
export function PlanDeRuta() {
  const { id, estado } = usePedido();
  const { datos: plan, error, recargar } = useDatos(() => obtenerRuta(id), [id]);
  const seguir = plan?.estadoOperativo === "EN_CURSO" && !sinSeguimiento.includes(estado);
  const camion = usePosicionCamion(useCallback(() => posicionDelPedido(id), [id]), seguir);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!plan) return <Cargando />;
  return (
    <div className={estilos.columnas}>
      <section className={`${estilos.tarjeta} ${estilos.mapa}`}>
        <MapaRuta paradas={plan.paradas} camion={camion} />
        <p className={estilos.pie}>{`${plan.paradas.length} paradas · ${km(plan.distanciaTotalKm)}`}</p>
        {seguir && <p className={estilos.pie}>{textoUbicacion(camion)}</p>}
      </section>
      <section className={`${estilos.tarjeta} ${estilos.paradas}`}>
        <p className={estilos.rotulo}>PARADAS Y HORA ESTIMADA</p>
        <ListaParadas paradas={plan.paradas} enCurso={plan.estadoOperativo === "EN_CURSO" || plan.estadoOperativo === "COMPLETADA"} />
      </section>
    </div>
  );
}
