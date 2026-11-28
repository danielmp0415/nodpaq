import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { mensajeDeError } from "../../api/cliente";
import { crearPedido } from "../../api/pedidos";
import { obtenerPerfil } from "../../api/perfil";
import { listarSucursales, puntoDe } from "../../api/sucursales";
import type { NuevoPedido as Pedido, Punto } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { CampoDireccion } from "../../componentes/CampoDireccion";
import { MapaPuntos, type PuntoMapa } from "../../componentes/MapaPuntos";
import { fechaLarga, kg, m3 } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { EvaluandoRutas } from "./EvaluacionRutas";
import estilos from "./NuevoPedido.module.css";

type Valores = { peso: string; volumen: string; bultos: string; fecha: string; descripcion: string };
type Formulario = { origen: Punto | null; destino: Punto | null; valores: Valores };
type Errores = Partial<Record<"origen" | "destino" | "peso" | "volumen" | "bultos" | "fecha", string>>;

// Mañana, o pasado mañana desde las 18:00; en hora local (nunca new Date("YYYY-MM-DD")).
export function fechaMinima(ahora = new Date()): string {
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + (ahora.getHours() >= 18 ? 2 : 1));
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

function validar({ origen, destino, valores: v }: Formulario, minima: string): Errores {
  const e: Errores = {};
  if (!origen) e.origen = "Elige el origen";
  if (!destino) e.destino = "Elige el destino";
  if (!(Number(v.peso) > 0)) e.peso = "Escribe un peso mayor que 0";
  if (!(Number(v.volumen) > 0)) e.volumen = "Escribe un volumen mayor que 0";
  if (!(Number.isInteger(Number(v.bultos)) && Number(v.bultos) >= 1)) e.bultos = "Escribe al menos 1 bulto";
  if (v.fecha < minima) e.fecha = `La fecha mínima es ${fechaLarga(minima)}`;
  return e;
}

const aPedido = ({ origen, destino, valores: v }: Formulario): Pedido => ({
  origen: origen as Punto, destino: destino as Punto, pesoKg: Number(v.peso), volumenM3: Number(v.volumen),
  bultos: Number(v.bultos), fechaRecogida: v.fecha, ...(v.descripcion.trim() && { descripcion: v.descripcion.trim() }),
});

// La sucursal del usuario (fija); su dirección precarga el origen hasta que el usuario lo cambie.
function useFormulario() {
  const sucursal = useDatos(async () => {
    const [perfil, sucursales] = await Promise.all([obtenerPerfil(), listarSucursales()]);
    return sucursales.find((s) => s.id === perfil.sucursal?.id) ?? null;
  }, []);
  const [origen, setOrigen] = useState<Punto | null | undefined>(undefined);
  const [destino, setDestino] = useState<Punto | null>(null);
  const [valores, setValores] = useState<Valores>({ peso: "", volumen: "", bultos: "", fecha: fechaMinima(), descripcion: "" });
  const f: Formulario = { origen: origen === undefined ? puntoDe(sucursal.datos) : origen, destino, valores };
  const enlazar = (nombre: keyof Valores) => ({
    value: valores[nombre],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setValores((v) => ({ ...v, [nombre]: e.target.value })),
  });
  return { f, sucursal, setOrigen, setDestino, enlazar };
}

function useCrear(f: Formulario) {
  const navegar = useNavigate();
  const [errores, setErrores] = useState<Errores>({});
  const [estado, setEstado] = useState({ enviando: false, error: "" });
  const enCurso = useRef(false); // evita pedidos duplicados por doble clic
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const nuevos = validar(f, fechaMinima());
    setErrores(nuevos);
    if (enCurso.current || Object.keys(nuevos).length > 0) return;
    enCurso.current = true;
    setEstado({ enviando: true, error: "" });
    crearPedido(aPedido(f)).then(
      ({ pedido, evaluacion }) => void navegar(`/empresa/pedidos/${pedido.id}/evaluacion`, { state: { evaluacion, pedido } }),
      (err: unknown) => {
        enCurso.current = false;
        setEstado({ enviando: false, error: mensajeDeError(err) });
      },
    );
  };
  return { errores, ...estado, enviar };
}

const corto = (p: Punto | null) => p?.direccion.split(",")[0] ?? "—";

