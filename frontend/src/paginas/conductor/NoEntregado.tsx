import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { registrarNoEntrega } from "../../api/operacion";
import type { ParadaRutaDTO } from "../../api/rutas";
import type { MotivoNoEntrega } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Cargando } from "../../componentes/Cargando";
import { useToast } from "../../componentes/Toast";
import { AVISO_ENCOLADA, enviarOEncolar, etiquetaParada } from "../../lib/confirmarOffline";
import { codigoPedido, MOTIVOS_NO_ENTREGA } from "../../lib/formato";
import { buscarParada, rutasConCopia } from "../../lib/rutasConCopia";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { useSesion } from "../../sesion/sesion";
import { ErrorAlCargar } from "../Errores";
import { AvisoCopia } from "./AvisoCopia";
import { CampoFoto, useFoto } from "./CampoFoto";
import estilos from "./Formulario.module.css";

type Valores = { motivo: MotivoNoEntrega | null; nota: string };
type Destino = { p: ParadaRutaDTO; rutaId: number; usuarioId: number };

function registrar({ p, rutaId, usuarioId }: Destino, v: Valores, foto: string | null) {
  if (!v.motivo) throw new Error("Elige el motivo");
  const nota = v.nota.trim();
  if (v.motivo === "OTRO" && !nota) throw new Error("Explica por qué no se pudo entregar");
  const cuerpo = { motivo: v.motivo, ...(nota && { nota }), ...(foto && { foto }) };
  const datos = { tipo: "NO_ENTREGA" as const, pedidoId: p.pedidoId, rutaId, etiqueta: etiquetaParada(p), cuerpo };
  return enviarOEncolar(usuarioId, datos, () => registrarNoEntrega(p.pedidoId, cuerpo));
}

function Motivos({ v, cambiar }: { v: Valores; cambiar: (c: Partial<Valores>) => void }) {
  return (
    <fieldset className={estilos.opciones}>
      <legend>¿Por qué no se pudo entregar?</legend>
      {(Object.keys(MOTIVOS_NO_ENTREGA) as MotivoNoEntrega[]).map((m) => (
        <label key={m}><input type="radio" name="motivo" checked={v.motivo === m} onChange={() => cambiar({ motivo: m })} />{MOTIVOS_NO_ENTREGA[m]}</label>
      ))}
    </fieldset>
  );
}

function Formulario({ p, rutaId }: { p: ParadaRutaDTO; rutaId: number }) {
  const navegar = useNavigate();
  const toast = useToast();
  const { usuario } = useSesion();
  const [v, setV] = useState<Valores>({ motivo: null, nota: "" });
  const f = useFoto();
  const cambiar = (c: Partial<Valores>) => setV((a) => ({ ...a, ...c }));
  const { error, cargando, enviar } = useEnvio(async () => {
    const resultado = await registrar({ p, rutaId, usuarioId: usuario!.id }, v, f.foto);
    toast(resultado === "encolada" ? AVISO_ENCOLADA : `${codigoPedido(p.pedidoId)}: la carga vuelve al origen al final de la ruta`);
    void navegar("/conductor");
  });
  return (
    <form className={estilos.formulario} onSubmit={enviar} noValidate>
      <Motivos v={v} cambiar={cambiar} />
      <div className={estilos.grupo}>
        <label htmlFor="nota">{v.motivo === "OTRO" ? "Nota" : "Nota (opcional)"}</label>
        <textarea id="nota" value={v.nota} maxLength={255} rows={3} onChange={(e) => cambiar({ nota: e.target.value })} />
      </div>
      <CampoFoto f={f} etiqueta="Foto del lugar (opcional)" />
      {error && <p role="alert" className={estilos.error}>{error}</p>}
      <div className={estilos.botones}>
        <Link className={estilos.cancelar} to="/conductor">Cancelar</Link>
        <Boton type="submit" cargando={cargando} disabled={f.reduciendo}>Registrar no entrega</Boton>
      </div>
    </form>
  );
}

// RF-07.6: la carga no se pudo entregar; vuelve al punto de recogida al final de la ruta.
export function NoEntregado() {
  const { rutaId, pedidoId } = useParams();
  const { datos, error, recargar } = useDatos(() => rutasConCopia(), []);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const parada = buscarParada(datos.rutas, { rutaId, pedidoId, tipo: "ENTREGA" });
  if (!parada) return <p>Parada no encontrada</p>;
  return (
    <div className={estilos.pagina}>
      <AvisoCopia copiaDe={datos.copiaDe} />
      <header><h1>No se pudo entregar</h1><p>{`${codigoPedido(parada.pedidoId)} · ${parada.contacto.empresa}. La carga vuelve al origen al final de la ruta y el envío se cobra completo.`}</p></header>
      <Formulario p={parada} rutaId={Number(rutaId)} />
    </div>
  );
}
