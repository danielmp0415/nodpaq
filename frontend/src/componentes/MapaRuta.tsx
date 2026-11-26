import { useState } from "react";
import type { ParadaPlan } from "../api/tipos";
import estilos from "./MapaRuta.module.css";

const coord = (p: ParadaPlan) => `${p.lat},${p.lng}`;
// shortcut: las etiquetas de Static Maps son de un carácter; con más de 9 paradas se usan letras (máx. 35)
const etiqueta = (i: number) => (i < 9 ? String(i + 1) : String.fromCharCode(65 + i - 9));

/** Mapa estático de Google: un marcador por parada (propias ámbar, ajenas verde) y el recorrido en orden. */
export function urlMapaEstatico(paradas: ParadaPlan[], clave: string): string {
  const q = new URLSearchParams({ size: "640x400", scale: "2", key: clave });
  paradas.forEach((p, i) => q.append("markers", `color:0x${p.propia ? "ffab1a" : "09535d"}|label:${etiqueta(i)}|${coord(p)}`));
  q.append("path", ["color:0x0d7482ff", "weight:4", ...paradas.map(coord)].join("|"));
  return `https://maps.googleapis.com/maps/api/staticmap?${q.toString()}`;
}

export function MapaRuta({ paradas }: { paradas: ParadaPlan[] }) {
  const clave = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const [fallo, setFallo] = useState(false); // clave inválida o API no habilitada
  if (!clave) return <p className={estilos.mapa}>Mapa no disponible: falta VITE_GOOGLE_MAPS_API_KEY</p>;
  if (fallo) return <p className={estilos.mapa}>Mapa no disponible: no se pudo cargar la imagen</p>;
  return <img className={estilos.mapa} src={urlMapaEstatico(paradas, clave)} alt="Mapa de la ruta" onError={() => setFallo(true)} />;
}
