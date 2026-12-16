import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { GraficoMensual, type Pestana } from "./GraficoMensual";
import { GraficoPedidos } from "./GraficoPedidos";

const datos = [
  { mes: "2026-09", pedidos: 3, ingresos: 100 },
  { mes: "2026-10", pedidos: 5, ingresos: 250 },
];
const pedidos: Pestana = { id: "pedidos", texto: "Pedidos", series: [{ clave: "pedidos", nombre: "Pedidos", color: "var(--color-secondary-400)" }], formato: String, lateral: <p>la dona</p> };
const ingresos: Pestana = { id: "ingresos", texto: "Ingresos", series: [{ clave: "ingresos", nombre: "Ingresos", color: "var(--color-secondary-400)" }], formato: (n) => `RD$ ${n}` };

// La pestaña vive en `?grafico`: el gráfico necesita un router.
const enRuta = (ui: ReactElement, url = "/") => render(<MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>);

describe("GraficoMensual", () => {
  it("con dos pestañas las muestra y cambia de pestaña y de lateral", () => {
    const { container } = enRuta(<GraficoMensual datos={datos} pestanas={[pedidos, ingresos]} mes="2026-10" elegir={vi.fn()} />);
    expect(container.querySelectorAll(".recharts-bar-rectangle")).toHaveLength(2); // Recharts dibuja de verdad
    expect(container.querySelector("svg[tabindex]")).toBeNull(); // el teclado va por los botones de mes
    expect(screen.getByRole("button", { name: "Pedidos" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("la dona")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ingresos" }));
    expect(screen.getByRole("button", { name: "Ingresos" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("la dona")).toBeNull();
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("oct RD$ 250");
  });

  it("la pestaña sale de ?grafico; un id desconocido cae en la primera", () => {
    enRuta(<GraficoMensual datos={datos} pestanas={[pedidos, ingresos]} mes="2026-10" elegir={vi.fn()} />, "/?grafico=ingresos");
    expect(screen.getByRole("button", { name: "Ingresos" }).getAttribute("aria-pressed")).toBe("true");
    cleanup();
    enRuta(<GraficoMensual datos={datos} pestanas={[pedidos, ingresos]} mes="2026-10" elegir={vi.fn()} />, "/?grafico=otra");
    expect(screen.getByRole("button", { name: "Pedidos" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("con una sola pestaña no las muestra", () => {
    enRuta(<GraficoMensual datos={datos} pestanas={[ingresos]} mes="2026-10" elegir={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Ingresos" })).toBeNull();
  });

  it("los botones de mes eligen y marcan el mes elegido", () => {
    const elegir = vi.fn();
    enRuta(<GraficoMensual datos={datos} pestanas={[ingresos]} mes="2026-10" elegir={elegir} />);
    const meses = within(screen.getByRole("group", { name: "Mes" }));
    expect(meses.getByRole("button", { name: "oct" }).getAttribute("aria-pressed")).toBe("true");
    expect(meses.getByRole("button", { name: "sept" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(meses.getByRole("button", { name: "oct" }));
    expect(elegir).toHaveBeenCalledWith("2026-10");
  });

  it("la barra del mes elegido va opaca y las demás atenuadas", () => {
    const { container } = enRuta(<GraficoMensual datos={datos} pestanas={[ingresos]} mes="2026-10" elegir={vi.fn()} />);
    const opacidades = [...container.querySelectorAll(".recharts-bar-rectangle path")].map((p) => p.getAttribute("fill-opacity"));
    expect(opacidades).toEqual(["0.4", "1"]);
  });
});

describe("GraficoPedidos", () => {
  it("lista cada estado con su cuenta y los activos al centro", () => {
    const { container } = render(<GraficoPedidos porEstado={[{ estado: "EN_TRANSITO", n: 4 }, { estado: "ENTREGADO", n: 8 }]} activos={12} mes="2026-10" />);
    expect(container.querySelector("svg[tabindex]")).toBeNull();
    expect(screen.getByText("En tránsito 4")).toBeTruthy();
    expect(screen.getByText("Entregado 8")).toBeTruthy();
    expect(screen.getByText("12 activos ahora")).toBeTruthy();
  });

  it("sin pedidos lo dice con el nombre del mes", () => {
    render(<GraficoPedidos porEstado={[]} activos={3} mes="2026-10" />);
    expect(screen.getByText("Sin pedidos en octubre")).toBeTruthy();
    expect(screen.getByText("3 activos ahora")).toBeTruthy(); // los activos son de ahora, no del mes
  });
});
