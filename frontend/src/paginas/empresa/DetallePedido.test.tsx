import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FacturaDTO, PedidoDTO, PlanRuta } from "../../api/tipos";
import { cuerpos } from "../../test/fetch";
import { montarConApi } from "../../test/montar";
import { paradasFalsas, pedidoFalso, planFalso } from "../../test/pedido";


const plan: PlanRuta = { ...planFalso, paradas: paradasFalsas };

const factura: FacturaDTO = {
  numero: "REC-0142", ncf: "B0100000142", emitidaEn: "2026-11-19T22:00:00Z", estado: "EMITIDA", pago: null, pedido: pedidoFalso(), empresa: { nombre: "Distribuidora Ozama, SRL", rnc: "131000001" }, tarjeta: { marca: "VISA", ultimos4: "4242" },
  ruta: { id: 34, placa: "L-284519", fechaRecogida: "2026-11-20" },
  desglose: {
    distanciaPedidoKm: 45, tonKm: 54, costoRuta: 6144, participacion: 0.3857, precio: 2369.83,
    precioIndividual: 2880, ahorro: 510.17, itbis: 426.57, total: 2796.4,
  },
};

type Extra = { pedido?: Partial<PedidoDTO>; api?: Parameters<typeof montarConApi>[0]["api"] };
const montar = (ruta: string, { pedido = {}, api = {} }: Extra = {}) =>
  montarConApi({
    rol: "CLIENTE", ruta,
    api: { "GET /pedidos/148": { cuerpo: pedidoFalso(pedido) }, "GET /pedidos/148/ruta": { cuerpo: plan }, ...api },
  });

const fila = (rotulo: string) => screen.getByText(rotulo).parentElement!;

