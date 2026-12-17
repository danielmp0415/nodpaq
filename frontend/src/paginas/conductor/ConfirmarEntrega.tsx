import { useRef, useState, type ChangeEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { confirmarEntrega } from "../../api/operacion";
import { ErrorApi } from "../../api/cliente";
import { type ParadaRutaDTO } from "../../api/rutas";
import { rutasConCopia } from "../../lib/rutasConCopia";
import { AvisoCopia } from "./AvisoCopia";
import { AVISO_ENCOLADA, enviarOEncolar, etiquetaParada } from "../../lib/confirmarOffline";
import { useSesion } from "../../sesion/sesion";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { CampoCodigo } from "../../componentes/CampoCodigo";
import { useToast } from "../../componentes/Toast";
import { codigoPedido, hora } from "../../lib/formato";
import { reducirFoto } from "../../lib/reducirFoto";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { ErrorAlCargar } from "../Errores";
import { carga } from "./RutaDeHoy";
import estilos from "./Formulario.module.css";
import { Cargando } from "../../componentes/Cargando";

type Valores = { recibidoPor: string; codigo: string; bultos: boolean; nota: string };
const INICIAL: Valores = { recibidoPor: "", codigo: "", bultos: true, nota: "" };

type Destino = { p: ParadaRutaDTO; rutaId: number; usuarioId: number };

async function entregar({ p, rutaId, usuarioId }: Destino, v: Valores, foto: string | null) {
  if (!v.recibidoPor.trim()) throw new Error("Indica quién recibió");
  if (!/^\d{6}$/.test(v.codigo)) throw new Error("Escribe el código de 6 dígitos");
  const nota = v.nota.trim();
  const cuerpo = { codigo: v.codigo, recibidoPor: v.recibidoPor.trim(), bultosCompletos: v.bultos, ...(nota && { nota }), ...(foto && { foto }) };
  const datos = { tipo: "ENTREGA" as const, pedidoId: p.pedidoId, rutaId, etiqueta: etiquetaParada(p), cuerpo };
  try {
    return await enviarOEncolar(usuarioId, datos, () => confirmarEntrega(p.pedidoId, cuerpo));
  } catch (e) {
    if (e instanceof ErrorApi && e.status === 422) throw new Error("Código incorrecto, pídelo de nuevo a quien recibe", { cause: e });
    throw e;
  }
}

// La foto se reduce al elegirla; si falla, la entrega sigue pudiendo confirmarse sin foto.
function useFoto() {
  const [foto, setFoto] = useState<string | null>(null);
  const [errorFoto, setErrorFoto] = useState("");
  const [reduciendo, setReduciendo] = useState(false);
  const ultima = useRef(0); // solo cuenta la última foto elegida
  const elegir = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    const n = ++ultima.current;
    const vigente = () => n === ultima.current;
    setErrorFoto("");
    setReduciendo(true);
    reducirFoto(archivo)
      .then((url) => vigente() && setFoto(url), () => vigente() && (setFoto(null), setErrorFoto("No se pudo procesar la foto, intenta con otra")))
      .finally(() => vigente() && setReduciendo(false));
  };
  return { foto, errorFoto, reduciendo, elegir };
}

function Resumen({ p }: { p: ParadaRutaDTO }) {
  return (
    <aside className={estilos.resumen} aria-label="Resumen de la parada">
      <h2>Entrega</h2>
      <strong>{p.contacto.empresa}</strong>
      {p.contacto.nombre && <span>{`Recibe: ${p.contacto.nombre}`}</span>}
      <span>{p.direccion}</span>
      <dl>
        <div><dt>PEDIDO</dt><dd>{codigoPedido(p.pedidoId)}</dd></div>
        <div><dt>HORA ESTIMADA</dt><dd>{p.horaEstimada ? hora(p.horaEstimada) : "—"}</dd></div>
        <div><dt>CARGA</dt><dd>{carga(p)}</dd></div>
      </dl>
      <p className={estilos.nota}>Al confirmar, el cliente recibe un correo con la hora, quién recibió y la foto.</p>
    </aside>
  );
}

