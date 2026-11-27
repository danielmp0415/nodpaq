import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { montarConApi } from "../../test/montar";
import { evaluacionFalsa, pedidoFalso, planFalso } from "../../test/pedido";
import type { Evaluacion } from "../../api/tipos";

const ruta = "/empresa/pedidos/148/evaluacion";
const api = { "GET /pedidos/148": { cuerpo: pedidoFalso() }, "GET /pedidos/148/ruta": { cuerpo: planFalso } };

const montar = (evaluacion: Evaluacion = evaluacionFalsa()) =>
  montarConApi({ rol: "CLIENTE", ruta: { pathname: ruta, state: { evaluacion, pedido: pedidoFalso() } }, api });

describe("Evaluación de rutas (07a)", () => {
  it("07a muestra DESCARTADA por volumen y GANADORA con costo de inserción", async () => {
    const { router } = montar();
    expect(await screen.findByText("Excede volumen disponible")).toBeTruthy();
    expect(screen.getByText("Libre: 1.3 m³ · tu pedido: 3 m³")).toBeTruthy();
    expect(screen.getByText("Desvío mayor al umbral")).toBeTruthy();
    expect(screen.getByText("Insertarlo añade +18.6 km")).toBeTruthy();
    expect(screen.getByText("+4.2 km · +RD$ 310.00 de costo de inserción")).toBeTruthy();
    expect(screen.getByText("GANADORA")).toBeTruthy();
    expect(screen.getAllByText("DESCARTADA")).toHaveLength(2);
    expect(screen.getByText("Evaluación completada en 1.8 s")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa/pedidos/148/asignado"));
  });

  it("07a cubre peso, paradas, opción válida y ruta nueva", async () => {
    const base = { deltaKm: null, costoInsercion: null, libreVolumenM3: 9, librePesoKg: 500 };
    montar({
      candidatas: [
        { ...base, opcion: 1, resultado: "DESCARTADA", motivo: "CAPACIDAD_PESO" },
        { ...base, opcion: 2, resultado: "DESCARTADA", motivo: "PARADAS" },
        { ...base, opcion: 3, resultado: "VALIDA", motivo: null, deltaKm: 2.5, costoInsercion: 120 },
      ],
      rutaNueva: true,
      duracionMs: 250,
    });
    expect(await screen.findByText("Excede peso disponible")).toBeTruthy();
    expect(screen.getByText("Libre: 500 kg · tu pedido: 800 kg")).toBeTruthy();
    expect(screen.getByText("La ruta ya tiene el máximo de paradas")).toBeTruthy();
    expect(screen.getByText("Opción válida · +2.5 km · +RD$ 120.00")).toBeTruthy();
    expect(screen.getByText("Creamos una ruta nueva para tu pedido")).toBeTruthy();
    expect(screen.getByText("Evaluación completada en 0.3 s")).toBeTruthy();
  });

  it("una sola candidata se escribe en singular", async () => {
    montar({ candidatas: [{ opcion: 1, resultado: "GANADORA", motivo: null, deltaKm: 1, costoInsercion: 50, libreVolumenM3: 9, librePesoKg: 500 }], rutaNueva: false, duracionMs: 100 });
    expect(await screen.findByText(/· 1 RUTA CANDIDATA$/)).toBeTruthy();
  });

  it("07a sin state (recarga) redirige a 07b", async () => {
    const { router } = montarConApi({ rol: "CLIENTE", ruta, api });
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa/pedidos/148/asignado"));
    expect(await screen.findByText("RD$ 1,612.80")).toBeTruthy();
  });
});
