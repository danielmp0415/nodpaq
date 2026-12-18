import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { mensajeDeError } from "../../api/cliente";
import { cotizarPedido, crearPedido } from "../../api/pedidos";
import { obtenerPerfil } from "../../api/perfil";
import { listarSucursales, puntoDe } from "../../api/sucursales";
import type { Cotizacion, Horario, NuevoPedido as Pedido, Punto } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { BotonCamion, type FaseCamion } from "../../componentes/BotonCamion";
import { Campo } from "../../componentes/Campo";
import { CampoDireccion } from "../../componentes/CampoDireccion";
import { MapaPuntos, type PuntoMapa } from "../../componentes/MapaPuntos";
import { codigoPedido, fechaCorta, fechaLarga, hora, kg, m3, moneda, ventana } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import estilos from "./NuevoPedido.module.css";

const HORAS = { recogidaDesde: "Recoger desde", recogidaHasta: "Recoger hasta", entregaDesde: "Entregar desde", entregaHasta: "Entregar hasta" } as const;
type CampoHora = keyof typeof HORAS;
export type Valores = Record<"peso" | "volumen" | "bultos" | "fecha" | "descripcion" | "nombre" | "telefono" | "correo" | CampoHora, string>;
export const VACIO: Valores = {
  peso: "", volumen: "", bultos: "", fecha: "", descripcion: "", nombre: "", telefono: "", correo: "",
  recogidaDesde: "", recogidaHasta: "", entregaDesde: "", entregaHasta: "",
};
type Formulario = { origen: Punto | null; destino: Punto | null; valores: Valores };
export type Errores = Partial<Record<"origen" | "destino" | "peso" | "volumen" | "bultos" | "fecha" | "nombre" | "telefono", string>>;
const TELEFONO = /^[0-9+\-() ]{7,20}$/; // el mismo del backend

// Mañana, o pasado mañana desde las 18:00; en hora local (nunca new Date("YYYY-MM-DD")).
export function fechaMinima(ahora = new Date()): string {
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + (ahora.getHours() >= 18 ? 2 : 1));
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

// Lo que hace falta para cotizar; quién recibe solo se exige al crear.
function validarCarga({ origen, destino, valores: v }: Formulario, minima: string): Errores {
  const e: Errores = {};
  if (!origen) e.origen = "Elige el origen";
  if (!destino) e.destino = "Elige el destino";
  if (!(Number(v.peso) > 0)) e.peso = "Escribe un peso mayor que 0";
  if (!(Number(v.volumen) > 0)) e.volumen = "Escribe un volumen mayor que 0";
  if (!(Number.isInteger(Number(v.bultos)) && Number(v.bultos) >= 1)) e.bultos = "Escribe al menos 1 bulto";
  if (v.fecha < minima) e.fecha = `La fecha mínima es ${fechaLarga(minima)}`;
  return e;
}

export function validarDestinatario(v: Valores): Errores {
  const e: Errores = {};
  if (!v.nombre.trim()) e.nombre = "Escribe el nombre de quien recibe";
  if (!TELEFONO.test(v.telefono.trim())) e.telefono = "Escribe un teléfono válido";
  return e;
}

export const validar = (f: Formulario, minima: string): Errores => ({ ...validarCarga(f, minima), ...validarDestinatario(f.valores) });

const aCarga = ({ origen, destino, valores: v }: Formulario): Omit<Pedido, "destinatario"> => ({
  origen: origen as Punto, destino: destino as Punto, pesoKg: Number(v.peso), volumenM3: Number(v.volumen),
  bultos: Number(v.bultos), fechaRecogida: v.fecha, ...(v.descripcion.trim() && { descripcion: v.descripcion.trim() }),
  ...(conHorario(v) && { horario: horarioDe(v) }),
});
const camposHora = Object.keys(HORAS) as CampoHora[];
export const conHorario = (v: Valores) => camposHora.some((k) => v[k] !== "");
export const horarioDe = (v: Valores): Horario => Object.fromEntries(camposHora.filter((k) => v[k]).map((k) => [k, v[k]]));
const aPedido = (f: Formulario): Pedido => ({
  ...aCarga(f), destinatario: destinatarioDe(f.valores),
});
export const destinatarioDe = (v: Valores) => ({
  nombre: v.nombre.trim(), telefono: v.telefono.trim(), ...(v.correo.trim() && { correo: v.correo.trim() }),
});

/** Una cotización vale mientras el formulario no cambie. */
type Cotizada = { clave: string; datos: Cotizacion };
const claveDe = (f: Formulario) => JSON.stringify(aCarga(f));

export type Enlazar = (nombre: keyof Valores) => { value: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void };

