import { Link, Navigate } from "react-router";
import logo from "../../assets/logo.svg";
import { panelDeRol, useSesion } from "../../sesion/sesion";
import estilos from "./Landing.module.css";

const DATOS_PROBLEMA = [
  { cifra: "100 %", texto: "de la carga interna se mueve por carretera.", fuente: "PNLog / MEPyD" },
  { cifra: "73 %", texto: "de la flota opera en la informalidad.", fuente: "ANJE, 2021" },
  { cifra: "21 años", texto: "de antigüedad promedio de la flota.", fuente: "ANJE, 2021" },
  { cifra: "3.14 %", texto: "aportó la logística al PIB en 2023.", fuente: "MICM, 2024" },
];

const PASOS = [
  { km: "KM 1", titulo: "Crea tu pedido", texto: "Origen, destino, peso, volumen y fecha de recogida. Una sola pantalla." },
  { km: "KM 2", titulo: "Lo consolidamos con otros", texto: "El motor busca la ruta compartida más barata con fecha compatible." },
  { km: "KM 3", titulo: "Pagas solo tu parte", texto: "El costo de la ruta se reparte por ton-km entre los pedidos que la comparten." },
];

const PERFILES = [
  {
    titulo: "Para clientes",
    puntos: ["Paga por la carga que envías, no por el camión completo.", "Sigue el estado y el plan de ruta de cada pedido.", "Recibe la hora estimada de recogida un día antes."],
    accion: "Crear cuenta de cliente",
  },
  {
    titulo: "Para transportistas",
    puntos: ["Registra tus camiones y su capacidad.", "Recibe rutas con la carga ya consolidada.", "Itinerario con orden de paradas y de carga."],
    accion: "Crear cuenta de transportista",
  },
];

function Marca() {
  return (
    <Link to="/" className={estilos.marca}>
      <img src={logo} alt="" />
      <span><small>Plataforma digital de</small>Optimización Logística</span>
    </Link>
  );
}

function Navegacion() {
  return (
    <nav className={estilos.nav}>
      <Marca />
      <div className={estilos.enlaces}>
        <a href="#como-funciona">Cómo funciona</a>
        <a href="#para-quien">Para clientes</a>
        <a href="#para-quien">Para transportistas</a>
        <Link to="/login" className={estilos.ingresar}>Iniciar sesión</Link>
        <Link to="/registro" className={estilos.botonAmbar}>Crear cuenta</Link>
      </div>
    </nav>
  );
}

