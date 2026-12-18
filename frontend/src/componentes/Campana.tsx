import { Bell } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { marcarLeidas, obtenerBandeja, type Bandeja } from "../api/notificaciones";
import { fechaCorta, hora } from "../lib/formato";
import { useRecargarCada } from "../lib/useRecargarCada";
import estilos from "./Campana.module.css";

const CADA_MS = 60_000;

function Lista({ bandeja, cerrar }: { bandeja: Bandeja; cerrar: () => void }) {
  return (
    <ul className={estilos.lista} aria-label="Notificaciones">
      {bandeja.notificaciones.length === 0 && <li className={estilos.vacia}>No tienes notificaciones.</li>}
      {bandeja.notificaciones.map((n) => (
        <li key={n.id}>
          <Link to={`/empresa/pedidos/${n.pedidoId}`} onClick={cerrar}>
            {n.mensaje}<span className={estilos.fecha}>{`${fechaCorta(n.enviadaEn)} · ${hora(n.enviadaEn)}`}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Lo que llega por correo, también en la app (solo clientes). Un fallo al cargar deja la campana oculta, pero con su lugar guardado. */
export function Campana() {
  const [bandeja, setBandeja] = useState<Bandeja | null>(null);
  const [abierta, setAbierta] = useState(false);
  const cargar = useCallback(() => void obtenerBandeja().then(setBandeja, () => undefined), []);
  useEffect(cargar, [cargar]);
  useRecargarCada(cargar, CADA_MS);
  // El hueco existe desde el primer pintado: si la campana apareciera después, toda la pantalla bajaría 44 px (CLS).
  if (!bandeja) return <div className={estilos.campana} aria-hidden="true" />;
  const { noLeidas } = bandeja;
  const alternar = () => {
    setAbierta(!abierta);
    if (abierta || noLeidas === 0) return;
    marcarLeidas().then(() => setBandeja((b) => b && { ...b, noLeidas: 0 }), () => undefined);
  };
  return (
    <div className={estilos.campana}>
      <button type="button" className={estilos.boton} aria-expanded={abierta} onClick={alternar}
        aria-label={noLeidas > 0 ? `Notificaciones, ${noLeidas} sin leer` : "Notificaciones"}>
        <Bell size={20} aria-hidden="true" />
        {noLeidas > 0 && <span className={estilos.contador} aria-hidden="true">{noLeidas}</span>}
      </button>
      {abierta && <Lista bandeja={bandeja} cerrar={() => setAbierta(false)} />}
    </div>
  );
}
