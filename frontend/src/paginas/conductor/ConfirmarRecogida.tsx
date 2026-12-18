import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { confirmarRecogida } from "../../api/operacion";
import type { ParadaRutaDTO } from "../../api/rutas";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { Cargando } from "../../componentes/Cargando";
import { useToast } from "../../componentes/Toast";
import { AVISO_ENCOLADA, enviarOEncolar, etiquetaParada } from "../../lib/confirmarOffline";
import { codigoPedido } from "../../lib/formato";
import { buscarParada, rutasConCopia } from "../../lib/rutasConCopia";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { useSesion } from "../../sesion/sesion";
import { ErrorAlCargar } from "../Errores";
import { AvisoCopia } from "./AvisoCopia";
import { CampoFoto, useFoto } from "./CampoFoto";
import estilos from "./Formulario.module.css";

/** Valida el conteo y arma lo que se envía (la nota es obligatoria si los bultos no coinciden). */
function cuerpoRecogida(esperados: number, { conteo, nota, foto }: { conteo: string; nota: string; foto: string | null }) {
  const bultos = Number(conteo);
  if (conteo.trim() === "" || !Number.isInteger(bultos) || bultos < 0) throw new Error("Indica cuántos bultos recogiste");
  const texto = nota.trim();
  if (bultos !== esperados && !texto) throw new Error("Explica la diferencia de bultos");
  return { bultos, ...(texto && { nota: texto }), ...(foto && { foto }) };
}

function Formulario({ p, rutaId }: { p: ParadaRutaDTO; rutaId: number }) {
  const navegar = useNavigate();
  const toast = useToast();
  const { usuario } = useSesion();
  const esperados = p.bultos ?? 0;
  const [conteo, setConteo] = useState(String(esperados));
  const [nota, setNota] = useState("");
  const f = useFoto();
  const { error, cargando, enviar } = useEnvio(async () => {
    const cuerpo = cuerpoRecogida(esperados, { conteo, nota, foto: f.foto });
    const datos = { tipo: "RECOGIDA" as const, pedidoId: p.pedidoId, rutaId, etiqueta: etiquetaParada(p), cuerpo };
    const resultado = await enviarOEncolar(usuario!.id, datos, () => confirmarRecogida(p.pedidoId, cuerpo));
    toast(resultado === "encolada" ? AVISO_ENCOLADA : `Recogida de ${codigoPedido(p.pedidoId)} confirmada`);
    void navegar("/conductor");
  });
  const distinto = conteo !== String(esperados);
  return (
    <form className={estilos.formulario} onSubmit={enviar} noValidate>
      <Campo etiqueta="Bultos recogidos" type="number" inputMode="numeric" min={0} value={conteo} onChange={(e) => setConteo(e.target.value)} />
      <Campo etiqueta={distinto ? "Nota" : "Nota (opcional)"} value={nota} maxLength={255} onChange={(e) => setNota(e.target.value)} />
      <CampoFoto f={f} etiqueta="Foto de la carga (opcional)" />
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      <div className={estilos.botones}>
        <Link className={estilos.cancelar} to="/conductor">Cancelar</Link>
        <Boton type="submit" cargando={cargando} disabled={f.reduciendo}>Confirmar recogida</Boton>
      </div>
    </form>
  );
}

// RF-07.7: al recoger, el conductor cuenta los bultos y puede dejar nota y foto.
export function ConfirmarRecogida() {
  const { rutaId, pedidoId } = useParams();
  const { datos, error, recargar } = useDatos(() => rutasConCopia(), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const parada = buscarParada(datos.rutas, { rutaId, pedidoId, tipo: "RECOGIDA" });
  if (!parada) return <p>Parada no encontrada</p>;
  return (
    <div className={estilos.pagina}>
      <AvisoCopia copiaDe={datos.copiaDe} />
      <header><h1>Confirmar recogida</h1><p>{`${codigoPedido(parada.pedidoId)} · ${parada.contacto.empresa}`}</p></header>
      <div className={estilos.columnas}>
        <Formulario p={parada} rutaId={Number(rutaId)} />
        <aside className={estilos.resumen} aria-label="Punto de recogida"><h2>Recoger en</h2><span>{parada.direccion}</span></aside>
      </div>
    </div>
  );
}