function CampoFoto({ f }: { f: ReturnType<typeof useFoto> }) {
  return (
    <div className={estilos.grupo}>
      <label htmlFor="foto">Agregar foto del recibido (opcional)</label>
      <input id="foto" type="file" accept="image/jpeg,image/png" capture="environment" onChange={f.elegir} />
      {f.errorFoto && <p role="alert" className={estilos.error}>{f.errorFoto}</p>}
      {f.foto && <img className={estilos.vista} src={f.foto} alt="Vista previa de la foto" />}
    </div>
  );
}

function Campos({ v, cambiar, f }: { v: Valores; cambiar: (c: Partial<Valores>) => void; f: ReturnType<typeof useFoto> }) {
  return (
    <>
      <Campo etiqueta="Recibido por" value={v.recibidoPor} maxLength={100} autoComplete="off" onChange={(e) => cambiar({ recibidoPor: e.target.value })} />
      <div className={estilos.grupo}>
        <span className={estilos.rotulo}>Código de entrega</span>
        <CampoCodigo etiqueta="Código de entrega" valor={v.codigo} alCambiar={(codigo) => cambiar({ codigo })} />
      </div>
      <label className={estilos.casilla}>
        <input type="checkbox" checked={v.bultos} onChange={(e) => cambiar({ bultos: e.target.checked })} />
        Se entregaron los bultos completos
      </label>
      <CampoFoto f={f} />
      <div className={estilos.grupo}>
        <label htmlFor="nota">Nota para el cliente (opcional)</label>
        <textarea id="nota" value={v.nota} maxLength={255} rows={3} onChange={(e) => cambiar({ nota: e.target.value })} />
      </div>
    </>
  );
}

function Formulario({ p, rutaId }: { p: ParadaRutaDTO; rutaId: number }) {
  const navegar = useNavigate();
  const toast = useToast();
  const { usuario } = useSesion();
  const [v, setV] = useState(INICIAL);
  const f = useFoto();
  const { error, cargando, enviar } = useEnvio(async () => {
    const resultado = await entregar({ p, rutaId, usuarioId: usuario!.id }, v, f.foto);
    toast(resultado === "encolada" ? AVISO_ENCOLADA : `Entrega de ${codigoPedido(p.pedidoId)} confirmada`);
    void navegar("/conductor");
  });
  return (
    <form className={estilos.formulario} onSubmit={enviar} noValidate>
      <Campos v={v} cambiar={(c) => setV((a) => ({ ...a, ...c }))} f={f} />
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      <div className={estilos.botones}>
        <Link className={estilos.cancelar} to="/conductor">Cancelar</Link>
        <Boton type="submit" cargando={cargando} disabled={f.reduciendo}>Confirmar entrega</Boton>
      </div>
    </form>
  );
}

// 13c: el conductor confirma la entrega con el código que le da quien recibe.
export function ConfirmarEntrega() {
  const { rutaId, pedidoId } = useParams();
  const { datos, error, recargar } = useDatos(() => rutasConCopia(), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const parada = datos.rutas.find((r) => String(r.id) === rutaId)?.paradas.find((p) => p.tipo === "ENTREGA" && String(p.pedidoId) === pedidoId);
  if (!parada) return <p>Parada no encontrada</p>;
  return (
    <div className={estilos.pagina}>
      <AvisoCopia copiaDe={datos.copiaDe} />
      <header><h1>Confirmar entrega</h1><p>{`${codigoPedido(parada.pedidoId)} · ${parada.contacto.empresa}`}</p></header>
      <div className={estilos.columnas}><Formulario p={parada} rutaId={Number(rutaId)} /><Resumen p={parada} /></div>
    </div>
  );
}
