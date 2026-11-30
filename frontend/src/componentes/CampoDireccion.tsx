import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { Punto } from "../api/tipos";
import { ZONAS_DEMO } from "../datos/zonas-demo";
import { cargarGoogle } from "../lib/google";
import estilos from "./Campo.module.css";

type Props = { etiqueta: string; valor: Punto | null; alCambiar: (p: Punto | null) => void; error?: string };
type Google = typeof google;

async function aPunto(prediccion: google.maps.places.PlacePrediction): Promise<Punto> {
  const lugar = prediccion.toPlace();
  await lugar.fetchFields({ fields: ["formattedAddress", "location", "addressComponents"] });
  const { formattedAddress: direccion, location } = lugar;
  // Sin dirección o coordenadas no hay punto válido: se rechaza para que el usuario elija otro.
  if (!direccion || !location) throw new Error("Lugar incompleto");
  const provincia = lugar.addressComponents?.find((c) => c.types.includes("administrative_area_level_1"))?.longText ?? "";
  return { direccion, provincia, lat: location.lat(), lng: location.lng() };
}

type PropsGoogle = { g: Google; id: string; alCambiar: (p: Punto) => void; alFallar: (m: string) => void; alFallarPlaces: () => void };

function AutocompletadoGoogle({ g, id, alCambiar, alFallar, alFallarPlaces }: PropsGoogle) {
  const contenedor = useRef<HTMLDivElement>(null);
  const elegir = useEffectEvent((e: google.maps.places.PlacePredictionSelectEvent) => {
    aPunto(e.placePrediction).then(alCambiar, () => alFallar("No se pudo obtener la dirección, intenta de nuevo"));
  });
  const fallarPlaces = useEffectEvent(() => alFallarPlaces());
  useEffect(() => {
    const el = new g.maps.places.PlaceAutocompleteElement({ includedRegionCodes: ["do"] });
    el.id = id;
    el.addEventListener("gmp-select", (e) => elegir(e));
    el.addEventListener("gmp-error", () => fallarPlaces()); // Places rechazó la búsqueda (clave sin permiso, 403…)
    contenedor.current?.append(el);
    return () => el.remove();
  }, [g, id]);
  return <div ref={contenedor} />;
}

type PropsDemo = { id: string; valor: Punto | null; alCambiar: (p: Punto | null) => void; invalido: boolean };

function SelectorDemo({ id, valor, alCambiar, invalido }: PropsDemo) {
  // Una dirección precargada (p. ej. la de la sucursal) se ofrece junto a las zonas.
  const opciones = valor && !ZONAS_DEMO.some((z) => z.direccion === valor.direccion) ? [valor, ...ZONAS_DEMO] : ZONAS_DEMO;
  return (
    <select id={id} value={valor?.direccion ?? ""} aria-invalid={invalido || undefined}
      onChange={(e) => alCambiar(opciones.find((z) => z.direccion === e.target.value) ?? null)}>
      <option value="">Elige una zona</option>
      {opciones.map((z) => <option key={z.direccion} value={z.direccion}>{z.direccion}</option>)}
    </select>
  );
}

// Una dirección ya elegida (o precargada, p. ej. la de la sucursal) se muestra completa; «Cambiar» abre el buscador.
function Elegida({ direccion, etiqueta, cambiar }: { direccion: string; etiqueta: string; cambiar: () => void }) {
  return (
    <div className={estilos.elegida}>
      <span>{direccion}</span>
      <button type="button" aria-label={`Cambiar ${etiqueta.toLowerCase()}`} onClick={cambiar}>Cambiar</button>
    </div>
  );
}

// Con clave de Google: autocompletado de Places (solo RD). Sin clave o si no carga: zonas de demo.
export function CampoDireccion({ etiqueta, valor, alCambiar, error }: Props) {
  const id = useId();
  const [g, setG] = useState<Google | null | undefined>(undefined);
  const [aviso, setAviso] = useState("");
  const [buscando, setBuscando] = useState(false);
  const elegir = (p: Punto) => {
    setBuscando(false);
    alCambiar(p);
  };
  const sinPlaces = () => {
    setG(null);
    setAviso("No se pudo buscar direcciones con Google; elige una zona de demo");
  };
  useEffect(() => {
    cargarGoogle().then(setG, () => {
      setG(null);
      setAviso("No se pudo cargar Google Maps; elige una zona de demo");
    });
  }, []);
  const mensaje = error ?? aviso;
  return (
    <div className={estilos.campo}>
      <label htmlFor={id}>{etiqueta}</label>
      {g === null && <SelectorDemo id={id} valor={valor} alCambiar={alCambiar} invalido={Boolean(error)} />}
      {g && valor && !buscando && <Elegida direccion={valor.direccion} etiqueta={etiqueta} cambiar={() => setBuscando(true)} />}
      {g && (!valor || buscando) && <AutocompletadoGoogle g={g} id={id} alCambiar={elegir} alFallar={setAviso} alFallarPlaces={sinPlaces} />}
      {mensaje && <span role="alert" className={estilos.error}>{mensaje}</span>}
    </div>
  );
}
