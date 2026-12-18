import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Rectangle, ResponsiveContainer, Tooltip, XAxis, YAxis, type BarShapeProps } from "recharts";
import { useSearchParams } from "react-router";
import { mesCorto, nombreMes } from "../lib/formato";
import estilos from "./GraficoMensual.module.css";

export type Serie = { clave: string; nombre: string; color: string };
/** `formatoEje`: cómo se escribe la escala; sin él, compacta (1K). */
type Medida = { texto: string; series: Serie[]; formato: (n: number) => string; formatoEje?: (n: number) => string };
/** Qué mide el gráfico; `lateral` se muestra junto a las barras mientras la pestaña está activa.
 * `medidas`: en vez de `series`, un gráfico por medida, uno debajo del otro (cuando no comparten escala). */
export type Pestana = { id: string; texto: string; lateral?: ReactNode } & (Omit<Medida, "texto"> | { medidas: Medida[] });
type Fila = { mes: string } & Record<string, number | string>;
type Props = { datos: Fila[]; pestanas: Pestana[]; mes: string; elegir: (m: string) => void };

const compacto = new Intl.NumberFormat("es", { notation: "compact" });
const TEXTO = { fill: "var(--color-neutral-500)", fontSize: 12 };

/** Pestaña activa en `?grafico=<id>` (sobrevive a recargas y a cambiar de mes); id desconocido → la primera. */
function usePestana(pestanas: Pestana[]) {
  const [parametros, setParametros] = useSearchParams();
  const pestana = pestanas.find((p) => p.id === parametros.get("grafico")) ?? pestanas[0];
  const ver = (id: string) => setParametros((p) => {
    const nuevos = new URLSearchParams(p);
    nuevos.set("grafico", id);
    return nuevos;
  });
  return { pestana, ver };
}

/** Barras de 12 meses con pestañas por medida; el mes elegido va resaltado y se elige también con botones. */
export function GraficoMensual({ datos, pestanas, mes, elegir }: Props) {
  const { pestana, ver } = usePestana(pestanas);
  if (!pestana) return null;
  return (
    <div className={estilos.grafico}>
      {pestanas.length > 1 && (
        <div role="group" aria-label="Qué mide el gráfico" className={estilos.pestanas}>
          {pestanas.map((p) => <button key={p.id} type="button" aria-pressed={p.id === pestana.id} onClick={() => ver(p.id)}>{p.texto}</button>)}
        </div>
      )}
      <div className={estilos.cuerpo}>
        <div className={estilos.barras}>
          {"medidas" in pestana
            ? pestana.medidas.map((m) => <div key={m.texto}><p className={estilos.leyenda}>{m.texto}</p><Barras datos={datos} medida={m} mes={mes} elegir={elegir} /></div>)
            : <Barras datos={datos} medida={pestana} mes={mes} elegir={elegir} />}
          <div role="group" aria-label="Mes" className={estilos.meses}>
            {datos.map((d) => <button key={d.mes} type="button" aria-pressed={d.mes === mes} onClick={() => elegir(d.mes)}>{mesCorto(d.mes)}</button>)}
          </div>
        </div>
        {pestana.lateral && <div className={estilos.lateral}>{pestana.lateral}</div>}
      </div>
    </div>
  );
}

const resumen = (datos: Fila[], p: Medida) =>
  `${p.texto} por mes: ${datos.map((d) => `${mesCorto(d.mes)} ${p.series.map((s) => `${p.series.length > 1 ? `${s.nombre} ` : ""}${p.formato(Number(d[s.clave] ?? 0))}`).join(", ")}`).join("; ")}`;

function Barras({ datos, medida, mes, elegir }: Omit<Props, "pestanas"> & { medida: Medida }) {
  const atenuar = (b: BarShapeProps) => <Rectangle {...b} fillOpacity={(b.payload as Fila).mes === mes ? 1 : 0.4} />;
  return (
    <div role="img" aria-label={resumen(datos, medida)} className={estilos.lienzo}>
      <ResponsiveContainer width="100%" height={240} initialDimension={{ width: 600, height: 240 }}>
        <BarChart data={datos} accessibilityLayer={false} onClick={(e) => { if (typeof e.activeLabel === "string") elegir(e.activeLabel); }}>
          <CartesianGrid vertical={false} stroke="var(--color-neutral-200)" />
          <XAxis dataKey="mes" tickFormatter={mesCorto} tick={TEXTO} tickLine={false} axisLine={{ stroke: "var(--color-neutral-300)" }} />
          <YAxis tickFormatter={medida.formatoEje ?? ((n: number) => compacto.format(n))} tick={TEXTO} tickLine={false} axisLine={false} width={48} />
          <Tooltip formatter={(v) => medida.formato(Number(v))} labelFormatter={(m) => (typeof m === "string" ? nombreMes(m) : "")} cursor={{ fill: "var(--color-neutral-100)" }} />
          {medida.series.length > 1 && <Legend formatter={(t: string) => <span className={estilos.leyenda}>{t}</span>} />}
          {medida.series.map((s) => (
            <Bar key={s.clave} dataKey={s.clave} name={s.nombre} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={32} shape={atenuar} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
