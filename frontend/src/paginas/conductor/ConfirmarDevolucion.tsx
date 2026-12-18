import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { confirmarDevolucion } from "../../api/operacion";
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
import estilos from "./Formulario.module.css";

function Formulario({ p, rutaId }: { p: ParadaRutaDTO; rutaId: number }) {
  const navegar = useNavigate();
  const toast = useToast();
  const { usuario } = useSesion();
  const [recibidoPor, setRecibidoPor] = useState("");
  const { error, cargando, enviar } = useEnvio(async () => {
    if (!recibidoPor.trim()) throw new Error("Indica quién recibió la carga");
    const cuerpo = { recibidoPor: recibidoPor.trim() };
    const datos = { tipo: "DEVOLUCION" as const, pedidoId: p.pedidoId, rutaId, etiqueta: etiquetaParada(p), cuerpo };
    const resultado = await enviarOEncolar(usuario!.id, datos, () => confirmarDevolucion(p.pedidoId, cuerpo));
    toast(resultado === "encolada" ? AVISO_ENCOLADA : `Devolución de ${codigoPedido(p.pedidoId)} confirmada`);
    void navegar("/conductor");
  });
  return (
    <form className={estilos.formulario} onSubmit={enviar} noValidate>
      <Campo etiqueta="Recibido por" value={recibidoPor} maxLength={100} autoComplete="off" onChange={(e) => setRecibidoPor(e.target.value)} />
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      <div className={estilos.botones}>
        <Link className={estilos.cancelar} to="/conductor">Cancelar</Link>
        <Boton type="submit" cargando={cargando}>Confirmar devolución</Boton>
      </div>
    </form>
  );
}

// RF-07.6: la carga que no se entregó vuelve al punto de recogida.
export function ConfirmarDevolucion() {
  const { rutaId, pedidoId } = useParams();
  const { datos, error, recargar } = useDatos(() => rutasConCopia(), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const parada = buscarParada(datos.rutas, { rutaId, pedidoId, tipo: "DEVOLUCION" });
  if (!parada) return <p>Parada no encontrada</p>;
  return (
    <div className={estilos.pagina}>
      <AvisoCopia copiaDe={datos.copiaDe} />
      <header><h1>Confirmar devolución</h1><p>{`${codigoPedido(parada.pedidoId)} · ${parada.contacto.empresa}`}</p></header>
      <div className={estilos.columnas}>
        <Formulario p={parada} rutaId={Number(rutaId)} />
        <aside className={estilos.resumen} aria-label="Punto de recogida"><h2>Devolver en</h2><span>{parada.direccion}</span></aside>
      </div>
    </div>
  );
}
