import { useEffect, useEffectEvent, useRef } from "react";
import type { Punto } from "../api/tipos";
import { encuadrar } from "../lib/dibujarRuta";
import { useMapa } from "./MapaRuta";
import propios from "./MapaPuntos.module.css";
import estilos from "./MapaRuta.module.css";

export type PuntoMapa = { texto: string; punto: Punto; alMover: (p: Punto) => void };

type Cargado = { g: typeof google; mapa: google.maps.Map };

// Sin direcciones todavía: se ve todo el país, para que el mapa no aparezca de golpe al elegir una.
const PAIS = { lat: 18.8, lng: -70.2 };

// Un pin arrastrable por punto; al soltarlo se corrigen lat/lng y la dirección escrita se conserva.
function useMarcadores(estado: Cargado | "cargando" | "fallo", puntos: PuntoMapa[]) {
  const mover = useEffectEvent((i: number, lat: number, lng: number) => puntos[i]?.alMover({ ...puntos[i].punto, lat, lng }));
  const clave = JSON.stringify(puntos.map((p) => [p.texto, p.punto.lat, p.punto.lng]));
  useEffect(() => {
    if (typeof estado !== "object") return;
    const marcadores = (JSON.parse(clave) as [string, number, number][]).map(([texto, lat, lng], i) => {
      const m = new estado.g.maps.marker.AdvancedMarkerElement({
        map: estado.mapa, position: { lat, lng }, gmpDraggable: true, title: `Punto ${texto}: arrástralo al lugar exacto`,
        content: new estado.g.maps.marker.PinElement({ glyphText: texto }),
      });
      m.addListener("dragend", (e: google.maps.MapMouseEvent) => { if (e.latLng) mover(i, e.latLng.lat(), e.latLng.lng()); });
      return m;
    });
    return () => { for (const m of marcadores) m.map = null; };
  }, [estado, clave]);
}

/** Mapa para confirmar origen y destino: encuadra al elegir otra dirección, no al arrastrar un pin. */
export function MapaPuntos({ puntos, ayuda }: { puntos: PuntoMapa[]; ayuda: string }) {
  const div = useRef<HTMLDivElement>(null);
  const estado = useMapa(div);
  useMarcadores(estado, puntos);
  const reencuadrar = useEffectEvent((mapa: google.maps.Map) => {
    if (puntos.length > 0) return encuadrar(mapa, puntos.map((p) => p.punto));
    mapa.setCenter(PAIS);
    mapa.setZoom(7);
  });
  const direcciones = puntos.map((p) => p.punto.direccion).join("|");
  useEffect(() => { if (typeof estado === "object") reencuadrar(estado.mapa); }, [estado, direcciones]);
  if (estado === "fallo") return null; // sin mapa siguen valiendo las coordenadas del buscador
  return (
    <div className={propios.ubicacion}>
      <div role="region" aria-label="Mapa de origen y destino" className={`${estilos.mapa} ${propios.mapa}`}><div ref={div} className={estilos.lienzo} /></div>
      {estado !== "cargando" && <p className={propios.ayuda}>{ayuda}</p>}
    </div>
  );
}