function Fila({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return <div className={estilos.fila}><span>{etiqueta}</span><b>{valor}</b></div>;
}

// Datos de ejemplo, rotulados como simulados en la tarjeta (igual que en el diseño).
function Manifiesto() {
  return (
    <div className={estilos.manifiesto}>
      <div className={estilos.perforado} />
      <div className={estilos.cuerpo}>
        <div className={estilos.encabezadoManifiesto}>
          <span>MANIFIESTO DE RUTA</span>
          <span className={estilos.simulado}>DATOS SIMULADOS</span>
        </div>
        <p className={estilos.codigo}>R-0031</p>
        <hr />
        <div className={estilos.filas}>
          <Fila etiqueta="PEDIDOS" valor="4" /><Fila etiqueta="CLIENTES" valor="4" />
          <Fila etiqueta="PARADAS" valor="8" /><Fila etiqueta="CAMIONES" valor="1" />
        </div>
        <hr />
        <div className={estilos.capacidad}><span>CAPACIDAD OCUPADA</span><b>91 %</b></div>
        <div className={estilos.barra} role="img" aria-label="Capacidad ocupada: 91 %">
          <i style={{ flex: 128 }} /><i style={{ flex: 109 }} /><i style={{ flex: 96 }} /><i style={{ flex: 82 }} /><i style={{ flex: 41 }} />
        </div>
        <p className={estilos.nota}>COSTO REPARTIDO POR TON-KM ENTRE LOS 4 PEDIDOS</p>
      </div>
      <div className={estilos.perforado} />
    </div>
  );
}

function Hero() {
  return (
    <header className={estilos.hero}>
      <Navegacion />
      <div className={estilos.mensajeHero}>
        <div className={estilos.mensaje}>
          <p className={estilos.km}>KM 0 · SANTO DOMINGO</p>
          <h1>Comparte el camión.<br />Paga solo <mark>tu parte.</mark></h1>
          <p className={estilos.subtitulo}>Juntamos pedidos de distintos clientes en una misma ruta y repartimos el costo por ton-km.</p>
          <div className={estilos.acciones}>
            <Link to="/registro" className={`${estilos.botonAmbar} ${estilos.grande}`}>Crear cuenta</Link>
            <a href="#como-funciona" className={`${estilos.botonContorno} ${estilos.grande}`}>Ver cómo funciona</a>
          </div>
        </div>
        <Manifiesto />
      </div>
      <div className={estilos.carretera} aria-hidden="true"><span /></div>
    </header>
  );
}

type DatosSeccion = { id?: string; etiqueta: string; titulo: string; fondo: "papel" | "blanco" };

function Seccion({ seccion: { id, etiqueta, titulo, fondo }, children }: { seccion: DatosSeccion; children?: React.ReactNode }) {
  return (
    <section id={id} className={`${estilos.seccion} ${estilos[fondo]}`}>
      <p className={estilos.etiqueta}>{etiqueta}</p>
      <h2>{titulo}</h2>
      {children}
    </section>
  );
}

function Problema() {
  return (
    <Seccion seccion={{ etiqueta: "EL PROBLEMA", titulo: "Pagas el flete completo por media carga. El camión viaja semivacío.", fondo: "papel" }}>
      <div className={estilos.rejilla}>
        {DATOS_PROBLEMA.map((d) => (
          <div key={d.cifra} className={estilos.dato}>
            <p className={estilos.cifra}>{d.cifra}</p><p>{d.texto}</p><small>Fuente: {d.fuente}</small>
          </div>
        ))}
      </div>
    </Seccion>
  );
}

function Pasos() {
  return (
    <Seccion seccion={{ id: "como-funciona", etiqueta: "CÓMO FUNCIONA", titulo: "Tres pasos. El motor hace el resto.", fondo: "blanco" }}>
      <div className={estilos.rejilla}>
        {PASOS.map((p) => (
          <div key={p.km} className={`${estilos.dato} ${estilos.paso}`}>
            <span className={estilos.km3}>{p.km}</span><h3>{p.titulo}</h3><p>{p.texto}</p>
          </div>
        ))}
      </div>
    </Seccion>
  );
}

function Perfiles() {
  return (
    <Seccion seccion={{ id: "para-quien", etiqueta: "PARA QUIÉN", titulo: "Una plataforma, dos tipos de cuenta.", fondo: "papel" }}>
      <div className={estilos.rejilla}>
        {PERFILES.map((p) => (
          <div key={p.titulo} className={`${estilos.dato} ${estilos.perfil}`}>
            <h3>{p.titulo}</h3>
            <ul>{p.puntos.map((t) => <li key={t}>{t}</li>)}</ul>
            <Link to="/registro" className={estilos.botonContorno}>{p.accion}</Link>
          </div>
        ))}
      </div>
    </Seccion>
  );
}

function Cierre() {
  return (
    <>
      <section className={`${estilos.seccion} ${estilos.papel} ${estilos.cta}`}>
        <h2>Empieza con tu primer pedido.</h2>
        <p>Regístrate como cliente o como transportista.</p>
        <Link to="/registro" className={estilos.botonRojo}>Crear cuenta</Link>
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
  return <div>
      <Hero /><Problema />
      <div className={estilos.separador} aria-hidden="true"><span /></div>
      <Pasos /><Perfiles /><Cierre />
    </div>;
}
