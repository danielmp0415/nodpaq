import { Bell } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Link } from "react-router";
import { marcarLeidas, obtenerBandeja, type Bandeja, type Notificacion } from "../api/notificaciones";
import { useSesion } from "../sesion/sesion";
import { fechaCorta, hora } from "../lib/formato";
import { useRecargarCada } from "../lib/useRecargarCada";
import estilos from "./Campana.module.css";

const CADA_MS = 60_000;

function destino(n: Notificacion, base: string): string | null {
  if (n.pedidoId !== null) return `/empresa/pedidos/${n.pedidoId}`;
  return n.rutaId ? `/${base}/rutas/${n.rutaId}` : null;
}

function Lista({ bandeja, cerrar }: { bandeja: Bandeja; cerrar: () => void }) {
  const base = useSesion().usuario?.rol === "CONDUCTOR" ? "conductor" : "transportista";
  return (
    <div className={estilos.panel}>
      <p className={estilos.titulo}>Notificaciones</p>
      <ul className={estilos.lista} aria-label="Notificaciones">
      {bandeja.notificaciones.length === 0 && <li className={estilos.vacia}>No tienes notificaciones.</li>}
      {bandeja.notificaciones.map((n) => {
        const a = destino(n, base);
        const texto = <>{n.mensaje}<span className={estilos.fecha}>{`${fechaCorta(n.enviadaEn)} · ${hora(n.enviadaEn)}`}</span></>;
        return <li key={n.id}>{a ? <Link to={a} onClick={cerrar}>{texto}</Link> : <p className={estilos.texto}>{texto}</p>}</li>;
      })}
      </ul>
    </div>
  );
}

// Abierta, se cierra con Escape (el foco vuelve a la campana) o con un clic fuera de ella.
function useCerrarFuera(caja: RefObject<HTMLDivElement | null>, abierta: boolean, cerrar: () => void) {
  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) cerrar(); };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      cerrar();
      caja.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("pointerdown", fuera); document.removeEventListener("keydown", tecla); };
  }, [caja, abierta, cerrar]);
}

/** Lo que llega por correo, también en la app (clientes, transportista y conductor; la plataforma no). Un fallo al cargar deja la campana oculta, pero con su lugar guardado. */
export function Campana() {
  const [bandeja, setBandeja] = useState<Bandeja | null>(null);
  const [abierta, setAbierta] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = useCallback(() => setAbierta(false), []);
  useCerrarFuera(caja, abierta, cerrar);
  const cargar = useCallback(() => void obtenerBandeja().then(setBandeja, () => undefined), []);
  useEffect(cargar, [cargar]);
  useRecargarCada(cargar, CADA_MS);
  // El hueco existe desde el primer pintado: si la campana apareciera después, la marca se movería (CLS).
  if (!bandeja) return <div className={estilos.campana} aria-hidden="true" />;
  const { noLeidas } = bandeja;
  const alternar = () => {
    setAbierta(!abierta);
    if (abierta || noLeidas === 0) return;
    marcarLeidas().then(() => setBandeja((b) => b && { ...b, noLeidas: 0 }), () => undefined);
  };
  return (
    <div className={estilos.campana} ref={caja}>
      <button type="button" className={estilos.boton} aria-expanded={abierta} onClick={alternar}
        aria-label={noLeidas > 0 ? `Notificaciones, ${noLeidas} sin leer` : "Notificaciones"}>
        <Bell size={20} aria-hidden="true" />
        {noLeidas > 0 && <span className={estilos.contador} aria-hidden="true">{noLeidas}</span>}
      </button>
      {abierta && <Lista bandeja={bandeja} cerrar={cerrar} />}
    </div>
  );
}
