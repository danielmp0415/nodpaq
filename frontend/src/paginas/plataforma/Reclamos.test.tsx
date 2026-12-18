import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReclamoListado } from "../../api/reclamos";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";

const reclamo = (extra: Partial<ReclamoListado> = {}): ReclamoListado => ({
  id: 3, pedidoId: 142, codigo: "PED-0142", empresa: "Ferretería Sur", tipo: "FALTANTE", detalle: "Faltó una caja", estado: "ABIERTO",
  creadoEn: "2026-12-10T15:00:00Z", resueltoEn: null, notaResolucion: null, ...extra,
});

describe("Reclamos (plataforma)", () => {
  it("lista los abiertos con su pedido y empresa, y resuelve uno con una nota obligatoria", async () => {
    const { fetchMock } = montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/reclamos", api: {
      "GET /reclamos": { cuerpo: [reclamo(), reclamo({ id: 4, codigo: "PED-0150", pedidoId: 150, estado: "RESUELTO", notaResolucion: "Listo" })] },
      "PATCH /reclamos/3": { cuerpo: reclamo({ estado: "RESUELTO", notaResolucion: "Se repuso la caja", resueltoEn: "2026-12-11T12:00:00Z" }) },
    } });
    const tabla = await screen.findByRole("table", { name: "Reclamos" });
    expect(within(tabla).getByRole("link", { name: "PED-0142" }).getAttribute("href")).toBe("/plataforma/pedidos/142");
    expect(within(tabla).getByText("Ferretería Sur")).toBeTruthy();
    expect(within(tabla).queryByText("PED-0150")).toBeNull(); // solo abiertos por defecto
    await userEvent.click(within(tabla).getByRole("button", { name: "Resolver" }));
    await userEvent.click(screen.getByRole("button", { name: "Marcar resuelto" }));
    expect(screen.getByRole("alert").textContent).toBe("Escribe la nota de resolución");
    await userEvent.type(screen.getByLabelText("Nota para el cliente"), "Se repuso la caja");
    await userEvent.click(screen.getByRole("button", { name: "Marcar resuelto" }));
    expect(await screen.findByText("Reclamo resuelto")).toBeTruthy();
    expect(cuerpos(fetchMock, "/reclamos/3")[0]).toEqual({ nota: "Se repuso la caja" });
    await userEvent.click(screen.getByRole("button", { name: "Todos (2)" }));
    expect(screen.getByText("PED-0150")).toBeTruthy();
  });

  it("antes de resolver ve la respuesta del transportista y las dos evidencias", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/reclamos", api: {
      "GET /reclamos": { cuerpo: [reclamo({
        respuesta: { texto: "Recogimos tres", en: "2026-12-11T10:00:00Z" },
        recogida: { bultos: 3, nota: null, tieneFoto: false }, entrega: { bultosCompletos: true, nota: "Firmó María", tieneFoto: true },
      })] },
      "GET /reclamos/3/foto/entrega": { cuerpo: "jpeg" },
    } });
    await userEvent.click(await screen.findByRole("button", { name: "Resolver" }));
    const modal = screen.getByRole("dialog");
    expect(within(modal).getByText("Transportista: Recogimos tres")).toBeTruthy();
    expect(within(modal).getByText("3 bultos")).toBeTruthy();
    expect(within(modal).getByText("Bultos completos · Firmó María")).toBeTruthy();
    expect(await within(modal).findByAltText("Foto de la entrega")).toBeTruthy();
  });

  it("sin respuesta del transportista lo dice", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/reclamos", api: { "GET /reclamos": { cuerpo: [reclamo({ respuesta: null })] } } });
    await userEvent.click(await screen.findByRole("button", { name: "Resolver" }));
    expect(within(screen.getByRole("dialog")).getByText("El transportista aún no responde")).toBeTruthy();
  });
});
