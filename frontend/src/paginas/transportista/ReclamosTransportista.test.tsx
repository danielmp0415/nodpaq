import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReclamoListado } from "../../api/reclamos";
import { MENUS } from "../../componentes/Layout";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";

const reclamo = (extra: Partial<ReclamoListado> = {}): ReclamoListado => ({
  id: 3, pedidoId: 142, codigo: "PED-0142", empresa: "Ferretería Sur", tipo: "FALTANTE", detalle: "Faltó una caja", estado: "ABIERTO",
  creadoEn: "2026-12-10T15:00:00Z", resueltoEn: null, notaResolucion: null, respuesta: null,
  recogida: { bultos: 3, nota: "Solo había tres", tieneFoto: true }, entrega: { bultosCompletos: false, nota: null, tieneFoto: false }, ...extra,
});
const montar = (lista: ReclamoListado[], api = {}) => montarConApi({
  rol: "ADMIN_TRANSPORTISTA", ruta: "/transportista/reclamos",
  api: { "GET /reclamos": { cuerpo: lista }, "GET /reclamos/3/foto/recogida": { cuerpo: "jpeg" }, ...api },
});

describe("Reclamos del transportista (RF-02.11)", () => {
  it("el menú del transportista tiene Reclamos", () => {
    expect(MENUS.ADMIN_TRANSPORTISTA.map((m) => m.texto)).toContain("Reclamos");
  });

  it("muestra los bultos al recoger y al entregar, la foto, y responde un reclamo abierto", async () => {
    const { fetchMock } = montar([reclamo()], { "PATCH /reclamos/3/respuesta": { status: 204 } });
    const tarjeta = (await screen.findByText("PED-0142")).closest("article") as HTMLElement;
    expect(within(tarjeta).getByText("3 bultos · Solo había tres")).toBeTruthy();
    expect(within(tarjeta).getByText("Bultos incompletos")).toBeTruthy();
    expect(await within(tarjeta).findByAltText("Foto de la recogida")).toBeTruthy();
    await userEvent.click(within(tarjeta).getByRole("button", { name: "Responder" }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar respuesta" }));
    expect(screen.getByRole("alert").textContent).toBe("Escribe tu respuesta");
    await userEvent.type(screen.getByLabelText("Tu respuesta para la plataforma"), "Recogimos tres: hay foto");
    await userEvent.click(screen.getByRole("button", { name: "Enviar respuesta" }));
    expect(await within(tarjeta).findByText("Recogimos tres: hay foto")).toBeTruthy();
    expect(cuerpos(fetchMock, "/reclamos/3/respuesta")).toEqual([{ texto: "Recogimos tres: hay foto" }]);
    expect(within(tarjeta).queryByRole("button", { name: "Responder" })).toBeNull();
  });

  it("sin botón en los respondidos ni en los resueltos", async () => {
    montar([
      reclamo({ respuesta: { texto: "Ya lo explicamos", en: "2026-12-11T10:00:00Z" }, recogida: null }),
      reclamo({ id: 4, codigo: "PED-0150", estado: "RESUELTO", notaResolucion: "Listo", recogida: null }),
    ]);
    expect(await screen.findByText("Ya lo explicamos")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Responder" })).toBeNull();
    expect(screen.getAllByText("Sin evidencia de la recogida")).toHaveLength(2);
  });

  it("sin reclamos lo dice", async () => {
    montar([]);
    expect(await screen.findByText("No hay reclamos de tus rutas.")).toBeTruthy();
  });
});
