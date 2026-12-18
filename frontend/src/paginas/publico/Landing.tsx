import { useEffect, useId, useRef, useState } from "react";
import { Link, Navigate } from "react-router";
import acuerdo from "../../assets/landing/acuerdo.webp";
import paquete from "../../assets/landing/paquete.webp";
import pedido from "../../assets/landing/pedido.webp";
import camionFrente from "../../assets/landing/camion-frente.webp";
import edificio from "../../assets/landing/edificio.webp";
import tormenta from "../../assets/landing/tormenta.webp";
import tormenta1400 from "../../assets/landing/tormenta-1400.webp";
import { Logo } from "../../componentes/Logo";
import { useParallax } from "../../lib/useParallax";
import { useSeccionActiva } from "../../lib/useSeccionActiva";
import { panelDeRol, useSesion } from "../../sesion/sesion";
import { CallePasos } from "./CallePasos";
import { Entrada, useEntrada, type Fase } from "./Entrada";
import { HeroTomas } from "./HeroTomas";
import { Pastilla } from "./Pastilla";
import { Problema } from "./Problema";
import { Pruebalo } from "./Pruebalo";
import { Resenas } from "./Resenas";
import estilos from "./Landing.module.css";

const PERFILES = [
  { titulo: "Para clientes", texto: "Paga por la carga que envías, no por el camión completo. Sigue cada pedido y recibe la hora de recogida un día antes.", accion: "Crear cuenta de cliente", foto: edificio },
  { titulo: "Para transportistas", texto: "Registra tus camiones y recibe rutas con la carga ya consolidada, con el orden de paradas y de carga.", accion: "Crear cuenta de transportista", foto: camionFrente },
];

const PREGUNTAS = [
  { p: "¿Cómo se calcula lo que pago?", r: "El costo de la ruta se reparte por ton-km entre los pedidos que la comparten: cuánto pesa tu carga y cuántos kilómetros viaja. Al crear el pedido ves un precio estimado; el final se fija al cerrar la ruta." },
  { p: "¿Cuándo pasan a recoger mi carga?", r: "Eliges la fecha y, si quieres, desde y hasta qué hora recoger o entregar. Sin horario recogemos entre las 9:00 y las 17:00, y un día antes recibes la hora estimada." },
  { p: "¿Puedo cancelar un pedido?", r: "Sí, mientras no lo hayan recogido. Con más de 72 horas de anticipación no tiene cargo; después el cargo sube según lo cerca que esté la recogida." },
  { p: "¿Cómo empiezo como transportista?", r: "Crea tu cuenta, registra tus camiones y su capacidad. La plataforma revisa tus datos y, al aprobarte, empiezas a recibir rutas. Las ganancias se liquidan por transferencia cada semana." },
];

// El nav siempre va sobre la foto o sobre rojo: el logo toma el blanco del texto.
function Marca({ animado = false }: { animado?: boolean }) {
  return (
    <Link to="/" className={estilos.marca}>
      <Logo animado={animado} className={estilos.logo} />
    </Link>
  );
}

// El nav va transparente sobre la foto y toma el color de la marca al bajar.
function useBajado() {
  const [bajado, setBajado] = useState(false);
  useEffect(() => {
    const revisar = () => setBajado(window.scrollY > 40);
    revisar();
    window.addEventListener("scroll", revisar, { passive: true });
    return () => window.removeEventListener("scroll", revisar);
  }, []);
  return bajado;
}

const ENLACES = [
  { id: "como-funciona", texto: "Cómo funciona" },
  { id: "cotizar", texto: "Cotizar" },
  { id: "para-quien", texto: "Para quién" },
  { id: "preguntas", texto: "Preguntas" },
] as const;

