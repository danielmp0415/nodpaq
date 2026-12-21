import { expect, test } from "@playwright/test";
import { API, apiGet, apiPost, codigoPedido, CUENTAS, crearPedido, crearPedidoApi, diaHabil, entrar, token, type PedidoApi } from "./helpers";

// Consolidación, precios, horarios, cancelación con cargo y reintento de pago (procesos 03, 04 y 05).
// Cada caso usa su propia fecha, lejos de las de los otros archivos y de los datos semilla.
test.describe.configure({ mode: "serial" });

const DIA_COTIZAR = diaHabil(40);
const DIA_PRECIO = diaHabil(26);
const DIA_CAPACIDAD = diaHabil(33);

type Ruta = { id: number; estado: string };
type Parada = { pedidoId: number; tipo: string; orden: number; horaEstimada: string | null };
const pedido = (id: number) => apiGet<PedidoApi>(CUENTAS.plataforma, `/pedidos/${id}`);

test("E2E-30 al cotizar muestra la hora y las ventanas, y avisa si con los horarios puestos va en ruta nueva", async ({ page }) => {
  await entrar(page, CUENTAS.cliente);
  await page.goto("/empresa/pedidos/nuevo");
  await expect(page.getByLabel("Origen (recogida)")).not.toHaveValue(""); // la sucursal llega asíncrona (ver crearPedido)
  await page.getByLabel("Destino (entrega)").selectOption({ label: "Villa Mella, Santo Domingo Norte" });
  await page.getByLabel("Peso (kg)").fill("200");
  await page.getByLabel("Volumen (m³)").fill("1");
  await page.getByLabel("Bultos").fill("3");
  await page.getByLabel("Fecha de recogida").fill(DIA_COTIZAR);
  await page.getByRole("button", { name: "Ver precio y horario" }).click();
  await expect(page.getByText("Recogida estimada")).toBeVisible();
  await expect(page.getByText("Ventana de recogida")).toBeVisible();
  await expect(page.getByText("Ventana de entrega")).toHaveCount(0);
  await expect(page.getByText("Por ahora va solo en el camión: el precio baja si otros pedidos se suman a la ruta.")).toBeVisible();

  await page.getByLabel("Recoger desde").fill("15:30");
  await page.getByLabel("Entregar hasta").fill("19:00");
  await page.getByRole("button", { name: "Ver precio y horario" }).click();
  await expect(page.getByText("Ventana de entrega")).toBeVisible();
  await expect(page.getByText(/Con esos horarios ninguna ruta compartida sirve/)).toBeVisible();
});

test("E2E-31 el precio baja cuando otro pedido se suma a la ruta, sube si se cancela y nunca supera el envío individual", async ({ page }) => {
  const a = (await crearPedidoApi(CUENTAS.cliente, { destino: "villaMella", pesoKg: 300, volumenM3: 1.5, fecha: DIA_PRECIO })).pedido;
  expect(a.precioCotizado).toBeLessThanOrEqual(a.precioIndividual);

  const b = await crearPedidoApi(CUENTAS.adminEmpresa, { destino: "villaMella", pesoKg: 300, volumenM3: 1.5, fecha: DIA_PRECIO });
  expect(b.evaluacion.rutaNueva).toBe(false);
  expect(b.pedido.rutaId).toBe(a.rutaId);
  const conB = await pedido(a.id);
  expect(conB.precioCotizado).toBeLessThan(a.precioCotizado); // RF-04.2: el ahorro llega también al pedido que ya estaba
  expect(conB.precioCotizado).toBeLessThanOrEqual(conB.precioIndividual);

  // RF-03.6 y RF-05.4: la ruta se reoptimizó con las 4 paradas, cada pedido se recoge antes de entregarse y todas tienen hora.
  const plan = await apiGet<{ paradas: Parada[] }>(CUENTAS.plataforma, `/pedidos/${a.id}/ruta`);
  const orden = [...plan.paradas].sort((x, y) => x.orden - y.orden);
  expect(orden).toHaveLength(4);
  for (const id of [a.id, b.pedido.id]) {
    const i = (tipo: string) => orden.findIndex((p) => p.pedidoId === id && p.tipo === tipo);
    expect(i("RECOGIDA")).toBeLessThan(i("ENTREGA"));
  }
  expect(orden.every((p) => p.horaEstimada !== null)).toBe(true);

  // El cliente lo ve como ESTIMADO, con su hora de recogida.
  await entrar(page, CUENTAS.cliente);
  await page.goto(`/empresa/pedidos/${a.id}`);
  await expect(page.getByText("ESTIMADO").first()).toBeVisible();
  await expect(page.getByText(/Recogida estimada/)).toBeVisible();
  expect(conB.horaRecogidaEstimada).not.toBeNull();
  expect(conB.ventanaRecogida).not.toBeNull();

  const r = await apiPost(CUENTAS.adminEmpresa, `/pedidos/${b.pedido.id}/cancelar`, {});
  expect(r.status).toBe(200);
  const sinB = await pedido(a.id);
  expect(sinB.precioCotizado).toBeGreaterThan(conB.precioCotizado);
  expect(sinB.precioCotizado).toBeLessThanOrEqual(sinB.precioIndividual);
});