/** Estado de los campos de texto del formulario. */
export function useValores(inicial: Valores) {
  const [valores, setValores] = useState<Valores>(inicial);
  const enlazar: Enlazar = (nombre) => ({
    value: valores[nombre],
    onChange: (e) => setValores((v) => ({ ...v, [nombre]: e.target.value })),
  });
  return { valores, enlazar };
}

// La sucursal del usuario (fija); su dirección precarga el origen hasta que el usuario lo cambie.
function useFormulario() {
  const sucursal = useDatos(async () => {
    const [perfil, sucursales] = await Promise.all([obtenerPerfil(), listarSucursales()]);
    return sucursales.find((s) => s.id === perfil.sucursal?.id) ?? null;
  }, []);
  const [origen, setOrigen] = useState<Punto | null | undefined>(undefined);
  const [destino, setDestino] = useState<Punto | null>(null);
  const { valores, enlazar } = useValores({ ...VACIO, fecha: fechaMinima() });
  const f: Formulario = { origen: origen === undefined ? puntoDe(sucursal.datos) : origen, destino, valores };
  return { f, sucursal, setOrigen, setDestino, enlazar };
}

// Vista previa: precio estimado, hora estimada de recogida y las ventanas.
function useCotizar(f: Formulario, setErrores: (e: Errores) => void) {
  const [cotizada, setCotizada] = useState<Cotizada | null>(null);
  const [estado, setEstado] = useState({ cotizando: false, errorCotizar: "" });
  const cotizar = () => {
    const nuevos = validarCarga(f, fechaMinima());
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;
    const clave = claveDe(f);
    setEstado({ cotizando: true, errorCotizar: "" });
    cotizarPedido(aCarga(f)).then(
      (datos) => { setCotizada({ clave, datos }); setEstado({ cotizando: false, errorCotizar: "" }); },
      (err: unknown) => setEstado({ cotizando: false, errorCotizar: mensajeDeError(err) }),
    );
  };
  const vigente = cotizada?.clave === claveDe(f) ? cotizada.datos : null;
  return { cotizacion: vigente, cotizar, ...estado };
}

/** Duraciones de la animación del botón (ms). Las pruebas las ponen en 0. */
export const TIEMPOS = { transformarse: 700, rotular: 380, salir: 1050, leer: 2400 };
const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const movimientoReducido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
type Creado = Awaited<ReturnType<typeof crearPedido>>;

// El botón se vuelve camión mientras el servidor crea el pedido; con la respuesta sale con el código y deja la
// confirmación unos segundos antes de pasar a la evaluación. Si falla, vuelve a ser botón con el error.
function useEnvioCamion() {
  const navegar = useNavigate();
  const [fase, setFase] = useState<FaseCamion>("inicio");
  const [creado, setCreado] = useState<Creado | null>(null);
  const vivo = useRef(true);
  useEffect(() => { // StrictMode monta, desmonta y vuelve a montar: se reactiva al montar
    vivo.current = true;
    return () => { vivo.current = false; };
  }, []);
  const correr = async (crear: () => Promise<Creado>) => {
    const reducido = movimientoReducido(), inicio = Date.now();
    setFase("cargando");
    const restante = () => espera(reducido ? 0 : Math.max(0, TIEMPOS.transformarse - (Date.now() - inicio)));
    const r = await crear().finally(restante); // que la transformación termine aunque el servidor responda rápido
    if (!vivo.current) return;
    setCreado(r);
    if (!reducido) { await espera(TIEMPOS.rotular); setFase("sale"); await espera(TIEMPOS.salir); }
    setFase("listo");
    await espera(TIEMPOS.leer);
    if (vivo.current) void navegar(`/empresa/pedidos/${r.pedido.id}/evaluacion`, { state: { evaluacion: r.evaluacion, pedido: r.pedido } });
  };
  return { fase, setFase, creado, correr };
}

function useCrear(f: Formulario) {
  const [errores, setErrores] = useState<Errores>({});
  const [error, setError] = useState("");
  const enCurso = useRef(false); // evita pedidos duplicados por doble clic
  const cotizar = useCotizar(f, setErrores);
  const camion = useEnvioCamion();
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const nuevos = validar(f, fechaMinima());
    setErrores(nuevos);
    if (enCurso.current || Object.keys(nuevos).length > 0) return;
    enCurso.current = true;
    setError("");
    camion.correr(() => crearPedido(aPedido(f))).catch((err: unknown) => {
      enCurso.current = false;
      camion.setFase("inicio");
      setError(mensajeDeError(err));
    });
  };
  return { errores, error, enviar, cotizar, camion };
}

