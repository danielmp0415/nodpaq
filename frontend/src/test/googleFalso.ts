import { vi } from "vitest";

/** Google Maps falso para jsdom: registra lo que se crea y permite disparar clics en marcadores. */
export function googleFalso() {
  const creados = { mapas: [] as MapaFalso[], marcadores: [] as MarcadorFalso[], pines: [] as PinFalso[], lineas: [] as LineaFalsa[], info: [] as InfoFalsa[] };
  class MapaFalso {
    fitBounds = vi.fn(); setCenter = vi.fn(); setZoom = vi.fn(); setOptions = vi.fn();
    constructor(public div: HTMLElement, public opciones?: object) { creados.mapas.push(this); }
  }
  class PinFalso {
    style = { opacity: "" };
    constructor(public opciones: object) { creados.pines.push(this); }
  }
  class MarcadorFalso extends EventTarget {
    map: unknown; oyentes: Record<string, (e: unknown) => void> = {}; addListener = (t: string, fn: (e: unknown) => void) => { this.oyentes[t] = fn; };
    constructor(public opciones: { map?: unknown }) { super(); this.map = opciones.map; creados.marcadores.push(this); }
  }
  class LineaFalsa {
    setMap = vi.fn(); setPath = vi.fn();
    constructor(public opciones: object) { creados.lineas.push(this); }
  }
  class InfoFalsa {
    contenido: unknown = null;
    setContent = vi.fn((c: unknown) => { this.contenido = c; });
    open = vi.fn(); close = vi.fn();
    constructor() { creados.info.push(this); }
  }
  const computeRoutes = vi.fn<(pedido: unknown) => Promise<unknown>>(() => Promise.reject(new Error("sin red"))); // por defecto: recta
  const g = { maps: { routes: { Route: { computeRoutes } }, Map: MapaFalso, Polyline: LineaFalsa, InfoWindow: InfoFalsa, marker: { PinElement: PinFalso, AdvancedMarkerElement: MarcadorFalso } } };
  return { g: g as unknown as typeof google, creados, computeRoutes };
}

export const mapaFalso = (g: typeof google) => new g.maps.Map(document.createElement("div"));
