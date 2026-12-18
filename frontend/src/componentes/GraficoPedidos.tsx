import { Pie, PieChart } from "recharts";
import { nombreMes } from "../lib/formato";
import { estadoPedido } from "./Insignia";
import estilos from "./GraficoMensual.module.css";

type Props = { porEstado: { estado: string; n: number }[]; activos: number; mes: string };

// Amarillo de marca y neutros, pasos elegidos para que todo par se distinga (validador de paleta);
// cancelado en rojo de acento (el vino es solo del nav). La leyenda con texto evita depender del color.
const COLOR: Record<string, string> = {
  PENDIENTE: "var(--color-neutral-200)",
  PROGRAMADO: "var(--color-neutral-400)",
  ASIGNADO: "var(--color-secondary-200)",
  EN_TRANSITO: "var(--color-secondary-500)",
  ENTREGADO: "var(--color-neutral-700)",
  EN_DEVOLUCION: "var(--color-secondary-700)",
  DEVUELTO: "var(--color-neutral-500)",
  CANCELADO: "var(--color-marca-rojo-600)",
};
// "EN TRÁNSITO" → "En tránsito", los mismos textos del filtro de Pedidos.
const texto = (estado: string) => { const t = estadoPedido(estado).texto; return t.charAt(0) + t.slice(1).toLowerCase(); };

/** Dona: pedidos del mes por estado, con los activos de ahora al centro. */
export function GraficoPedidos({ porEstado, activos, mes }: Props) {
  const datos = porEstado.filter((e) => e.n > 0).map((e) => ({ ...e, nombre: texto(e.estado), fill: COLOR[e.estado] ?? "var(--color-neutral-200)" }));
  if (datos.length === 0) return <div className={estilos.vacio}><p>{`${activos} activos ahora`}</p><p>{`Sin pedidos en ${nombreMes(mes)}`}</p></div>;
  return (
    <figure className={estilos.dona}>
      <div className={estilos.anillo}>
        <PieChart width={180} height={180} accessibilityLayer={false}>
          <Pie data={datos} dataKey="n" nameKey="nombre" innerRadius={58} outerRadius={84} paddingAngle={1} stroke="var(--color-base-blanco)" strokeWidth={2} isAnimationActive={false} />
        </PieChart>
        <p className={estilos.centro}>{`${activos} activos ahora`}</p>
      </div>
      <figcaption>
        <ul className={estilos.estados}>
          {datos.map((d) => <li key={d.estado}><span className={estilos.punto} style={{ background: d.fill }} aria-hidden="true" />{`${d.nombre} ${d.n}`}</li>)}
        </ul>
      </figcaption>
    </figure>
  );
}