// La línea amarilla se desliza bajo el enlace de la sección que se está viendo.
function useIndicador(activa: string | null) {
  const enlaces = useRef<HTMLDivElement>(null);
  const [caja, setCaja] = useState<{ left: number; width: number } | null>(null);
  useEffect(() => {
    const medir = () => {
      const a = activa ? enlaces.current?.querySelector<HTMLElement>(`a[href="#${activa}"]`) : null;
      setCaja(a ? { left: a.offsetLeft, width: a.offsetWidth } : null);
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [activa]);
  return { enlaces, caja };
}

function Enlaces() {
  const activa = useSeccionActiva(ENLACES.map((e) => e.id));
  const { enlaces, caja } = useIndicador(activa);
  return (
    <div ref={enlaces} className={estilos.enlaces}>
      {ENLACES.map((e) => <a key={e.id} href={`#${e.id}`} aria-current={activa === e.id ? "location" : undefined}>{e.texto}</a>)}
      <span className={estilos.indicador} aria-hidden="true" style={caja ?? { opacity: 0 }} />
    </div>
  );
}

function Navegacion({ inerte }: { inerte: boolean }) {
  const bajado = useBajado();
  return (
    <nav className={`${estilos.nav} ${bajado ? estilos.solido : ""}`} inert={inerte}>
      <Marca animado />
      <Enlaces />
      <div className={estilos.cuenta}>
        <Link to="/login" className={estilos.ingresar}>Iniciar sesión</Link>
        <Pastilla to="/registro">Crear cuenta</Pastilla>
      </div>
    </nav>
  );
}

function Hero({ fase }: { fase: Fase }) {
  return (
    <header className={estilos.hero}>
      <HeroTomas fase={fase} />
      <div className={estilos.mensajeHero}>
        <p className={estilos.lateral}>Carga compartida<br />en República Dominicana</p>
        <div className={estilos.titular}>
          <h1><span>Comparte el camión.</span> <span>Paga solo tu parte.</span></h1>
        </div>
      </div>
      <div className={estilos.bandaHero}>
        <div>
          <p>Juntamos pedidos de distintos clientes en una misma ruta y repartimos el costo por ton‑km.</p>
          <a href="#como-funciona">Ver cómo funciona</a>
        </div>
        <p className={estilos.datoHero}><b>100 %</b>de la carga interna del país se mueve por carretera</p>
      </div>
    </header>
  );
}

type DatosPaso = { n: number; titulo: string; texto: string; children: React.ReactNode };

function Paso({ paso: { n, titulo, texto, children } }: { paso: DatosPaso }) {
  return (
    <li className={estilos.paso}>
      <div className={estilos.texto} data-calle-texto>
        <span className={estilos.numero}>Paso {n}</span>
        <h3>{titulo}</h3>
        <p>{texto}</p>
      </div>
      {children}
    </li>
  );
}

function Pasos() {
  const seccion = useRef<HTMLElement>(null);
  return (
    <section ref={seccion} id="como-funciona" className={`${estilos.seccion} ${estilos.blanco} ${estilos.conCalle}`}>
      <CallePasos seccion={seccion} />
      <h2 className={estilos.centrado}>Tres pasos. El <span className={estilos.rojo}>motor de ruteo</span> hace el resto.</h2>
      <ol className={estilos.pasos}>
        <Paso paso={{ n: 1, titulo: "Crea tu pedido", texto: "Origen, destino, peso, volumen y fecha de recogida. Todo en una sola pantalla.",
          children: <img className={estilos.foto} data-calle-foto src={pedido} alt="Un dispensador de cinta sobre una caja de cartón sellada, lista para enviar" loading="lazy" /> }} />
        <Paso paso={{ n: 2, titulo: "Lo juntamos con otros pedidos", texto: "El motor busca la ruta compartida más barata entre camiones con espacio y fecha compatible.",
          children: <img className={estilos.foto} data-calle-foto src={paquete} alt="Un repartidor acomoda cajas de varios envíos dentro de un camión" loading="lazy" /> }} />
        <Paso paso={{ n: 3, titulo: "Pagas solo tu parte", texto: "El costo de la ruta se reparte por ton-km entre los pedidos que la comparten. Cada cliente paga por lo que envía, no por el camión completo.",
          children: <img className={estilos.foto} data-calle-foto src={acuerdo} alt="Dos personas se dan la mano al cerrar un acuerdo" loading="lazy" /> }} />
      </ol>
    </section>
  );
}

function Perfiles() {
  return (
    <section id="para-quien" className={estilos.seccion}>
      <h2 className={estilos.centrado}>Una plataforma, dos tipos de cuenta.</h2>
      <div className={estilos.perfiles}>
        {PERFILES.map((p) => (
          <article key={p.titulo} className={estilos.perfil}>
            <img src={p.foto} alt="" loading="lazy" />
            <h3>{p.titulo}</h3>
            <p>{p.texto}</p>
            <Pastilla to="/registro">{p.accion}</Pastilla>
          </article>
        ))}
      </div>
    </section>
  );
}

type DatosPregunta = { p: string; r: string };

// Acordeón propio (no <details>) para animar abrir y cerrar en todos los navegadores.
function Pregunta({ q, abierta, alternar }: { q: DatosPregunta; abierta: boolean; alternar: () => void }) {
  const id = useId();
  return (
    <div className={`${estilos.pregunta} ${abierta ? estilos.abierta : ""}`}>
      <h3><button type="button" aria-expanded={abierta} aria-controls={id} onClick={alternar}>{q.p}</button></h3>
      <div id={id} className={estilos.respuesta} inert={!abierta}><div><p>{q.r}</p></div></div>
    </div>
  );
}

function Preguntas() {
  const [abierta, setAbierta] = useState<number | null>(null);
  return (
    <section id="preguntas" className={`${estilos.seccion} ${estilos.blanco} ${estilos.preguntas}`}>
      <h2>Preguntas frecuentes</h2>
      <div>
        {PREGUNTAS.map((q, i) => (
          <Pregunta key={q.p} q={q} abierta={abierta === i} alternar={() => setAbierta(abierta === i ? null : i)} />
        ))}
      </div>
    </section>
  );
}

// La foto de la tormenta se mueve más lento que la página (intensidad media: 10 % de su alto).
function Cierre() {
  const banda = useRef<HTMLElement>(null);
  const foto = useRef<HTMLImageElement>(null);
  useParallax(banda, foto, 10);
  return (
    <>
      <section ref={banda} className={estilos.cta}>
        <img ref={foto} className={`${estilos.fondo} ${estilos.fotoCierre}`} src={tormenta} srcSet={`${tormenta1400} 1400w, ${tormenta} 2200w`} sizes="100vw" alt="" loading="lazy" />
        <h2>Tu próxima carga ya tiene con quién viajar.</h2>
        <Pastilla to="/registro" grande>Crear cuenta</Pastilla>
      </section>
      <footer className={estilos.pie}>
        <Marca />
        <p>Proyecto de grado · INTEC · 2026. Prototipo académico con datos de prueba. <Link to="/terminos">Términos y condiciones</Link> · <Link to="/privacidad">Privacidad</Link></p>
      </footer>
    </>
  );
}

export function Landing() {
  const { usuario, cargando } = useSesion();
  if (cargando) return <p>Cargando…</p>;
  if (usuario) return <Navigate to={panelDeRol(usuario.rol)} replace />;
  return <Pagina />;
}

function Pagina() {
  const { fase, entrar, terminar } = useEntrada();
  return (
    <div className={estilos.landing} data-fase={fase}>
      {fase !== "lista" && <Entrada alEntrar={entrar} alTerminar={terminar} />}
      <Navegacion inerte={fase === "carga"} />
      <main inert={fase === "carga"}><Hero fase={fase} /><Problema /><Pasos /><Pruebalo /><Perfiles /><Resenas /><Preguntas /><Cierre /></main>
    </div>
  );
}
