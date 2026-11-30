import { Link } from "react-router";
import { listarLiquidaciones, sumaNeto, type LiquidacionDTO } from "../../api/liquidaciones";
import { obtenerPerfil } from "../../api/perfil";
import cabecera from "../../componentes/Encabezado.module.css";
import { TablaLiquidaciones } from "../../componentes/TablaLiquidaciones";
import { diaLocal, moneda, nombreMes } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import panel from "../empresa/PanelEmpresa.module.css";
import propios from "../plataforma/Plataforma.module.css";

const mesDe = (iso: string) => diaLocal(iso).slice(0, 7);

function Metricas({ lista }: { lista: LiquidacionDTO[] }) {
  const esteMes = mesDe(new Date().toISOString());
  const pendiente = sumaNeto(lista.filter((l) => l.estado === "PENDIENTE"));
  const pagado = sumaNeto(lista.filter((l) => l.estado === "PAGADA" && l.fecha && mesDe(l.fecha) === esteMes));
  return (
    <div className={`${comun.tarjeta} ${panel.metricas}`}>
      <div className={panel.metrica}><p className={panel.rotulo}>POR COBRAR</p><p className={panel.dato}>{moneda(pendiente)}</p></div>
      <div className={panel.metrica}><p className={panel.rotulo}>{`PAGADO EN ${nombreMes().toUpperCase()}`}</p><p className={panel.dato}>{moneda(pagado)}</p></div>
    </div>
  );
}

// 16: lo que la plataforma le debe y le pagó al transportista por sus rutas completadas (neto de comisión).
export function Ganancias() {
  const { datos, error, recargar } = useDatos(() => Promise.all([listarLiquidaciones(), obtenerPerfil()]), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <p>Cargando…</p>;
  const [lista, perfil] = datos;
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Ganancias</h1><p>Por cada ruta completada: lo cobrado, la comisión de la plataforma y lo que te transferimos. Pagamos los lunes a las 8:00.</p></div></header>
      {!perfil.organizacion?.cuentaBancaria && (
        <p role="alert" className={propios.aviso}>Sin cuenta bancaria no te podemos pagar. <Link to="/transportista/perfil">Regístrala en tu perfil</Link></p>
      )}
      <Metricas lista={lista} />
      <div className={comun.tarjeta}><TablaLiquidaciones lista={lista} /></div>
    </div>
  );
}
