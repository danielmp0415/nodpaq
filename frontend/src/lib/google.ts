import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

let carga: Promise<typeof google> | null = null;

// null sin VITE_GOOGLE_MAPS_API_KEY (se usan las zonas de demo). Carga places, maps, marker y routes una sola vez.
export function cargarGoogle(): Promise<typeof google | null> {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!key) return Promise.resolve(null);
  if (!carga) {
    setOptions({ key, v: "weekly" });
    carga = Promise.all([importLibrary("places"), importLibrary("maps"), importLibrary("marker"), importLibrary("routes")]).then(() => google);
    // un fallo de red permite reintentar más tarde
    void carga.catch(() => {
      carga = null;
    });
  }
  return carga;
}