const corto = (p: Punto | null) => p?.direccion.split(",")[0] ?? "—";

export function Cotizado({ c, conHoras }: { c: Cotizacion; conHoras: boolean }) {
  const aviso = conHoras
    ? "Con esos horarios ninguna ruta compartida sirve: irá en una ruta nueva y pagará el envío individual. Quita horarios para compartir camión."
    : "Por ahora va solo en el camión: el precio baja si otros pedidos se suman a la ruta.";
  return (
    <>
      <div className={estilos.dato}><span>Precio estimado</span><span>{moneda(c.precio)}</span></div>
      <div className={estilos.dato}><span>Envío individual</span><span>{moneda(c.precioIndividual)}</span></div>
      <div className={estilos.dato}><span>Recogida estimada</span><span>{hora(c.horaRecogida)}</span></div>
      <div className={estilos.dato}><span>Ventana de recogida</span><span>{ventana(c.ventana)}</span></div>
      {c.ventanaEntrega && <div className={estilos.dato}><span>Ventana de entrega</span><span>{ventana(c.ventanaEntrega)}</span></div>}
      {c.rutaNueva && <p className={estilos.nota}>{aviso}</p>}
    </>
  );
}

function VistaPrevia({ f, cotizacion }: { f: Formulario; cotizacion: Cotizacion | null }) {
  const { peso, volumen, bultos, fecha } = f.valores;
  const filas: [string, string][] = [
    ["Peso", Number(peso) > 0 ? kg(Number(peso)) : "—"],
    ["Volumen", Number(volumen) > 0 ? m3(Number(volumen)) : "—"],
    ["Bultos", bultos || "—"],
    ["Recogida", fecha ? fechaLarga(fecha) : "—"],
  ];
  return (
    <aside className={`${estilos.tarjeta} ${estilos.lateral}`} aria-label="Resumen del pedido">
      <p className={estilos.rotulo}>VISTA PREVIA EN VIVO</p>
      <p className={estilos.subtitulo}>{`${corto(f.origen)} – ${corto(f.destino)}`}</p>
      {filas.map(([k, v]) => <div key={k} className={estilos.dato}><span>{k}</span><span>{v}</span></div>)}
      {cotizacion
        ? <Cotizado c={cotizacion} conHoras={conHorario(f.valores)} />
        : <p className={estilos.nota}>Pulsa «Ver precio y horario» para conocer el precio estimado y la hora de recogida.</p>}
    </aside>
  );
}

function Ubicacion({ formulario: { f, setOrigen, setDestino } }: { formulario: ReturnType<typeof useFormulario> }) {
  const puntos: PuntoMapa[] = [
    ...(f.origen ? [{ texto: "A", punto: f.origen, alMover: setOrigen }] : []),
    ...(f.destino ? [{ texto: "B", punto: f.destino, alMover: setDestino }] : []),
  ];
  // Siempre ocupa su lugar (sin puntos muestra el país): si apareciera al llegar la sucursal, empujaría el formulario (CLS).
  const ayuda = puntos.length
    ? "Revisa los pines A (recogida) y B (entrega). Si no están en el lugar exacto, arrástralos: la ruta se arma con esas coordenadas."
    : "Busca el origen y el destino: sus pines aparecerán en el mapa.";
  return <MapaPuntos puntos={puntos} ayuda={ayuda} />;
}

type PropsCampos = { formulario: ReturnType<typeof useFormulario>; errores: Errores };

function Campos({ formulario, errores }: PropsCampos) {
  const { f, sucursal, setOrigen, setDestino, enlazar } = formulario;
  return (
    <>
      {sucursal.error && <p role="alert" className={estilos.error}>{sucursal.error}</p>}
      {(sucursal.datos || sucursal.cargando) && <p className={estilos.sucursal}>Sucursal {sucursal.datos?.nombre ?? "…"}</p>}
      <CampoDireccion etiqueta="Origen (recogida)" valor={f.origen} alCambiar={setOrigen} error={errores.origen} />
      <CampoDireccion etiqueta="Destino (entrega)" valor={f.destino} alCambiar={setDestino} error={errores.destino} />
      <Ubicacion formulario={formulario} />
      <Medidas enlazar={enlazar} errores={errores} />
      <Horarios enlazar={enlazar} />
      <Campo etiqueta="Descripción de la carga (opcional)" maxLength={255} {...enlazar("descripcion")} />
      <QuienRecibe enlazar={enlazar} errores={errores} />
    </>
  );
}