function VistaPrevia({ f }: { f: Formulario }) {
  const { peso, volumen, bultos, fecha } = f.valores;
  const filas: [string, string][] = [
    ["Peso", Number(peso) > 0 ? kg(Number(peso)) : "—"],
    ["Volumen", Number(volumen) > 0 ? m3(Number(volumen)) : "—"],
    ["Bultos", bultos || "—"],
    ["Recogida", fecha ? fechaLarga(fecha) : "—"],
  ];
  return (
    <aside className={`${estilos.tarjeta} ${estilos.lateral}`}>
      <p className={estilos.rotulo}>VISTA PREVIA EN VIVO</p>
      <p className={estilos.subtitulo}>{`${corto(f.origen)} – ${corto(f.destino)}`}</p>
      {filas.map(([k, v]) => <div key={k} className={estilos.dato}><span>{k}</span><span>{v}</span></div>)}
      <p className={estilos.nota}>El precio se calcula al asignar tu pedido a una ruta, en menos de 3 s.</p>
    </aside>
  );
}

function Ubicacion({ formulario: { f, setOrigen, setDestino } }: { formulario: ReturnType<typeof useFormulario> }) {
  const puntos: PuntoMapa[] = [
    ...(f.origen ? [{ texto: "A", punto: f.origen, alMover: setOrigen }] : []),
    ...(f.destino ? [{ texto: "B", punto: f.destino, alMover: setDestino }] : []),
  ];
  if (puntos.length === 0) return null;
  return (
    <div className={estilos.ubicacion}>
      <MapaPuntos puntos={puntos} />
      <p className={estilos.ayuda}>Revisa los pines A (recogida) y B (entrega). Si no están en el lugar exacto, arrástralos: la ruta se arma con esas coordenadas.</p>
    </div>
  );
}

type PropsCampos = { formulario: ReturnType<typeof useFormulario>; errores: Errores };

function Campos({ formulario, errores }: PropsCampos) {
  const { f, sucursal, setOrigen, setDestino, enlazar } = formulario;
  return (
    <>
      {sucursal.error && <p role="alert" className={estilos.error}>{sucursal.error}</p>}
      {sucursal.datos && <p className={estilos.sucursal}>Sucursal {sucursal.datos.nombre}</p>}
      <CampoDireccion etiqueta="Origen (recogida)" valor={f.origen} alCambiar={setOrigen} error={errores.origen} />
      <CampoDireccion etiqueta="Destino (entrega)" valor={f.destino} alCambiar={setDestino} error={errores.destino} />
      <Ubicacion formulario={formulario} />
      <div className={estilos.fila}>
        <Campo etiqueta="Peso (kg)" type="number" step="any" error={errores.peso} {...enlazar("peso")} />
        <Campo etiqueta="Volumen (m³)" type="number" step="any" error={errores.volumen} {...enlazar("volumen")} />
        <Campo etiqueta="Bultos" type="number" step="1" error={errores.bultos} {...enlazar("bultos")} />
        <Campo etiqueta="Fecha de recogida" type="date" min={fechaMinima()} error={errores.fecha} {...enlazar("fecha")} />
      </div>
      <Campo etiqueta="Descripción de la carga (opcional)" maxLength={255} {...enlazar("descripcion")} />
    </>
  );
}

export function NuevoPedido() {
  const formulario = useFormulario();
  const { errores, enviando, error, enviar } = useCrear(formulario.f);
  if (enviando) return <EvaluandoRutas fecha={formulario.f.valores.fecha} />;
  return (
    <div className={estilos.pagina}>
      <nav className={estilos.migas}><Link to="/empresa/pedidos">Pedidos</Link><span>›</span><strong>Nuevo pedido</strong></nav>
      <header><h1>Nuevo pedido</h1><p>Completa los datos y buscamos la ruta compartida más barata.</p></header>
      <div className={estilos.columnas}>
        <form className={`${estilos.tarjeta} ${estilos.formulario}`} onSubmit={enviar} noValidate>
          <Campos formulario={formulario} errores={errores} />
          <p className={estilos.ayuda}>Validamos cada campo antes de enviar. Solo juntamos pedidos con fecha compatible.</p>
          {error && <p role="alert" className={estilos.error}>{error}</p>}
          <div className={estilos.acciones}>
            <Boton type="submit">Crear pedido</Boton>
            <Link to="/empresa" className={estilos.cancelar}>Cancelar</Link>
          </div>
        </form>
        <VistaPrevia f={formulario.f} />
      </div>
    </div>
  );
}
