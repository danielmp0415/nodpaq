import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Cotizacion, Rol, Sucursal } from "../../api/tipos";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { evaluacionFalsa, pedidoFalso, sucursalesFalsas } from "../../test/pedido";
import { fechaMinima, TIEMPOS } from "./NuevoPedido";

const tiemposReales = { ...TIEMPOS };
beforeEach(() => Object.assign(TIEMPOS, { transformarse: 0, rotular: 0, salir: 0, leer: 0 }));
afterEach(() => Object.assign(TIEMPOS, tiemposReales));

type Api = Parameters<typeof montarConApi>[0]["api"];

const creado = { status: 201, cuerpo: { pedido: pedidoFalso(), evaluacion: evaluacionFalsa() } };
// Horas en UTC: la app las muestra en America/Santo_Domingo (UTC-4).
const cotizacion = (extra: Partial<Cotizacion> = {}): Cotizacion => ({
  precio: 1200, precioIndividual: 2176, rutaNueva: false, horaRecogida: "2026-11-20T13:00:00Z",
  ventana: { inicio: "2026-11-20T13:00:00Z", fin: "2026-11-20T21:00:00Z" }, ventanaEntrega: null, ...extra,
});

type Opciones = { rol?: Rol; sucursalId?: number; sucursales?: Sucursal[]; api?: Api; estricto?: boolean };

async function montar({ rol = "CLIENTE", sucursalId = 2, sucursales = sucursalesFalsas, api = {}, estricto = false }: Opciones = {}) {
  const r = montarConApi({
    rol, ruta: "/empresa/pedidos/nuevo", perfil: { sucursal: { id: sucursalId, nombre: "x" } }, estricto,
    api: { "GET /sucursales": { cuerpo: sucursales }, "POST /pedidos": creado, ...api },
  });
  await screen.findByRole("heading", { name: "Nuevo pedido" });
  return r;
}

async function llenar({ peso = "800", volumen = "3", bultos = "12" } = {}) {
  await userEvent.selectOptions(await screen.findByLabelText("Destino (entrega)"), "Villa Mella, Santo Domingo Norte");
  if (peso) await userEvent.type(screen.getByLabelText("Peso (kg)"), peso);
  if (volumen) await userEvent.type(screen.getByLabelText("Volumen (m³)"), volumen);
  if (bultos) await userEvent.type(screen.getByLabelText("Bultos"), bultos);
  await userEvent.type(screen.getByLabelText("Nombre de quien recibe"), "Luis Gómez");
  await userEvent.type(screen.getByLabelText("Teléfono de quien recibe"), "809-555-0199");
}

const botonCrear = () => screen.getByRole("button", { name: /^Crear pedido/ });
const crear = () => userEvent.click(botonCrear());
const fase = () => botonCrear().closest("[data-fase]")!.getAttribute("data-fase");

function diferida() {
  let resolver = () => {};
  const espera = new Promise<void>((r) => (resolver = r));
  return { espera, resolver };
}

