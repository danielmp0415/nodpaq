import estilos from "./Cargando.module.css";

type Forma = "pagina" | "panel" | "tabla";
type Props = { forma?: Forma; filas?: number };

const Hueso = ({ ancho }: { ancho?: string }) => <span className={estilos.hueso} style={ancho ? { width: ancho } : undefined} />;

const ANCHOS = ["70%", "55%", "80%", "62%", "74%", "58%"];

const Filas = ({ n }: { n: number }) => (
  <div className={estilos.tarjeta}>
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className={estilos.fila}><Hueso ancho="64px" /><Hueso ancho={ANCHOS[i % ANCHOS.length]} /><Hueso ancho="72px" /><Hueso ancho="56px" /></div>
    ))}
  </div>
);

const Metricas = () => (
  <div className={estilos.metricas}>
    {[0, 1, 2].map((i) => <div key={i} className={estilos.tarjeta}><Hueso ancho="40%" /><span className={estilos.cifra} /><Hueso ancho="65%" /></div>)}
  </div>
);

// Mientras llegan los datos se ve la forma de la pantalla con un brillo suave: no salta al cargar.
export function Cargando({ forma = "pagina", filas = 5 }: Props) {
  return (
    <div className={estilos.cargando} role="status">
      <span className="solo-lector">Cargando…</span>
      {forma !== "tabla" && <div className={estilos.encabezado} aria-hidden="true"><span className={estilos.titulo} /><Hueso ancho="38%" /></div>}
      <div aria-hidden="true" className={estilos.cuerpo}>
        {forma === "panel" && <Metricas />}
        <Filas n={filas} />
      </div>
    </div>
  );
}