test("E2E-32 una ruta sin capacidad se descarta, y la ruta que llega al 90 % se cierra sola", async ({ page }) => {
  // El camión más grande (15,000 kg) recibe la primera carga: 12,000 kg (80 %), la ruta sigue abierta.
  const p1 = (await crearPedidoApi(CUENTAS.cliente, { destino: "villaMella", pesoKg: 12000, volumenM3: 10, fecha: DIA_CAPACIDAD })).pedido;
  expect(p1.estado).toBe("ASIGNADO");

  // RF-03.3: 4,000 kg no caben en los 3,000 libres → esa ruta se descarta y va a una ruta nueva.
  await entrar(page, CUENTAS.cliente);
  const p2 = await crearPedido(page, { destino: "Zona Franca Las Américas, Santo Domingo Este", pesoKg: 4000, volumenM3: 5, bultos: 10, fecha: DIA_CAPACIDAD });
  await expect(page.getByText("Excede peso disponible")).toBeVisible();
  await expect(page.getByText("Creamos una ruta nueva para tu pedido")).toBeVisible();
  expect((await pedido(p2)).rutaId).not.toBe(p1.rutaId);

  // RF-05.1: 1,600 kg más llevan la primera ruta a 13,600 / 15,000 (91 %) y se cierra sin esperar el corte.
  const p3 = (await crearPedidoApi(CUENTAS.cliente, { destino: "villaMella", pesoKg: 1600, volumenM3: 1, fecha: DIA_CAPACIDAD })).pedido;
  expect(p3.rutaId).toBe(p1.rutaId);
  const rutas = await apiGet<Ruta[]>(CUENTAS.plataforma, "/rutas");
  expect(rutas.find((r) => r.id === p1.rutaId)?.estado).toBe("PROGRAMADA");
  expect((await pedido(p1.id)).estado).toBe("PROGRAMADO");
});

/** Mañana, o pasado mañana desde las 18:00 (la misma regla que el formulario): siempre a menos de 72 h. */
function fechaCercana(): string {
  const d = new Date();
  d.setDate(d.getDate() + (d.getHours() >= 18 ? 2 : 1));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

test("E2E-33 cancelar a menos de 72 h de la recogida cobra el cargo escalonado", async ({ page }) => {
  const { pedido: p } = await crearPedidoApi(CUENTAS.cliente, { destino: "zonaFranca", pesoKg: 150, volumenM3: 0.8, fecha: fechaCercana() });
  expect(p.cargoCancelacion?.porcentaje).toBeGreaterThan(0);

  await entrar(page, CUENTAS.cliente);
  await page.goto(`/empresa/pedidos/${p.id}`);
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  const dialogo = page.getByRole("dialog", { name: "Cancelar pedido" });
  await expect(dialogo).toContainText(/Se cobrará un cargo de RD\$ [\d,.]+ \(\d+ ?% del precio vigente\)/);
  await dialogo.getByRole("button", { name: "Confirmar cancelación" }).click();
  await expect(page.getByText(`Pedido ${codigoPedido(p.id)} cancelado`)).toBeVisible();

  expect((await pedido(p.id)).estado).toBe("CANCELADO");
  const factura = await fetch(`${API}/pedidos/${p.id}/factura`, { headers: { Authorization: `Bearer ${await token(CUENTAS.cliente)}` } });
  expect(factura.status).toBe(200); // el cargo queda facturado
});

test("E2E-34 un pago rechazado queda pendiente y el cliente lo reintenta desde el recibo", async ({ page }) => {
  // Datos semilla: la factura del pedido PED-0005 (Ferretería Nacional, Visa 0077) quedó PENDIENTE_PAGO.
  await entrar(page, "pedro.almonte@ferrenacional.do");
  await page.goto("/empresa/pedidos/5/recibo");
  await expect(page.getByText("PAGO PENDIENTE")).toBeVisible();

  await page.getByRole("button", { name: "Reintentar pago" }).click();
  const pasarela = page.getByRole("dialog", { name: "Pasarela de pago (simulada)" });
  await expect(pasarela).toContainText("0077");
  await pasarela.getByRole("button", { name: "Simular fallo" }).click();
  await expect(page.getByText("El pago fue rechazado: la factura sigue pendiente")).toBeVisible();
  await expect(page.getByText("PAGO PENDIENTE")).toBeVisible();

  await page.getByRole("button", { name: "Reintentar pago" }).click();
  await pasarela.getByRole("button", { name: "Pagar" }).click();
  await expect(page.getByText("Pago aprobado")).toBeVisible();
  await expect(page.getByText("PAGADA", { exact: true })).toBeVisible();
});
