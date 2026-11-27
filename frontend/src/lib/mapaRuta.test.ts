import { describe, expect, it } from "vitest";
import { paradasFalsas } from "../test/pedido";
import { hora } from "./formato";
import { detalleParada, estiloParada, urlRutaEnMaps } from "./mapaRuta";

describe("estiloParada", () => {
  it("número desde 1, color propia/ajena y marca la actual", () => {
    expect(estiloParada(paradasFalsas[0], 0, 0)).toEqual({ color: "#ffab1a", texto: "1", actual: true, hecha: false });
    expect(estiloParada(paradasFalsas[1], 1, 0)).toEqual({ color: "#09535d", texto: "2", actual: false, hecha: false });
  });

  it("con más de 9 paradas sigue con números", () => {
    expect(estiloParada(paradasFalsas[0], 11, null).texto).toBe("12");
  });

  it("parada completada queda hecha", () => {
    expect(estiloParada({ ...paradasFalsas[0], completadaEn: "2026-11-27T14:00:00Z" }, 0, 1).hecha).toBe(true);
  });
});

describe("detalleParada", () => {
  it("propia: número y tipo, dirección y hora", () => {
    expect(detalleParada({ ...paradasFalsas[0], horaEstimada: "2026-11-27T14:30:00Z" }, 0))
      .toEqual(["Parada 1 · Recogida", "Parque Industrial de Haina", `Hora estimada: ${hora("2026-11-27T14:30:00Z")}`]);
  });

  it("ajena: nunca muestra dirección", () => {
    expect(detalleParada({ ...paradasFalsas[1], direccion: "no debe salir" }, 1))
      .toEqual(["Parada 2 · Recogida", "Parada de otra empresa", "Hora estimada: —"]);
  });

  it("completada agrega 'Hecha'", () => {
    expect(detalleParada({ ...paradasFalsas[3], completadaEn: "2026-11-27T15:00:00Z" }, 3).at(-1)).toBe("Hecha");
  });
});

describe("urlRutaEnMaps", () => {
  const url = (ps: Parameters<typeof urlRutaEnMaps>[0]) => new URL(urlRutaEnMaps(ps) ?? "");

  it("destino = última pendiente, intermedias como waypoints", () => {
    const u = url(paradasFalsas);
    expect(u.origin + u.pathname).toBe("https://www.google.com/maps/dir/");
    expect(u.searchParams.get("api")).toBe("1");
    expect(u.searchParams.get("travelmode")).toBe("driving");
    expect(u.searchParams.get("destination")).toBe("18.43,-69.67");
    expect(u.searchParams.get("waypoints")).toBe("18.4,-70.1|18.47,-69.9|18.5,-69.8");
    expect(u.searchParams.has("origin")).toBe(false);
  });

  it("salta las completadas", () => {
    const ps = paradasFalsas.map((p, i) => ({ ...p, completadaEn: i < 2 ? "x" : null }));
    expect(url(ps).searchParams.get("waypoints")).toBe("18.5,-69.8");
  });

  it("una sola pendiente no lleva waypoints", () => {
    expect(url([paradasFalsas[0]]).searchParams.has("waypoints")).toBe(false);
  });

  it("más de 10 pendientes cubre solo las próximas 10", () => {
    const u = url(Array.from({ length: 12 }, (_, i) => ({ lat: i, lng: 0, completadaEn: null })));
    expect(u.searchParams.get("destination")).toBe("9,0");
    expect(u.searchParams.get("waypoints")?.split("|")).toHaveLength(9);
  });

  it("todas hechas devuelve null", () => {
    expect(urlRutaEnMaps(paradasFalsas.map((p) => ({ ...p, completadaEn: "x" })))).toBeNull();
  });
});
