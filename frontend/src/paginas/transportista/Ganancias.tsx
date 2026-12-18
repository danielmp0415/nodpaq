import { Link } from "react-router";
import { listarLiquidaciones, sumaNeto, type LiquidacionDTO } from "../../api/liquidaciones";
import { obtenerPerfil } from "../../api/perfil";
import { listarRutas, type RutaDTO } from "../../api/rutas";
import cabecera from "../../componentes/Encabezado.module.css";
import { TablaLiquidaciones } from "../../componentes/TablaLiquidaciones";
import { GraficoMensual, type Pestana } from "../../componentes/GraficoMensual";
import { AMARILLO } from "../../componentes/pestanasGrafico";
import { VolverAlMes } from "../../componentes/VolverAlMes";
import { diaLocal, moneda, nombreMes, ultimosMeses } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { useMes } from "../../lib/useMes";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import panel from "../empresa/PanelEmpresa.module.css";
import propios from "../plataforma/Plataforma.module.css";
import { Cargando } from "../../componentes/Cargando";
import { Cifra, CifrasAnimadas } from "../../componentes/Odometro";

const delMes = (iso: string | null, mes: string) => iso !== null && diaLocal(iso).slice(0, 7) === mes;

/** 12 meses que terminan en el actual: rutas por `fechaRuta` e ingresos (neto de PAGADA) por `fecha` de pago. */
export function serieGanancias(lista: LiquidacionDTO[]) {
  return ultimosMeses(12).map((mes) => ({
    mes,
    rutas: lista.filter((l) => delMes(l.fechaRuta, mes)).length,
    ingresos: sumaNeto(lista.filter((l) => l.estado === "PAGADA" && delMes(l.fecha, mes))),
  }));
}

const pestanas: Pestana[] = [
  { id: "rutas", texto: "Rutas", series: [{ clave: "rutas", nombre: "Rutas", color: AMARILLO }], formato: String },
  { id: "ingresos", texto: "Ingresos", series: [{ clave: "ingresos", nombre: "Ingresos", color: AMARILLO }], formato: moneda },
];

function Metricas({ lista, rutas, mes }: { lista: LiquidacionDTO[]; rutas: RutaDTO[]; mes: string }) {
  const estimado = rutas.reduce((s, r) => s + (r.netoEstimado ?? 0), 0);
  const pendiente = sumaNeto(lista.filter((l) => l.estado === "PENDIENTE"));
  const pagado = sumaNeto(lista.filter((l) => l.estado === "PAGADA" && delMes(l.fecha, mes)));
  return (
    <div className={`${comun.tarjeta} ${panel.metricas}`}>
      <div className={panel.metrica}><p className={panel.rotulo}>POR COBRAR (AHORA)</p><p className={panel.dato}><Cifra texto={moneda(pendiente)} /></p></div>
      <div className={panel.metrica}><p className={panel.rotulo}>ESTIMADO EN RUTAS ACTIVAS</p><p className={panel.dato}><Cifra texto={moneda(estimado)} /></p></div>
      <div className={panel.metrica}><p className={panel.rotulo}>{`PAGADO EN ${nombreMes(mes).toUpperCase()}`}</p><p className={panel.dato}><Cifra texto={moneda(pagado)} /></p></div>
    </div>
  );
}

// 16: lo que la plataforma le debe y le pagó al transportista por sus rutas completadas (neto de comisión).
export function Ganancias() {
  const { mes, elegir } = useMes();
  const { datos, error, recargar } = useDatos(() => Promise.all([listarLiquidaciones(), obtenerPerfil(), listarRutas()]), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando forma="panel" />;
  const [lista, perfil, rutas] = datos;
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Ganancias</h1><p>Por cada ruta completada: lo cobrado, la comisión de la plataforma y lo que te transferimos. Pagamos los lunes a las 8:00.</p></div><VolverAlMes /></header>
      {!perfil.organizacion?.cuentaBancaria && (
        <p role="alert" className={propios.aviso}>Sin cuenta bancaria no te podemos pagar. <Link to="/transportista/perfil">Regístrala en tu perfil</Link></p>
      )}
      <CifrasAnimadas clave="ganancias"><Metricas lista={lista} rutas={rutas} mes={mes} /></CifrasAnimadas>
      <div className={comun.tarjeta}><h2>Actividad por mes</h2><GraficoMensual datos={serieGanancias(lista)} pestanas={pestanas} mes={mes} elegir={elegir} /></div>
      <div className={comun.tarjeta}><TablaLiquidaciones lista={lista.filter((l) => l.estado === "PENDIENTE" || delMes(l.fecha, mes))} /></div>
    </div>
  );
}
