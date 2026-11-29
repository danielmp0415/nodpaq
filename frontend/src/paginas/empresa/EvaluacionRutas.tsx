import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import type { Candidata, Evaluacion, PedidoDTO } from "../../api/tipos";
import linea from "../../assets/linea-consolidacion.svg";
import { Boton } from "../../componentes/Boton";
import { codigoPedido, fechaCorta, kg, km, m3, moneda, segundos } from "../../lib/formato";
import estilos from "./NuevoPedido.module.css";

type Textos = [titulo: string, detalle?: string];
type Motivo = NonNullable<Candidata["motivo"]>;

const MOTIVOS: Record<Motivo, (c: Candidata, p: PedidoDTO) => Textos> = {
  CAPACIDAD_VOLUMEN: (c, p) => ["Excede volumen disponible", `Libre: ${m3(c.libreVolumenM3)} · tu pedido: ${m3(p.volumenM3)}`],
  CAPACIDAD_PESO: (c, p) => ["Excede peso disponible", `Libre: ${kg(c.librePesoKg)} · tu pedido: ${kg(p.pesoKg)}`],
  PARADAS: () => ["La ruta ya tiene el máximo de paradas"],
  DESVIO: (c) => ["Desvío mayor al umbral", `Insertarlo añade +${km(c.deltaKm ?? 0)}`],
  HORARIO: () => ["No cumple el horario", "Rompería la ventana de recogida de otro pedido o terminaría después de las 22:00"],
};

function textos(c: Candidata, p: PedidoDTO): Textos {
  const insercion = `+${km(c.deltaKm ?? 0)} · +${moneda(c.costoInsercion ?? 0)}`;
  if (c.resultado === "GANADORA") return [`${insercion} de costo de inserción`, "Menor aumento de costo entre las rutas válidas"];
  if (c.resultado === "VALIDA") return [`Opción válida · ${insercion}`];
  return c.motivo ? MOTIVOS[c.motivo](c, p) : ["Descartada"];
}

type PropsEncabezado = { fecha: string; candidatas?: number; codigo?: string };

function Encabezado({ fecha, candidatas, codigo = "tu pedido" }: PropsEncabezado) {
  const cuantas = candidatas === undefined ? "" : ` · ${candidatas} ${candidatas === 1 ? "RUTA CANDIDATA" : "RUTAS CANDIDATAS"}`;
  return (
    <div className={estilos.motor}>
      <img src={linea} alt="" width={120} height={40} />
      <div>
        <p className={estilos.subtitulo}>Buscando la ruta más barata para <span className={estilos.mono}>{codigo}</span></p>
        <p className={estilos.rotulo}>{`FECHA COMPATIBLE: ${fechaCorta(fecha).toUpperCase()}${cuantas}`}</p>
      </div>
    </div>
  );
}

const Titulo = () => (
  <header><h1>Evaluando rutas</h1><p>Comparamos tu pedido con las rutas que salen en una fecha compatible.</p></header>
);

// 07a0: mientras el backend evalúa (se muestra en Nuevo pedido durante el envío).
export function EvaluandoRutas({ fecha }: { fecha: string }) {
  return (
    <div className={estilos.pagina}>
      <Titulo />
      <section className={`${estilos.tarjeta} ${estilos.evaluacion}`} aria-busy="true">
        <Encabezado fecha={fecha} />
        {[0, 1, 2].map((i) => <div key={i} className={`${estilos.candidata} ${estilos.esqueleto}`}><span /><span /><span /></div>)}
        <p className={estilos.duracion}>Evaluando rutas con fecha compatible…</p>
      </section>
    </div>
  );
}

function FilaCandidata({ c, pedido }: { c: Candidata; pedido: PedidoDTO }) {
  const [titulo, detalle] = textos(c, pedido);
  const descartada = c.resultado === "DESCARTADA";
  return (
    <div className={`${estilos.candidata} ${c.resultado === "GANADORA" ? estilos.ganadora : ""}`}>
      <span className={descartada ? estilos.tachada : estilos.opcion}>Opción {c.opcion}</span>
      <div className={estilos.motivo}>
        <p className={descartada ? estilos.rechazo : undefined}>{titulo}</p>
        {detalle && <p className={estilos.detalle}>{detalle}</p>}
      </div>
      {c.resultado === "GANADORA" ? <span className={estilos.insigniaGanadora}>GANADORA</span>
        : <span className={estilos.resultado}>{descartada ? "DESCARTADA" : "VÁLIDA"}</span>}
    </div>
  );
}

type Estado = { evaluacion: Evaluacion; pedido: PedidoDTO } | null;

// 07a: la evaluación solo vive en el state de la navegación; al recargar se pasa a 07b.
export function EvaluacionRutas() {
  const { id } = useParams();
  const estado = useLocation().state as Estado;
  const navegar = useNavigate();
  const asignado = `/empresa/pedidos/${id}/asignado`;
  if (!estado?.evaluacion) return <Navigate to={asignado} replace />;
  const { evaluacion, pedido } = estado;
  return (
    <div className={estilos.pagina}>
      <Titulo />
      <section className={`${estilos.tarjeta} ${estilos.evaluacion}`}>
        <Encabezado fecha={pedido.fechaRecogida} candidatas={evaluacion.candidatas.length} codigo={codigoPedido(pedido.id)} />
        {evaluacion.candidatas.map((c) => <FilaCandidata key={c.opcion} c={c} pedido={pedido} />)}
        {evaluacion.rutaNueva && <p className={estilos.rutaNueva}>Creamos una ruta nueva para tu pedido</p>}
        <div className={estilos.pieEvaluacion}>
          <p className={estilos.duracion}>Evaluación completada en {segundos(evaluacion.duracionMs)}</p>
          <Boton onClick={() => void navegar(asignado, { state: { nuevo: true } })}>Continuar</Boton>
        </div>
      </section>
    </div>
  );
}
