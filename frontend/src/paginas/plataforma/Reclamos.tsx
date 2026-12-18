import { useState } from "react";
import { Link } from "react-router";
import { listarReclamos, resolverReclamo, TIPOS_RECLAMO, type ReclamoListado } from "../../api/reclamos";
import { Boton } from "../../componentes/Boton";
import { Cargando } from "../../componentes/Cargando";
import cabecera from "../../componentes/Encabezado.module.css";
import { Insignia } from "../../componentes/Insignia";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { fechaCorta } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import comun from "../empresa/Pedidos.module.css";
import { EvidenciaReclamo } from "../transportista/EvidenciaReclamo";
import { FiltroEstado } from "./FiltroEstado";
import propios from "./Plataforma.module.css";

type Vista = "ABIERTO" | "TODOS";
const PESTANAS: { estado: Vista; texto: string }[] = [{ estado: "ABIERTO", texto: "Abiertos" }, { estado: "TODOS", texto: "Todos" }];

function Resolver({ r, alCerrar, alResolver }: { r: ReclamoListado; alCerrar: () => void; alResolver: (n: ReclamoListado) => void }) {
  const [nota, setNota] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    if (!nota.trim()) throw new Error("Escribe la nota de resolución");
    alResolver(await resolverReclamo(r.id, nota.trim()));
  });
  return (
    <Modal titulo={`Resolver el reclamo de ${r.codigo}`} abierto alCerrar={alCerrar}>
      <form className={propios.formulario} onSubmit={enviar}>
        <p className={propios.mensaje}>{r.detalle}</p>
        <EvidenciaReclamo r={r} />
        <p className={propios.nota}>{r.respuesta ? `Transportista: ${r.respuesta.texto}` : "El transportista aún no responde"}</p>
        <label htmlFor="nota-reclamo">Nota para el cliente</label>
        <textarea id="nota-reclamo" value={nota} maxLength={255} rows={3} onChange={(e) => setNota(e.target.value)} />
        {error && <p role="alert" className={propios.error}>{error}</p>}
        <div className={propios.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Marcar resuelto</Boton>
        </div>
      </form>
    </Modal>
  );
}

const Fila = ({ r, resolver }: { r: ReclamoListado; resolver: () => void }) => (
  <tr>
    <td><Link to={`/plataforma/pedidos/${r.pedidoId}`} className={comun.enlace}>{r.codigo}</Link></td>
    <td>{r.empresa}</td>
    <td>{TIPOS_RECLAMO[r.tipo]}</td>
    <td>{r.detalle}</td>
    <td className={comun.mono}>{fechaCorta(r.creadoEn)}</td>
    <td><Insignia tono={r.estado === "ABIERTO" ? "secundario" : "exito"} texto={r.estado} /></td>
    <td className={comun.derecha}>{r.estado === "ABIERTO" ? <Boton type="button" variante="secundario" onClick={resolver}>Resolver</Boton> : r.notaResolucion}</td>
  </tr>
);

function Tabla({ lista, resolver }: { lista: ReclamoListado[]; resolver: (r: ReclamoListado) => void }) {
  if (lista.length === 0) return <p className={propios.nota}>No hay reclamos.</p>;
  return (
    <table className={comun.tabla} aria-label="Reclamos">
      <thead><tr><th>Pedido</th><th>Empresa</th><th>Tipo</th><th>Detalle</th><th>Abierto</th><th>Estado</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
      <tbody>{lista.map((r) => <Fila key={r.id} r={r} resolver={() => resolver(r)} />)}</tbody>
    </table>
  );
}

// RF-02.9: reclamos de los clientes por faltante o daño; se responden con una nota que el cliente ve en su pedido.
export function Reclamos() {
  const [vista, setVista] = useState<Vista>("ABIERTO");
  const [elegido, setElegido] = useState<ReclamoListado | null>(null);
  const [cambios, setCambios] = useState<Record<number, ReclamoListado>>({});
  const avisar = useToast();
  const { datos, error, recargar } = useDatos(listarReclamos, []);
  const todos = (datos ?? []).map((r) => cambios[r.id] ?? r);
  const de = (v: Vista) => todos.filter((r) => v === "TODOS" || r.estado === v);
  const resuelto = (n: ReclamoListado) => { setCambios((c) => ({ ...c, [n.id]: n })); setElegido(null); avisar("Reclamo resuelto"); };
  return (
    <div className={propios.pagina}>
      <header className={cabecera.encabezado}><div><h1>Reclamos</h1><p>Faltantes y daños que reportan los clientes hasta 72 h después de la entrega.</p></div></header>
      <FiltroEstado rotulo="Estado del reclamo" opciones={PESTANAS} actual={vista} cambiar={setVista} cuenta={(v) => de(v).length} />
      {error ? <ErrorAlCargar mensaje={error} reintentar={recargar} /> : !datos ? <Cargando forma="tabla" /> : <div className={comun.tarjeta}><Tabla lista={de(vista)} resolver={setElegido} /></div>}
      {elegido && <Resolver r={elegido} alCerrar={() => setElegido(null)} alResolver={resuelto} />}
    </div>
  );
}