export function Medidas({ enlazar, errores }: { enlazar: Enlazar; errores: Errores }) {
  return (
    <div className={estilos.fila}>
      <Campo etiqueta="Peso (kg)" type="number" step="any" error={errores.peso} {...enlazar("peso")} />
      <Campo etiqueta="Volumen (m³)" type="number" step="any" error={errores.volumen} {...enlazar("volumen")} />
      <Campo etiqueta="Bultos" type="number" step="1" error={errores.bultos} {...enlazar("bultos")} />
      <Campo etiqueta="Fecha de recogida" type="date" min={fechaMinima()} error={errores.fecha} {...enlazar("fecha")} />
    </div>
  );
}

// RF-03.7: todas opcionales; lo vacío queda libre (recogida entre 9:00 y 17:00, entrega hasta el fin de la jornada).
export function Horarios({ enlazar }: { enlazar: Enlazar }) {
  return (
    <fieldset className={estilos.grupo}>
      <legend>Horario (opcional)</legend>
      <div className={estilos.fila}>
        {camposHora.map((k) => <Campo key={k} etiqueta={HORAS[k]} type="time" {...enlazar(k)} />)}
      </div>
      <p className={estilos.ayuda}>Cuantos menos horarios fijes, más fácil es compartir camión y más barato sale. Sin horario, recogemos entre las 9:00 y las 17:00.</p>
    </fieldset>
  );
}

export function QuienRecibe({ enlazar, errores }: { enlazar: Enlazar; errores: Errores }) {
  return (
    <fieldset className={estilos.grupo}>
      <legend>Quién recibe</legend>
      <div className={estilos.fila}>
        <Campo etiqueta="Nombre de quien recibe" maxLength={100} autoComplete="off" error={errores.nombre} {...enlazar("nombre")} />
        <Campo etiqueta="Teléfono de quien recibe" type="tel" maxLength={20} autoComplete="off" error={errores.telefono} {...enlazar("telefono")} />
      </div>
      <Campo etiqueta="Correo de quien recibe (opcional)" type="email" maxLength={120} autoComplete="off" {...enlazar("correo")} />
      <p className={estilos.ayuda}>El conductor lo llama si hace falta al entregar.</p>
    </fieldset>
  );
}

function detalleRecogida(p: Creado["pedido"]) {
  const dia = `Recogida ${fechaCorta(p.fechaRecogida)}`;
  return p.ventanaRecogida ? `${dia} · ${ventana(p.ventanaRecogida)}` : dia;
}

function EnvioCamion({ camion, monto }: { camion: ReturnType<typeof useEnvioCamion>; monto?: string }) {
  const { fase, creado } = camion;
  const codigo = creado ? codigoPedido(creado.pedido.id) : "";
  const confirmacion = creado && { titulo: "Pedido creado", detalle: detalleRecogida(creado.pedido), etiqueta: "PEDIDO", codigo };
  return (
    <>
      <BotonCamion texto="Crear pedido" monto={monto} fase={fase} rotulo={codigo || "CARGANDO…"} confirmacion={confirmacion} />
      <p className="solo-lector" role="status">{fase === "cargando" ? "Creando tu pedido…" : creado ? `Pedido ${codigo} creado` : ""}</p>
    </>
  );
}

export function NuevoPedido() {
  const formulario = useFormulario();
  const { errores, error, enviar, cotizar, camion } = useCrear(formulario.f);
  const monto = cotizar.cotizacion ? moneda(cotizar.cotizacion.precio) : undefined;
  return (
    <div className={estilos.pagina}>
      <nav className={estilos.migas} aria-label="Ruta de navegación"><Link to="/empresa/pedidos">Pedidos</Link><span>›</span><strong>Nuevo pedido</strong></nav>
      <header><h1>Nuevo pedido</h1><p>Completa los datos y buscamos la ruta compartida más barata.</p></header>
      <div className={estilos.columnas}>
        <form className={`${estilos.tarjeta} ${estilos.formulario}`} onSubmit={enviar} noValidate inert={camion.fase !== "inicio"}>
          <Campos formulario={formulario} errores={errores} />
          <p className={estilos.ayuda}>Validamos cada campo antes de enviar. Solo juntamos pedidos con fecha compatible.</p>
          {(error || cotizar.errorCotizar) && <p role="alert" className={estilos.error}>{error || cotizar.errorCotizar}</p>}
          <div className={estilos.acciones}>
            <Boton type="button" variante="secundario" cargando={cotizar.cotizando} onClick={cotizar.cotizar}>Ver precio y horario</Boton>
            <Link to="/empresa" className={estilos.cancelar}>Cancelar</Link>
          </div>
          <EnvioCamion camion={camion} monto={monto} />
        </form>
        <VistaPrevia f={formulario.f} cotizacion={cotizar.cotizacion} />
      </div>
    </div>
  );
}
