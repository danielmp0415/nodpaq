import { describe, expect, it } from "vitest";
import { filtroPedidos, rutasVisibles } from "../src/core/alcance.js";
import type { UsuarioSesion } from "../src/core/auth/sesion.js";

const u = (o: Partial<UsuarioSesion>): UsuarioSesion => ({
  id: 1, tabla: "cliente", rol: "CLIENTE", version: 0, clienteId: null, sucursalId: null, transportistaId: null, conductorId: null, ...o,
});

describe("filtroPedidos", () => {
  it("según rol", () => {
    expect(filtroPedidos(u({ rol: "ADMIN_PLATAFORMA" }))).toEqual({});
    expect(filtroPedidos(u({ rol: "ADMIN_CLIENTE", clienteId: 7 }))).toEqual({ creadoPor: { empresaId: 7 } });
    expect(filtroPedidos(u({ rol: "CLIENTE", version: 0, clienteId: 7, sucursalId: 3 }))).toEqual({ creadoPor: { sucursalId: 3 } });
    expect(() => filtroPedidos(u({ rol: "CONDUCTOR", conductorId: 2 }))).toThrow("No autorizado");
    expect(() => filtroPedidos(u({ rol: "ADMIN_TRANSPORTISTA" }))).toThrow("No autorizado");
  });
});

describe("rutasVisibles", () => {
  it("según rol", () => {
    expect(rutasVisibles(u({ rol: "ADMIN_PLATAFORMA" }))).toEqual({});
    expect(rutasVisibles(u({ rol: "ADMIN_TRANSPORTISTA", transportistaId: 4 }))).toEqual({ camion: { transportistaId: 4 } });
    expect(rutasVisibles(u({ rol: "CONDUCTOR", conductorId: 9 }))).toEqual({ conductorId: 9 });
    expect(() => rutasVisibles(u({ rol: "CLIENTE" }))).toThrow("No autorizado");
  });
});