describe("Detalle del pedido (09a–09c)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("encabezado común: código, estado, trayecto, precio ESTIMADO y pestañas", async () => {
    montar("/empresa/pedidos/148", { pedido: { precioCotizado: 2369.83 } });
    expect(await screen.findByRole("heading", { name: "PED-0148" })).toBeTruthy();
    expect(screen.getAllByText("ASIGNADO A RUTA").length).toBeGreaterThan(0);
    expect(screen.getByText("Calle del Sol 5 – Villa Mella")).toBeTruthy();
    expect(screen.getByText("RD$ 2,369.83")).toBeTruthy();
    expect(screen.getByText("ESTIMADO")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Plan de ruta" }).getAttribute("href")).toBe("/empresa/pedidos/148/ruta");
    expect(screen.getByRole("link", { name: "Recibo" }).getAttribute("href")).toBe("/empresa/pedidos/148/recibo");
  });

  it("Resumen muestra ton-km, participación (38.57 %) y ahorro", async () => {
    montar("/empresa/pedidos/148", { pedido: { tonKm: 54, participacion: 0.3857, precioIndividual: 2880, ahorro: 510.17 } });
    expect(await screen.findByText("38.57 %")).toBeTruthy();
    expect(within(fila("Tu ton-km")).getByText("54.0")).toBeTruthy();
    expect(within(fila("Envío individual")).getByText("RD$ 2,880.00")).toBeTruthy();
    expect(within(fila("Ahorro vs. envío individual")).getByText("RD$ 510.17")).toBeTruthy();
    expect(await screen.findByText("Peso 82 % · Volumen 75 %")).toBeTruthy(); // 4,100/5,000 kg · 15/20 m³
    expect(screen.getByText("CAPACIDAD DE LA RUTA R-0034")).toBeTruthy();
    expect(screen.getByText("TÚ 800 kg")).toBeTruthy();
  });

  it("Resumen muestra quién lleva el pedido, sin enlaces para el cliente", async () => {
    montar("/empresa/pedidos/148", { pedido: { transporte: { placa: "L-284519", conductor: "Pedro Gómez", transportista: { id: 7, nombre: "Transportes Cibao" } } } });
    expect(within(await screen.findByText("Transportista").then((e) => e.parentElement!)).getByText("Transportes Cibao")).toBeTruthy();
    expect(within(fila("Conductor")).getByText("Pedro Gómez")).toBeTruthy();
    expect(within(fila("Camión")).getByText("L-284519")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Transportes Cibao" })).toBeNull();
  });

  it("Resumen lista las incidencias de la ruta con su estado y la nota de resolución; sin ellas no hay bloque", async () => {
    const incidencias = [
      { tipo: "Avería del camión", estado: "RESUELTA", creadaEn: "2026-11-20T13:10:00Z", resueltaEn: "2026-11-20T14:00:00Z", notaResolucion: "Se cambió el camión" },
      { tipo: "Tráfico", estado: "ABIERTA", creadaEn: "2026-11-20T15:00:00Z", resueltaEn: null, notaResolucion: null },
    ];
    montar("/empresa/pedidos/148", { pedido: { incidencias } });
    const bloque = await screen.findByRole("region", { name: "Incidencias" });
    expect(within(bloque).getByText("Avería del camión")).toBeTruthy();
    expect(within(bloque).getByText("Se cambió el camión")).toBeTruthy();
    expect(within(bloque).getByText("RESUELTA")).toBeTruthy();
    expect(within(bloque).getByText("ABIERTA")).toBeTruthy();
    cleanup();
    montar("/empresa/pedidos/148");
    expect(await screen.findByText("123456")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Incidencias" })).toBeNull();
  });

  it("entregado hace menos de 72 h: «Reportar un problema» abre el formulario y envía el reclamo", async () => {
    const entrega = { en: new Date(Date.now() - 3_600_000).toISOString(), recibidoPor: "Pedro", bultosCompletos: true, nota: null, tieneFoto: false };
    const reclamo = { id: 3, tipo: "FALTANTE" as const, detalle: "Faltó una caja", estado: "ABIERTO" as const, creadoEn: new Date().toISOString(), resueltoEn: null, notaResolucion: null };
    const { fetchMock } = montar("/empresa/pedidos/148", {
      pedido: { estado: "ENTREGADO", entrega }, api: { "POST /pedidos/148/reclamo": { status: 201, cuerpo: { reclamo } } },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Reportar un problema" }));
    await userEvent.selectOptions(screen.getByLabelText("Qué pasó"), "FALTANTE");
    await userEvent.type(screen.getByLabelText("Cuéntanos el problema"), "Faltó una caja");
    await userEvent.click(screen.getByRole("button", { name: "Enviar reclamo" }));
    const bloque = await screen.findByRole("region", { name: "Reclamo" });
    expect(within(bloque).getByText("Faltante")).toBeTruthy();
    expect(within(bloque).getByText("ABIERTO")).toBeTruthy();
    expect(cuerpos(fetchMock, "/pedidos/148/reclamo")[0]).toEqual({ tipo: "FALTANTE", detalle: "Faltó una caja" });
  });

  it("reclamo resuelto muestra la nota; pasadas 72 h no se ofrece reportar", async () => {
    const reclamo = { tipo: "DANO" as const, detalle: "Caja mojada", estado: "RESUELTO" as const, creadoEn: "2026-11-20T16:00:00Z", resueltoEn: "2026-11-21T12:00:00Z", notaResolucion: "Se repuso la caja" };
    const entrega = { en: "2026-11-20T15:25:00Z", recibidoPor: "Pedro", bultosCompletos: true, nota: null, tieneFoto: false };
    montar("/empresa/pedidos/148", { pedido: { estado: "ENTREGADO", entrega, reclamo } });
    const bloque = await screen.findByRole("region", { name: "Reclamo" });
    expect(within(bloque).getByText("Se repuso la caja")).toBeTruthy();
    expect(within(bloque).getByText("Daño")).toBeTruthy();
    cleanup();
    montar("/empresa/pedidos/148", { pedido: { estado: "ENTREGADO", entrega } });
    expect(await screen.findByText("Pedro")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reportar un problema" })).toBeNull();
  });

  it("Resumen muestra el código de entrega", async () => {
    montar("/empresa/pedidos/148");
    expect(await screen.findByText("123456")).toBeTruthy();
    expect(screen.getByText("Entrégale este código a quien reciba la mercancía")).toBeTruthy();
  });

  it("ENTREGADO muestra hora, quién recibió, bultos, nota y foto en lugar del código", async () => {
    const crear = vi.fn(() => "blob:foto");
    const revocar = vi.fn();
    vi.stubGlobal("URL", class extends URL { static createObjectURL = crear; static revokeObjectURL = revocar; });
    const entrega = { en: "2026-11-20T15:25:00Z", recibidoPor: "Pedro Gómez", bultosCompletos: false, nota: "Faltó una caja", tieneFoto: true };
    const { fetchMock } = montar("/empresa/pedidos/148", {
      pedido: { estado: "ENTREGADO", entrega, recogidoEn: "2026-11-20T11:55:00Z" },
      api: { "GET /pedidos/148/foto-entrega": { cuerpo: "jpeg" } },
    });
    expect(await screen.findByText("Pedro Gómez")).toBeTruthy();
    expect(screen.getByText("Vie 20 nov 2026 · 11:25")).toBeTruthy();
    expect(screen.getByText("Incompletos")).toBeTruthy();
    expect(screen.getByText("Faltó una caja")).toBeTruthy();
    expect(screen.queryByText("123456")).toBeNull();
    expect(screen.getByText("KM 3").closest("li")?.className).toMatch(/hecho/); // el último paso ya no es "actual"
    await waitFor(() => expect(screen.getByRole("img", { name: "Foto de la entrega" }).getAttribute("src")).toBe("blob:foto"));
    const llamada = fetchMock.mock.calls.find(([u]) => u.endsWith("/foto-entrega"));
    expect(llamada?.[1]?.credentials).toBe("include");
    cleanup();
    expect(revocar).toHaveBeenCalledWith("blob:foto"); // la URL temporal se libera al desmontar
  });

  it("ENTREGADO sin foto (404) no muestra imagen", async () => {
    const entrega = { en: "2026-11-20T15:25:00Z", recibidoPor: "Pedro Gómez", bultosCompletos: true, nota: null, tieneFoto: true };
    const { fetchMock } = montar("/empresa/pedidos/148", { pedido: { estado: "ENTREGADO", entrega } });
    expect(await screen.findByText("Completos")).toBeTruthy();
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => u.endsWith("/foto-entrega"))).toBe(true));
    expect(screen.queryByRole("img", { name: "Foto de la entrega" })).toBeNull();
    expect(screen.queryByText("No encontrado")).toBeNull();
  });

  it("muestra la recogida: bultos contados de los del pedido, la nota y la foto (RF-07.7)", async () => {
    const recogida = { bultos: 11, nota: "Falta una caja", tieneFoto: true };
    montar("/empresa/pedidos/148", { pedido: { estado: "EN_TRANSITO", bultos: 12, recogida }, api: { "GET /pedidos/148/foto-recogida": { cuerpo: "jpeg" } } });
    expect(await screen.findByText("11 de 12")).toBeTruthy();
    expect(screen.getByText("Falta una caja")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("img", { name: "Foto de la recogida" })).toBeTruthy());
  });

  it("EN_DEVOLUCION muestra el intento con su motivo y la foto, sin código de entrega", async () => {
    const intento = { motivo: "RECHAZADO" as const, nota: "No quiso firmar", en: "2026-11-20T15:25:00Z", tieneFoto: true, devueltoEn: null, devueltoA: null };
    montar("/empresa/pedidos/148", { pedido: { estado: "EN_DEVOLUCION", intento }, api: { "GET /pedidos/148/foto-intento": { cuerpo: "jpeg" } } });
    expect((await screen.findAllByText("EN DEVOLUCIÓN")).length).toBeGreaterThan(0);
    expect(screen.getByText("Rechazó la carga")).toBeTruthy();
    expect(screen.getByText("No quiso firmar")).toBeTruthy();
    expect(screen.getByText("La carga vuelve al punto de recogida al final de la ruta.")).toBeTruthy();
    expect(screen.queryByText("123456")).toBeNull();
    const paso = screen.getByText("No se pudo entregar").closest("li");
    expect(paso?.getAttribute("aria-current")).toBe("step");
    expect(paso?.textContent).toContain("11:25");
    expect(screen.queryByText("Entregado")).toBeNull();
    await waitFor(() => expect(screen.getByRole("img", { name: "Foto del intento de entrega" })).toBeTruthy());
  });

  it("DEVUELTO muestra quién recibió la carga de vuelta", async () => {
    const intento = { motivo: "AUSENTE" as const, nota: null, en: "2026-11-20T15:25:00Z", tieneFoto: false, devueltoEn: "2026-11-20T18:00:00Z", devueltoA: "Almacén" };
    montar("/empresa/pedidos/148", { pedido: { estado: "DEVUELTO", intento } });
    expect((await screen.findAllByText("DEVUELTO")).length).toBeGreaterThan(0);
    expect(screen.getByText("No estaba el destinatario")).toBeTruthy();
    expect(screen.getByText("Almacén")).toBeTruthy();
    const ultimo = screen.getByText("KM 4").closest("li");
    expect(ultimo?.className).toMatch(/hecho/);
    expect(ultimo?.textContent).toContain("14:00");
  });

  it("EN_TRANSITO muestra la hora de recogida", async () => {
    montar("/empresa/pedidos/148", { pedido: { estado: "EN_TRANSITO", recogidoEn: "2026-11-20T11:55:00Z" } });
    expect(await screen.findByText("Recogido a las 07:55")).toBeTruthy();
  });

  it("Plan de ruta oculta la dirección de las paradas ajenas y muestra '—' sin horas", async () => {
    montar("/empresa/pedidos/148/ruta");
    const lista = await screen.findByRole("list", { name: "Paradas" });
    const items = within(lista).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(within(items[0]).getByText("Recogida de tu pedido")).toBeTruthy();
    expect(within(items[0]).getByText("Parque Industrial de Haina")).toBeTruthy();
    expect(items[1].textContent).toBe("2Recogida · otra empresa—");
    expect(within(items[2]).getByText("Entrega · otra empresa")).toBeTruthy();
    expect(within(items[3]).getByText("Entrega de tu pedido")).toBeTruthy();
    expect(screen.getAllByText("—")).toHaveLength(4);
    expect(screen.getByText("Las paradas de otras empresas no muestran datos comerciales.")).toBeTruthy();
    expect(screen.getByText("4 paradas · 42 km")).toBeTruthy();
    expect(screen.queryByText(/ubicación/)).toBeNull(); // la ruta no está en curso: no se consulta el camión
  });

  it("Plan de ruta con la ruta en curso muestra la última ubicación del camión con su hora", async () => {
    const hace8s = new Date(Date.now() - 8_000).toISOString();
    const { fetchMock: mock } = montar("/empresa/pedidos/148/ruta", {
      pedido: { estado: "PROGRAMADO" },
      api: {
        "GET /pedidos/148/ruta": { cuerpo: { ...plan, estadoOperativo: "EN_CURSO" } },
        "GET /pedidos/148/posicion": { cuerpo: { lat: 18.5, lng: -69.9, actualizada: hace8s } },
      },
    });
    expect(await screen.findByText(/^Camión: última ubicación hace [89] s$/)).toBeTruthy();
    expect(mock.mock.calls.some(([url]) => url.endsWith("/pedidos/148/posicion"))).toBe(true);
  });

  it("Plan de ruta con el pedido ya entregado no consulta el camión", async () => {
    const { fetchMock: mock } = montar("/empresa/pedidos/148/ruta", {
      pedido: { estado: "ENTREGADO" },
      api: { "GET /pedidos/148/ruta": { cuerpo: { ...plan, estadoOperativo: "EN_CURSO" } } },
    });
    await screen.findByText("4 paradas · 42 km");
    expect(mock.mock.calls.some(([url]) => url.endsWith("/posicion"))).toBe(false);
  });

  it("Plan de ruta marca las paradas hechas", async () => {
    const paradas = paradasFalsas.map((p, i) => ({ ...p, horaEstimada: "2026-11-20T11:55:00Z", completadaEn: i === 0 ? "2026-11-20T12:00:00Z" : null }));
    montar("/empresa/pedidos/148/ruta", { api: { "GET /pedidos/148/ruta": { cuerpo: { ...plan, estadoOperativo: "EN_CURSO", paradas } } } });
    const items = within(await screen.findByRole("list", { name: "Paradas" })).getAllByRole("listitem");
    expect(within(items[0]).getByText("HECHA")).toBeTruthy();
    expect(within(items[1]).getByText("AHORA")).toBeTruthy();
    expect(within(items[2]).getByText("PENDIENTE")).toBeTruthy();
    expect(within(items[0]).getByText("07:55")).toBeTruthy();
  });

  it("ruta EN_CURSO sin paradas hechas: la primera es AHORA y las demás PENDIENTE", async () => {
    montar("/empresa/pedidos/148/ruta", { api: { "GET /pedidos/148/ruta": { cuerpo: { ...plan, estadoOperativo: "EN_CURSO" } } } });
    const items = within(await screen.findByRole("list", { name: "Paradas" })).getAllByRole("listitem");
    expect(within(items[0]).getByText("AHORA")).toBeTruthy();
    expect(screen.getAllByText("PENDIENTE")).toHaveLength(3);
  });

  it("ruta PROGRAMADA no muestra insignias de parada", async () => {
    montar("/empresa/pedidos/148/ruta", { api: { "GET /pedidos/148/ruta": { cuerpo: { ...plan, estadoOperativo: "PROGRAMADA" } } } });
    await screen.findByRole("list", { name: "Paradas" });
    expect(screen.queryByText("AHORA")).toBeNull();
    expect(screen.queryByText("PENDIENTE")).toBeNull();
  });

  it("Recibo con 409 muestra 'El recibo se emite cuando la ruta cierra'", async () => {
    montar("/empresa/pedidos/148/recibo", { api: { "GET /pedidos/148/factura": { status: 409, cuerpo: { error: "La ruta no ha cerrado" } } } });
    expect(await screen.findByText("El recibo se emite cuando la ruta cierra")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Recibo" }).getAttribute("aria-current")).toBe("page"); // dentro de la pestaña
    expect(screen.queryByText("La ruta no ha cerrado")).toBeNull();
  });

  it("Cancelar pedido muestra el cargo, confirma y recarga el pedido", async () => {
    const { fetchMock } = montar("/empresa/pedidos/148", { api: { "POST /pedidos/148/cancelar": { cuerpo: { pedido: pedidoFalso(), cargo: { porcentaje: 0.2, monto: 322.56 } } } } });
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar pedido" }));
    const modal = screen.getByRole("dialog", { name: "Cancelar pedido" });
    expect(within(modal).getByText("Se cobrará un cargo de RD$ 322.56 (20 % del precio vigente) en este momento.")).toBeTruthy();
    await userEvent.click(within(modal).getByRole("button", { name: "Confirmar cancelación" }));
    expect(await screen.findByText("Pedido PED-0148 cancelado")).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/pedidos/148")).length).toBeGreaterThan(1); // recargó
  });

  it("sin cargo dice que no tiene costo; un error se muestra; Volver cierra", async () => {
    montar("/empresa/pedidos/148", {
      pedido: { cargoCancelacion: { porcentaje: 0, monto: 0 } },
      api: { "POST /pedidos/148/cancelar": { status: 409, cuerpo: { error: "La carga ya fue recogida: el pedido no se puede cancelar" } } },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Cancelar pedido" }));
    expect(screen.getByText("Cancelar ahora no tiene costo.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));
    expect(await screen.findByText("La carga ya fue recogida: el pedido no se puede cancelar")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("antes de recoger muestra las ventanas de recogida y de entrega", async () => {
    const ventanas = { ventanaRecogida: { inicio: "2026-11-20T13:00:00Z", fin: "2026-11-20T21:00:00Z" }, ventanaEntrega: { inicio: "2026-11-20T16:00:00Z", fin: "2026-11-20T20:00:00Z" } };
    montar("/empresa/pedidos/148", { pedido: ventanas });
    expect(await screen.findByText("Ventana de recogida: 09:00–17:00")).toBeTruthy();
    expect(screen.getByText("Ventana de entrega: 12:00–16:00")).toBeTruthy();
  });

  it("sin cargoCancelacion (ya recogido) no hay botón; cancelado muestra SIN EFECTO", async () => {
    montar("/empresa/pedidos/148", { pedido: { estado: "CANCELADO", cargoCancelacion: null } });
    expect(await screen.findByText("SIN EFECTO")).toBeTruthy();
    expect(screen.getAllByText("CANCELADO").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Cancelar pedido" })).toBeNull();
    expect(screen.getByText("Este pedido se canceló.")).toBeTruthy();
    expect(screen.queryByText(/Ventana de recogida/)).toBeNull();
    expect(screen.queryByText(/previsto/)).toBeNull();
  });

  it("Recibo de un pedido cancelado: solo el cargo, sin ruta ni ahorro", async () => {
    const cargo = { ...factura, ruta: null, pedido: pedidoFalso({ estado: "CANCELADO" }), desglose: { ...factura.desglose, precio: 322.56 } };
    montar("/empresa/pedidos/148/recibo", { pedido: { estado: "CANCELADO" }, api: { "GET /pedidos/148/factura": { cuerpo: cargo } } });
    expect(await screen.findByText("Cargo por cancelación")).toBeTruthy();
    expect(within(fila("Ruta")).getByText("—")).toBeTruthy();
    expect(screen.getByText("Cargo por cancelación · PED-0148")).toBeTruthy();
    expect(screen.queryByText(/Ahorro vs. envío individual/)).toBeNull();
    expect(screen.queryByText("Participación")).toBeNull();
  });

  it("Recibo PAGADA muestra el estado sin botón de reintento", async () => {
    montar("/empresa/pedidos/148/recibo", { api: { "GET /pedidos/148/factura": { cuerpo: { ...factura, estado: "PAGADA" } } } });
    expect(await screen.findByText("PAGADA")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reintentar pago" })).toBeNull();
  });

  it("Recibo con pago pendiente: la pasarela simulada permite simular un fallo y luego pagar", async () => {
    const pendiente = { ...factura, estado: "PENDIENTE_PAGO" as const };
    const { fetchMock } = montar("/empresa/pedidos/148/recibo", {
      api: { "GET /pedidos/148/factura": { cuerpo: pendiente }, "POST /pedidos/148/factura/pagar": { cuerpo: pendiente } },
    });
    expect(await screen.findByText("PAGO PENDIENTE")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar pago" }));
    const pasarela = screen.getByRole("dialog", { name: "Pasarela de pago (simulada)" });
    expect(within(pasarela).getByText("RD$ 2,796.40")).toBeTruthy();
    expect(within(pasarela).getByText("Visa •••• 4242")).toBeTruthy();
    await userEvent.click(within(pasarela).getByRole("button", { name: "Simular fallo" }));
    expect(await screen.findByText("El pago fue rechazado: la factura sigue pendiente")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const pagos = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/factura/pagar"));
    expect(JSON.parse(pagos[0][1]?.body as string)).toEqual({ simularFallo: true });
  });

  it("en la versión de producción la pasarela no ofrece «Simular fallo»", async () => {
    vi.stubEnv("PROD", true);
    const pendiente = { ...factura, estado: "PENDIENTE_PAGO" as const };
    montar("/empresa/pedidos/148/recibo", { api: { "GET /pedidos/148/factura": { cuerpo: pendiente } } });
    await userEvent.click(await screen.findByRole("button", { name: "Reintentar pago" }));
    const pasarela = screen.getByRole("dialog");
    expect(within(pasarela).queryByRole("button", { name: "Simular fallo" })).toBeNull();
    expect(within(pasarela).getByRole("button", { name: "Pagar" })).toBeTruthy();
  });

  it("sin tarjeta predeterminada la pasarela lo dice y no deja pagar; el recibo muestra el último intento", async () => {
    const pago = { estado: "RECHAZADO" as const, fecha: "2026-11-20T10:00:00.000Z", referencia: "SIM-1", metodo: "MASTERCARD •••• 4444" };
    const pendiente = { ...factura, estado: "PENDIENTE_PAGO" as const, tarjeta: null, pago };
    montar("/empresa/pedidos/148/recibo", { api: { "GET /pedidos/148/factura": { cuerpo: pendiente } } });
    expect(await screen.findByText("Último intento: MASTERCARD •••• 4444")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar pago" }));
    const pasarela = screen.getByRole("dialog");
    expect(within(pasarela).getByText(/no tiene tarjeta predeterminada/)).toBeTruthy();
    expect(within(pasarela).getByRole<HTMLButtonElement>("button", { name: "Pagar" }).disabled).toBe(true);
  });

  it("Pagar en la pasarela aprueba y recarga el recibo; un error se muestra en la pasarela", async () => {
    const pendiente = { ...factura, estado: "PENDIENTE_PAGO" as const };
    montar("/empresa/pedidos/148/recibo", {
      api: { "GET /pedidos/148/factura": { cuerpo: pendiente }, "POST /pedidos/148/factura/pagar": { cuerpo: { ...factura, estado: "PAGADA" } } },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Reintentar pago" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Pagar" }));
    expect(await screen.findByText("Pago aprobado")).toBeTruthy();
    cleanup();
    montar("/empresa/pedidos/148/recibo", {
      api: { "GET /pedidos/148/factura": { cuerpo: pendiente }, "POST /pedidos/148/factura/pagar": { status: 409, cuerpo: { error: "La factura no tiene un cobro pendiente" } } },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Reintentar pago" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Pagar" }));
    expect(await within(screen.getByRole("dialog")).findByText("La factura no tiene un cobro pendiente")).toBeTruthy();
  });

  it("Recibo de un pedido cancelado sin cargo lo dice", async () => {
    montar("/empresa/pedidos/148/recibo", { pedido: { estado: "CANCELADO", cargoCancelacion: null }, api: { "GET /pedidos/148/factura": { status: 409, cuerpo: { error: "x" } } } });
    expect(await screen.findByText("Cancelado sin cargo: no hay recibo")).toBeTruthy();
  });

  it("Descargar PDF baja la factura con su nombre", async () => {
    const crear = vi.fn(() => "blob:factura");
    Object.assign(URL, { createObjectURL: crear, revokeObjectURL: vi.fn() });
    const clic = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    montar("/empresa/pedidos/148/recibo", { api: { "GET /pedidos/148/factura": { cuerpo: factura }, "GET /pedidos/148/factura.pdf": { cuerpo: "%PDF" } } });
    await userEvent.click(await screen.findByRole("button", { name: "Descargar PDF" }));
    await waitFor(() => expect(clic).toHaveBeenCalled());
    expect((clic.mock.contexts[0] as HTMLAnchorElement).download).toBe("Factura REC-0142 PED-0148.pdf");
    clic.mockRestore();
  });

  it("Recibo emitido muestra REC-0142, el desglose y el botón Imprimir", async () => {
    const imprimir = vi.spyOn(window, "print").mockImplementation(() => {});
    montar("/empresa/pedidos/148/recibo", { api: { "GET /pedidos/148/factura": { cuerpo: factura } } });
    expect(await screen.findByText("REC-0142")).toBeTruthy();
    expect(screen.getByText("Distribuidora Ozama, SRL")).toBeTruthy();
    expect(screen.getByText("NCF B0100000142")).toBeTruthy();
    expect(within(fila("Ruta")).getByText("R-0034 · L-284519")).toBeTruthy();
    expect(within(fila("Término")).getByText("Tarjeta VISA •••• 4242")).toBeTruthy();
    expect(screen.getByText("Transporte compartido · PED-0148")).toBeTruthy();
    expect(screen.getByText(/Ahorro vs. envío individual: RD\$ 510.17/)).toBeTruthy();
    // El PDF toma el nombre del título de la pestaña: uno distinto por factura.
    // El título lo pone un efecto que corre después de pintar: esperarlo (con la máquina cargada llega tarde).
    await waitFor(() => expect(document.title).toBe("Factura REC-0142 PED-0148"));
    expect(within(fila("Subtotal")).getByText("RD$ 2,369.83")).toBeTruthy();
    expect(within(screen.getByText("ITBIS", { selector: "dt" }).parentElement!).getByText("RD$ 426.57")).toBeTruthy();
    expect(within(fila("TOTAL")).getByText("RD$ 2,796.40")).toBeTruthy();
    expect(within(screen.getByRole("table")).getByText("54.0")).toBeTruthy(); // cantidad en ton-km
    expect(screen.getByRole("table", { name: "Detalle de la factura" }).tabIndex).toBe(0); // en el teléfono se desplaza de lado: con teclado hay que poder enfocarla
    expect(within(fila("Participación")).getByText("38.57 %")).toBeTruthy();
    expect(within(fila("Costo total de la ruta")).getByText("RD$ 6,144.00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Descargar PDF" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Imprimir" }));
    expect(imprimir).toHaveBeenCalled();
    // Al imprimir solo sale el recibo: migas, encabezado y pestañas van en .cabecera (oculta en @media print; jsdom no aplica media queries).
    const cabecera = screen.getByRole("link", { name: "Pedidos" }).closest("div");
    expect(cabecera?.contains(screen.getByRole("heading", { name: "PED-0148" }))).toBe(true);
    expect(cabecera?.contains(screen.getByRole("link", { name: "Recibo" }))).toBe(true);
    expect(cabecera?.className).toMatch(/cabecera/);
  });

  it("Recibo con otro error muestra el mensaje y permite reintentar", async () => {
    montar("/empresa/pedidos/148/recibo", { api: { "GET /pedidos/148/factura": { status: 500, cuerpo: { error: "Falló" } } } });
    expect(await screen.findByText("Falló")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });

  it("pedido de otra empresa o sucursal (404) muestra 'Pedido no encontrado' con enlace a Pedidos", async () => {
    montarConApi({ rol: "ADMIN_CLIENTE", ruta: "/empresa/pedidos/999/ruta" });
    expect(await screen.findByText("Pedido no encontrado")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a Pedidos" }).getAttribute("href")).toBe("/empresa/pedidos");
  });

  it("el 404 de un pedido en plataforma enlaza a Pedidos de plataforma sin hablar de 'tu empresa'", async () => {
    montarConApi({ rol: "ADMIN_PLATAFORMA", ruta: "/plataforma/pedidos/999/ruta" });
    expect(await screen.findByText("Pedido no encontrado")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir a Pedidos" }).getAttribute("href")).toBe("/plataforma/pedidos");
    expect(screen.queryByText(/tu empresa/)).toBeNull();
  });

  it("si el pedido no carga por otro error, muestra el mensaje con Reintentar", async () => {
    montarConApi({ rol: "CLIENTE", ruta: "/empresa/pedidos/148", api: { "GET /pedidos/148": { status: 500, cuerpo: { error: "Caído" } } } });
    expect(await screen.findByText("Caído")).toBeTruthy();
  });
});