describe("Nuevo pedido", () => {
  it("envío correcto: el botón se vuelve camión mientras espera, sale con el código y pasa a la evaluación", async () => {
    const d = diferida();
    const { router, fetchMock } = await montar({ api: { "POST /pedidos": { ...creado, espera: d.espera } } });
    await llenar();
    await crear();
    expect(fase()).toBe("cargando");
    expect(screen.getByText("Creando tu pedido…")).toBeTruthy();
    d.resolver();
    expect(await screen.findByText("Pedido PED-0148 creado")).toBeTruthy();
    expect(screen.getByText(/^Recogida /)).toBeTruthy();
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa/pedidos/148/evaluacion"));
    expect(await screen.findByText("Excede volumen disponible")).toBeTruthy();
    expect(cuerpos(fetchMock, "/pedidos")[0]).toEqual({
      origen: { direccion: "Calle del Sol 5, Santiago", provincia: "Santiago", lat: 19.45, lng: -70.69 },
      destino: { direccion: "Villa Mella, Santo Domingo Norte", provincia: "Santo Domingo", lat: 18.553, lng: -69.905 },
      pesoKg: 800, volumenM3: 3, bultos: 12, fechaRecogida: fechaMinima(),
      destinatario: { nombre: "Luis Gómez", telefono: "809-555-0199" },
    });
  });

  it("«Quién recibe»: nombre y teléfono son obligatorios; el correo es opcional y se envía si se escribe", async () => {
    const { fetchMock } = await montar();
    expect(screen.getByRole("group", { name: "Quién recibe" })).toBeTruthy();
    await llenar();
    await userEvent.clear(screen.getByLabelText("Nombre de quien recibe"));
    await userEvent.clear(screen.getByLabelText("Teléfono de quien recibe"));
    await userEvent.type(screen.getByLabelText("Teléfono de quien recibe"), "abc");
    await crear();
    expect(screen.getByText("Escribe el nombre de quien recibe")).toBeTruthy();
    expect(screen.getByText("Escribe un teléfono válido")).toBeTruthy();
    expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(0);
    await userEvent.type(screen.getByLabelText("Nombre de quien recibe"), "Luis");
    await userEvent.clear(screen.getByLabelText("Teléfono de quien recibe"));
    await userEvent.type(screen.getByLabelText("Teléfono de quien recibe"), "8095550199");
    await userEvent.type(screen.getByLabelText("Correo de quien recibe (opcional)"), "luis@ejemplo.com");
    await crear();
    await waitFor(() => expect(cuerpos(fetchMock, "/pedidos")[0]).toMatchObject({
      destinatario: { nombre: "Luis", telefono: "8095550199", correo: "luis@ejemplo.com" },
    }));
  });

  it("con «reducir movimiento» no sale el camión: pasa directo a la confirmación y luego a la evaluación", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const { router } = await montar();
    await llenar();
    await crear();
    expect(await screen.findByText("Pedido PED-0148 creado")).toBeTruthy();
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa/pedidos/148/evaluacion"));
  });

  it("en StrictMode (como en desarrollo) el camión también termina y pasa a la evaluación", async () => {
    const { router } = await montar({ estricto: true });
    await llenar();
    await crear();
    await waitFor(() => expect(router.state.location.pathname).toBe("/empresa/pedidos/148/evaluacion"));
  });

  it("si se sale de la página mientras el camión espera, no navega después", async () => {
    const d = diferida();
    const { router } = await montar({ api: { "POST /pedidos": { ...creado, espera: d.espera } } });
    await llenar();
    await crear();
    await router.navigate("/empresa");
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Nuevo pedido" })).toBeNull()); // la página ya se desmontó
    d.resolver();
    await new Promise((r) => setTimeout(r, 20));
    expect(router.state.location.pathname).toBe("/empresa");
  });

  it("doble clic en Crear pedido envía una sola vez", async () => {
    const d = diferida();
    const { fetchMock } = await montar({ api: { "POST /pedidos": { ...creado, espera: d.espera } } });
    await llenar();
    await userEvent.dblClick(botonCrear());
    expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(1);
    d.resolver();
  });

  it("error 502 conserva lo escrito y muestra el mensaje del backend", async () => {
    await montar({ api: { "POST /pedidos": { status: 502, cuerpo: { error: "No se pudo calcular la distancia" } } } });
    await llenar();
    await userEvent.type(screen.getByLabelText("Descripción de la carga (opcional)"), "Cajas de jugo");
    await crear();
    expect(await screen.findByText("No se pudo calcular la distancia")).toBeTruthy();
    expect(fase()).toBe("inicio"); // el camión vuelve a ser botón
    expect(screen.getByLabelText<HTMLInputElement>("Peso (kg)").value).toBe("800");
    expect(screen.getByLabelText<HTMLInputElement>("Descripción de la carga (opcional)").value).toBe("Cajas de jugo");
    expect(screen.getByLabelText<HTMLSelectElement>("Destino (entrega)").value).toBe("Villa Mella, Santo Domingo Norte");
  });

  it("pesoKg 0 o sin origen no envía y marca el campo", async () => {
    const sinCoordenadas: Sucursal[] = sucursalesFalsas.map((s) => ({ ...s, lat: null, lng: null }));
    const { fetchMock } = await montar({ sucursales: sinCoordenadas });
    await llenar({ peso: "0" });
    await crear();
    expect(screen.getByLabelText("Peso (kg)").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Origen (recogida)").getAttribute("aria-invalid")).toBe("true");
    expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(0);
  });

  it("bultos vacío o 0 no envía y marca el campo", async () => {
    const { fetchMock } = await montar();
    await llenar({ bultos: "" });
    await crear();
    expect(screen.getByLabelText("Bultos").getAttribute("aria-invalid")).toBe("true");
    await userEvent.type(screen.getByLabelText("Bultos"), "0");
    await crear();
    expect(screen.getByLabelText("Bultos").getAttribute("aria-invalid")).toBe("true");
    expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(0);
  });

  it.each([
    { rol: "ADMIN_CLIENTE", sucursalId: 1, nombre: "Principal", direccion: "Av. 27 de Febrero 100" },
    { rol: "CLIENTE", sucursalId: 2, nombre: "Santiago", direccion: "Calle del Sol 5, Santiago" },
  ] as const)(
    "AC y CL ven su sucursal fija, origen precargado y no envían sucursalId ($rol)", async ({ rol, sucursalId, nombre, direccion }) => {
      const { fetchMock } = await montar({ rol, sucursalId });
      expect(await screen.findByText(`Sucursal ${nombre}`)).toBeTruthy();
      expect(screen.queryByRole("combobox", { name: /Sucursal/ })).toBeNull();
      await waitFor(() => expect(screen.getByLabelText<HTMLSelectElement>("Origen (recogida)").value).toBe(direccion));
      await llenar();
      await crear();
      await waitFor(() => expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(1));
      const cuerpo = cuerpos(fetchMock, "/pedidos")[0];
      expect(cuerpo).not.toHaveProperty("sucursalId");
      expect(cuerpo?.origen).toMatchObject({ direccion });
    });

  it("vista previa en vivo muestra los datos escritos", async () => {
    await montar();
    await llenar();
    expect(screen.getByText("Calle del Sol 5 – Villa Mella")).toBeTruthy();
    expect(screen.getByText("800 kg")).toBeTruthy();
    expect(screen.getByText("3 m³")).toBeTruthy();
  });

  it("se cotiza sin quién recibe, y llenarlo después no borra la cotización", async () => {
    const { fetchMock } = await montar({ api: { "POST /pedidos/cotizacion": { cuerpo: cotizacion() } } });
    await llenar();
    await userEvent.clear(screen.getByLabelText("Nombre de quien recibe"));
    await userEvent.clear(screen.getByLabelText("Teléfono de quien recibe"));
    await userEvent.click(screen.getByRole("button", { name: "Ver precio y horario" }));
    expect(await screen.findByText("Precio estimado")).toBeTruthy();
    expect(screen.queryByText("Escribe el nombre de quien recibe")).toBeNull();
    expect(cuerpos(fetchMock, "/pedidos/cotizacion")[0]).not.toHaveProperty("destinatario");
    await userEvent.type(screen.getByLabelText("Nombre de quien recibe"), "Luis");
    expect(screen.getByText("Precio estimado")).toBeTruthy();
  });

  it("Ver precio y horario muestra la cotización y sin horarios no envía ninguno", async () => {
    const { fetchMock } = await montar({ api: { "POST /pedidos/cotizacion": { cuerpo: cotizacion() } } });
    await llenar();
    await userEvent.click(screen.getByRole("button", { name: "Ver precio y horario" }));
    expect(await screen.findByText("Precio estimado")).toBeTruthy();
    expect(screen.getAllByText("RD$ 1,200.00")).toHaveLength(2); // en la vista previa y al lado de «Crear pedido»
    expect(botonCrear().textContent).toContain("RD$ 1,200.00");
    expect(screen.getByText("Recogida estimada")).toBeTruthy();
    expect(screen.getByText("09:00")).toBeTruthy();
    expect(screen.getByText("09:00–17:00")).toBeTruthy();
    expect(screen.queryByText("Ventana de entrega")).toBeNull();
    expect(screen.queryByText(/ruta nueva|va solo en el camión/)).toBeNull(); // comparte ruta: sin aviso
    await crear();
    await waitFor(() => expect(cuerpos(fetchMock, "/pedidos")).toHaveLength(1));
    expect(cuerpos(fetchMock, "/pedidos")[0]).not.toHaveProperty("horario");
  });

  it("con horarios que ninguna ruta cumple avisa que irá en una ruta nueva; cambiar datos invalida la cotización", async () => {
    const entrega = { inicio: "2026-11-20T10:00:00Z", fin: "2026-11-20T19:00:00Z" };
    const { fetchMock } = await montar({ api: { "POST /pedidos/cotizacion": { cuerpo: cotizacion({ rutaNueva: true, precio: 2176, ventanaEntrega: entrega }) } } });
    await llenar();
    expect(screen.getByText(/Cuantos menos horarios fijes, más fácil es compartir camión y más barato sale/)).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Recoger desde"), "11:00");
    await userEvent.type(screen.getByLabelText("Entregar hasta"), "15:00");
    await userEvent.click(screen.getByRole("button", { name: "Ver precio y horario" }));
    expect(await screen.findByText(/irá en una ruta nueva y pagará el envío individual/)).toBeTruthy();
    expect(screen.getByText("Ventana de entrega")).toBeTruthy();
    expect(screen.getByText("06:00–15:00")).toBeTruthy();
    expect(cuerpos(fetchMock, "/pedidos/cotizacion")[0]).toMatchObject({ horario: { recogidaDesde: "11:00", entregaHasta: "15:00" } });
    await userEvent.type(screen.getByLabelText("Bultos"), "3");
    expect(screen.queryByText(/irá en una ruta nueva/)).toBeNull();
    expect(screen.getByText(/Pulsa «Ver precio y horario»/)).toBeTruthy();
  });

  it("sin hora elegida y en ruta nueva explica que el precio puede bajar", async () => {
    await montar({ api: { "POST /pedidos/cotizacion": { cuerpo: cotizacion({ rutaNueva: true }) } } });
    await llenar();
    await userEvent.click(screen.getByRole("button", { name: "Ver precio y horario" }));
    expect(await screen.findByText(/el precio baja si otros pedidos se suman/)).toBeTruthy();
  });

  it("si la cotización falla se muestra el error; con datos inválidos no cotiza", async () => {
    const { fetchMock } = await montar({ api: { "POST /pedidos/cotizacion": { status: 422, cuerpo: { error: "Con esa hora de recogida la entrega terminaría después de las 22:00" } } } });
    await userEvent.click(screen.getByRole("button", { name: "Ver precio y horario" }));
    expect(cuerpos(fetchMock, "/pedidos/cotizacion")).toHaveLength(0);
    await llenar();
    await userEvent.click(screen.getByRole("button", { name: "Ver precio y horario" }));
    expect(await screen.findByText("Con esa hora de recogida la entrega terminaría después de las 22:00")).toBeTruthy();
  });

  it("si falla la carga de la sucursal se muestra el error", async () => {
    await montar({ api: { "GET /sucursales": { status: 500, cuerpo: { error: "Falló la base de datos" } } } });
    expect(await screen.findByText("Falló la base de datos")).toBeTruthy();
  });
});

describe("fechaMinima", () => {
  it("es mañana antes de las 18:00 y pasado mañana desde las 18:00 (hora local)", () => {
    expect(fechaMinima(new Date(2026, 10, 30, 17, 59))).toBe("2026-12-01");
    expect(fechaMinima(new Date(2026, 10, 30, 18, 0))).toBe("2026-12-02");
    expect(fechaMinima(new Date(2026, 11, 31, 9, 0))).toBe("2027-01-01");
  });
});
