import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { simularApi } from "../../test/fetch";
import { Pruebalo } from "./Pruebalo";

const montar = () => render(<MemoryRouter><Pruebalo /></MemoryRouter>);
const cuerpo = (mock: ReturnType<typeof simularApi>) => JSON.parse(mock.mock.calls[0]?.[1]?.body as string) as Record<string, unknown>;

describe("Cotizar sin cuenta", () => {
  it("manda las coordenadas de las ciudades y el peso, y muestra tu parte frente al camión completo", async () => {
    const api = simularApi({ "POST /publico/cotizacion": { cuerpo: { distanciaKm: 155.4, precioCamion: 17000, precioEstimado: 3400, participacion: 0.2 } } });
    montar();
    await userEvent.selectOptions(screen.getByLabelText("Destino"), "La Romana");
    await userEvent.clear(screen.getByLabelText("Peso de tu carga (kg)"));
    await userEvent.type(screen.getByLabelText("Peso de tu carga (kg)"), "1800");
    await userEvent.click(screen.getByRole("button", { name: "Calcular precio" }));
    expect(await screen.findByText("RD$ 3,400.00")).toBeTruthy();
    expect(cuerpo(api)).toEqual({ origen: { lat: 18.4861, lng: -69.9312 }, destino: { lat: 18.4273, lng: -68.9728 }, pesoKg: 1800 });
    expect(screen.getByText("Ahorras 80 % frente al camión completo")).toBeTruthy();
    expect(screen.getByText(/155 km/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Crear cuenta y pedir" }).getAttribute("href")).toBe("/registro");
  });

  it("si ocupa el camión completo lo dice; si el servidor frena, muestra su mensaje", async () => {
    simularApi({ "POST /publico/cotizacion": { cuerpo: { distanciaKm: 50, precioCamion: 5000, precioEstimado: 5000, participacion: 1 } } });
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Calcular precio" }));
    expect(await screen.findByText("Con este peso ocupas el camión completo.")).toBeTruthy();
    simularApi({ "POST /publico/cotizacion": { status: 429, cuerpo: { error: "Demasiadas cotizaciones; espera unos minutos" } } });
    await userEvent.click(screen.getByRole("button", { name: "Calcular precio" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Demasiadas cotizaciones; espera unos minutos");
    expect(screen.queryByText("Con este peso ocupas el camión completo.")).toBeNull();
  });
});

const rastreo = {
  id: 142, estado: "EN_TRANSITO", origen: "Santo Domingo", destino: "Santiago", fechaRecogida: "2026-12-16", creadoEn: "2026-12-14T15:00:00Z",
  horaRecogidaEstimada: "2026-12-16T14:00:00Z", ventanaRecogida: null, recogidoEn: "2026-12-16T14:10:00Z", entregadoEn: null,
};

async function rastrear(api: Parameters<typeof simularApi>[0]) {
  const mock = simularApi(api);
  montar();
  await userEvent.click(screen.getByRole("tab", { name: "Rastrear un pedido" }));
  await userEvent.type(screen.getByLabelText("Código del pedido"), "PED-0142");
  await userEvent.type(screen.getByLabelText("Correo de tu empresa"), "maria@districaribe.do");
  await userEvent.click(screen.getByRole("button", { name: "Rastrear" }));
  return mock;
}

describe("Pestañas", () => {
  it("la pastilla se mueve a la pestaña elegida y las flechas del teclado cambian de pestaña", async () => {
    simularApi({});
    montar();
    const pastilla = document.querySelector<HTMLElement>("[class*=deslizante]")!;
    expect(pastilla.style.transition).toBe("none"); // la primera medida no se anima
    await userEvent.click(screen.getByRole("tab", { name: "Rastrear un pedido" }));
    expect(pastilla.style.transition).toBe("");
    expect(pastilla.style.transform).toBe("translateX(0px)");
    expect(screen.getByLabelText("Código del pedido")).toBeTruthy();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Cotizar un envío" }).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Cotizar un envío" }));
    await userEvent.keyboard("{Enter}{ArrowUp}");
    expect(screen.getByLabelText("Origen")).toBeTruthy();
    window.dispatchEvent(new Event("resize"));
  });
});

describe("Rastrear sin cuenta", () => {
  it("con código y correo muestra la carretera con el paso actual", async () => {
    const api = await rastrear({ "POST /publico/rastreo": { cuerpo: rastreo } });
    expect(await screen.findByText("PED-0142")).toBeTruthy();
    expect(cuerpo(api)).toEqual({ codigo: "PED-0142", correo: "maria@districaribe.do" });
    expect(screen.getByText("Santo Domingo → Santiago")).toBeTruthy();
    const actual = screen.getAllByRole("listitem").find((li) => li.getAttribute("aria-current") === "step")!;
    expect(within(actual).getByText(/En tránsito/)).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Rastrear un pedido" }).getAttribute("aria-selected")).toBe("true");
  });

  it("muestra la ventana de recogida si aún no se recoge, y avisa si se canceló", async () => {
    await rastrear({ "POST /publico/rastreo": { cuerpo: { ...rastreo, estado: "PROGRAMADO", recogidoEn: null, ventanaRecogida: { inicio: "2026-12-16T13:00:00Z", fin: "2026-12-16T16:00:00Z" } } } });
    expect(await screen.findByText(/Ventana de recogida/)).toBeTruthy();
  });

  it("pedido cancelado: lo dice y no promete ventana", async () => {
    await rastrear({ "POST /publico/rastreo": { cuerpo: { ...rastreo, estado: "CANCELADO", recogidoEn: null, ventanaRecogida: { inicio: "2026-12-16T13:00:00Z", fin: "2026-12-16T16:00:00Z" } } } });
    expect(await screen.findByText("Este pedido se canceló.")).toBeTruthy();
    expect(screen.queryByText(/Ventana de recogida/)).toBeNull();
  });

  it("si no coincide, muestra el mensaje del servidor sin más pistas", async () => {
    await rastrear({ "POST /publico/rastreo": { status: 404, cuerpo: { error: "No encontramos un pedido con ese código y correo" } } });
    expect((await screen.findByRole("alert")).textContent).toBe("No encontramos un pedido con ese código y correo");
  });
});
