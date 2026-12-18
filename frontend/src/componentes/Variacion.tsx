import { mesActual, nombreMes } from "../lib/formato";
import estilos from "../paginas/transportista/Rutas.module.css";

type Fila = { mes: string } & Record<string, number | string>;
type Props = { serie: Fila[]; clave: string; mes: string; prefijo?: string };

/** "↑ 12 % vs. noviembre": cuánto cambió `clave` frente al mes anterior de la serie. Nada si no hay mes anterior o fue cero. */
export function Variacion({ serie, clave, mes, prefijo = "" }: Props) {
  const i = serie.findIndex((f) => f.mes === mes);
  const previa = serie[i - 1];
  const antes = Number(previa?.[clave] ?? 0);
  if (!previa || antes <= 0) return null;
  const cambio = Math.round(((Number(serie[i]?.[clave]) - antes) / antes) * 100);
  // El mes en curso va a medias: se aclara que el anterior está completo.
  const contra = `${mes === mesActual() ? "todo " : ""}${nombreMes(previa.mes)}`;
  const texto = cambio === 0 ? `Igual que en ${contra}` : `${cambio > 0 ? "↑" : "↓"} ${Math.abs(cambio)} % vs. ${contra}`;
  return <p className={estilos.nota}>{prefijo + texto}</p>;
}
