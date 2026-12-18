import { expect, test } from "@playwright/test";
import {
  API, apiGet, cerrarRutasDe, codigoPedido, conductorDeRuta, correo, CUENTAS, crearPedido, crearPedidoApi, diaHabil, entrar, paginaMovil, token,
} from "./helpers";

test.describe.configure({ mode: "serial" });

const FECHA = diaHabil(22); // otra fecha que la del ciclo del pedido
const FECHA_CONDUCTOR = diaHabil(36); // no cae en la de otro caso ni pasando el fin de semana al lunes
type Pedido = { id: number; estado: string; rutaId: number | null };
const s = { pedido: 0, rutaId: 0, conductor: "" };

test("E2E-13 el conductor reporta una incidencia que impide seguir y avisan a la plataforma y al cliente", async ({ browser, page }) => {
  await entrar(page, CUENTAS.cliente);
  s.pedido = await crearPedido(page, { destino: "Zona Franca Las Américas, Santo Domingo Este", pesoKg: 400, volumenM3: 2, bultos: 8, fecha: FECHA });
  s.rutaId = (await apiGet<Pedido>(CUENTAS.cliente, `/pedidos/${s.pedido}`)).rutaId ?? 0;
  await cerrarRutasDe(FECHA);
  s.conductor = await conductorDeRuta(s.rutaId);

  const movil = await paginaMovil(browser);
  await entrar(movil, s.conductor);
  await movil.clock.setFixedTime(new Date(`${FECHA}T08:00:00-04:00`));
  await movil.reload();
  await movil.getByRole("link", { name: "Reportar incidencia" }).click();
  await movil.getByRole("group", { name: "Qué pasó" }).getByRole("radio").first().check();
  await movil.getByLabel("Detalle").fill("Se dañó el camión en la autopista; no puedo seguir.");
  await movil.getByRole("checkbox", { name: "Necesito que pasen la carga a otro camión" }).check();
  await movil.getByRole("button", { name: "Enviar reporte" }).click();
  await expect(movil.getByText("Reporte enviado")).toBeVisible();
  await movil.context().close();

  const asunto = `Incidencia en la ruta R-${String(s.rutaId).padStart(4, "0")}`;
  expect(await correo(CUENTAS.plataforma, asunto)).toContain("Se dañó el camión");
  await correo(CUENTAS.cliente, asunto);
});

test("E2E-14 la plataforma reasigna la carga a otro camión y resuelve la incidencia", async ({ page }) => {
  await entrar(page, CUENTAS.plataforma);
  await page.goto("/plataforma/incidencias");
  await page.getByRole("button", { name: new RegExp(`R-${String(s.rutaId).padStart(4, "0")}`) }).first().click();
  const detalle = page.getByRole("region", { name: "Detalle de la incidencia" });
  await expect(detalle).toContainText("Pidió pasar la carga a otro camión");

  await detalle.getByRole("button", { name: "Reasignar pedidos" }).click();
  const modal = page.getByRole("dialog", { name: "Reasignar pedidos" });
  await modal.getByRole("group", { name: "Camión que recibe la carga" }).getByRole("radio").first().check();
  await modal.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Pedidos reasignados")).toBeVisible();
  await correo(CUENTAS.cliente, `Cambio de camión en tu pedido ${codigoPedido(s.pedido)}`);

  await detalle.getByRole("button", { name: "Marcar resuelta" }).click();
  const resolver = page.getByRole("dialog");
  await resolver.getByLabel("Nota de resolución (opcional)").fill("Carga pasada a otro camión; sigue la ruta.");
  await resolver.getByRole("button", { name: "Marcar resuelta" }).click();
  await expect(page.getByText("Incidencia resuelta")).toBeVisible();
  await expect(detalle).toContainText("RESUELTA");
});

test("E2E-18 el admin del transportista cambia el conductor de una ruta que no ha comenzado", async ({ page }) => {
  // 8,500 kg abren la ruta en el camión de 15,000 kg; al cerrar pasa al más barato donde caben, el de 10,000 kg de Transportes Duarte.
  const { pedido } = await crearPedidoApi(CUENTAS.cliente, { destino: "villaMella", pesoKg: 8500, volumenM3: 10, fecha: FECHA_CONDUCTOR });
  await cerrarRutasDe(FECHA_CONDUCTOR);
  await entrar(page, CUENTAS.adminTransportista);
  await page.goto("/transportista/conductores");
  await page.getByRole("row", { name: /Carlos Guzmán/ }).getByRole("button", { name: /Asignar ruta|Cambiar/ }).click();
  const modal = page.getByRole("dialog");
  await modal.getByRole("button", { name: new RegExp(`^R-${String(pedido.rutaId).padStart(4, "0")}`) }).click();
  await expect(modal).toHaveCount(0);

  const rutas = await apiGet<{ id: number; placa: string; estadoOperativo: string; conductor: { nombre: string } | null }[]>(CUENTAS.adminTransportista, "/rutas");
  const ruta = rutas.find((r) => r.id === pedido.rutaId);
  expect(ruta?.conductor?.nombre).toBe("Carlos Guzmán");
  expect(ruta).toMatchObject({ placa: "L000101", estadoOperativo: "PROGRAMADA" });
});

test("E2E-19 la plataforma ve su panel y la evolución de calificaciones", async ({ page }) => {
  await entrar(page, CUENTAS.plataforma);
  for (const rotulo of ["PEDIDOS ACTIVOS", "RUTAS DE HOY", "OCUPACIÓN PROMEDIO", "AHORRO GENERADO (HISTÓRICO)"]) {
    await expect(page.getByText(rotulo, { exact: true })).toBeVisible();
  }
  // Con la suite completa está la calificación de E2E-16; si este archivo corre solo, el panel lo dice.
  const tabla = page.getByRole("table", { name: "Evolución de calificaciones" });
  await expect(tabla.or(page.getByText("Sin calificaciones en los últimos 6 meses."))).toBeVisible();
});

test("E2E-20 un recurso de otra empresa responde como inexistente y el conductor no recibe precios", async ({ page }) => {
  const propios = new Set((await apiGet<Pedido[]>(CUENTAS.cliente, "/pedidos")).map((p) => p.id));
  const ajeno = (await apiGet<Pedido[]>(CUENTAS.plataforma, "/pedidos")).find((p) => !propios.has(p.id));
  expect(ajeno, "hay pedidos de otras sucursales en los datos").toBeTruthy();
  const r = await fetch(`${API}/pedidos/${ajeno?.id}`, { headers: { Authorization: `Bearer ${await token(CUENTAS.cliente)}` } });
  expect(r.status).toBe(404);

  await entrar(page, CUENTAS.cliente);
  await page.goto(`/empresa/pedidos/${ajeno?.id}`);
  await expect(page.getByText("Pedido no encontrado").first()).toBeVisible();

  const rutasConductor = JSON.stringify(await apiGet<unknown>(CUENTAS.conductor, "/rutas"));
  expect(rutasConductor).not.toMatch(/costo|precio/i);
});

test("E2E-21 sin señal la entrega se guarda en el teléfono y se envía al volver, con la hora real", async ({ browser }) => {
  const fecha = diaHabil(29); // fecha propia: no comparte ruta con otros casos
  const { pedido } = await crearPedidoApi(CUENTAS.cliente, { destino: "zonaFranca", pesoKg: 200, volumenM3: 1, fecha });
  await cerrarRutasDe(fecha);
  const conductor = await conductorDeRuta(pedido.rutaId ?? 0);
  const recogida = await fetch(`${API}/pedidos/${pedido.id}/recogida`, { method: "POST", headers: { Authorization: `Bearer ${await token(conductor)}` } });
  expect(recogida.status).toBe(204);
  const codigo = /Código de entrega: (\d{6})/.exec(await correo(CUENTAS.cliente, `Recogimos tu pedido ${codigoPedido(pedido.id)}`))?.[1] ?? "";

  // Sin reloj fijo: la hora del teléfono es la que se registra y el backend la valida contra la suya.
  const movil = await paginaMovil(browser);
  await entrar(movil, conductor);
  await movil.goto(`/conductor/rutas/${pedido.rutaId}/paradas/${pedido.id}/entrega`);
  await movil.getByLabel("Recibido por").fill("Recepción sin señal");
  await movil.context().setOffline(true);
  await movil.getByLabel("Dígito 1").click();
  await movil.keyboard.type(codigo);
  const toque = Date.now();
  await movil.getByRole("button", { name: "Confirmar entrega" }).click();
  await expect(movil.getByText("Guardada sin conexión: se enviará al volver la señal")).toBeVisible();
  await expect(movil.getByText("1 confirmación pendiente de enviar")).toBeVisible();
  await movil.waitForTimeout(10_000); // para distinguir la hora del toque de la de reconexión
  await movil.context().setOffline(false);
  await expect(movil.getByText("1 confirmación pendiente de enviar")).toHaveCount(0, { timeout: 20_000 });

  const entregado = await apiGet<{ estado: string; entrega: { en: string; recibidoPor: string } }>(CUENTAS.cliente, `/pedidos/${pedido.id}`);
  expect(entregado).toMatchObject({ estado: "ENTREGADO", entrega: { recibidoPor: "Recepción sin señal" } });
  expect(Math.abs(new Date(entregado.entrega.en).getTime() - toque)).toBeLessThan(5_000);
  await movil.context().close();
});

test("E2E-47 el conductor no puede entregar, devuelve la carga al origen y la ruta se completa y se cobra", async ({ browser }) => {
  const fecha = diaHabil(43); // fecha propia: la ruta solo lleva este pedido
  const { pedido } = await crearPedidoApi(CUENTAS.cliente, { destino: "zonaFranca", pesoKg: 200, volumenM3: 1, fecha });
  await cerrarRutasDe(fecha);
  const conductor = await conductorDeRuta(pedido.rutaId ?? 0);
  const recogida = await fetch(`${API}/pedidos/${pedido.id}/recogida`, { method: "POST", headers: { Authorization: `Bearer ${await token(conductor)}` } });
  expect(recogida.status).toBe(204);

  const movil = await paginaMovil(browser);
  await entrar(movil, conductor);
  await movil.goto(`/conductor/rutas/${pedido.rutaId}/paradas/${pedido.id}/no-entrega`);
  await movil.getByLabel("No estaba el destinatario").check();
  await movil.getByRole("button", { name: "Registrar no entrega" }).click();
  await expect(movil.getByText(`${codigoPedido(pedido.id)}: la carga vuelve al origen al final de la ruta`)).toBeVisible();
  await movil.goto(`/conductor/rutas/${pedido.rutaId}/paradas/${pedido.id}/devolucion`); // la ruta es de otro día: no sale en Ruta de hoy
  await movil.getByLabel("Recibido por").fill("Encargado de almacén");
  await movil.getByRole("button", { name: "Confirmar devolución" }).click();
  await expect(movil.getByText(`Devolución de ${codigoPedido(pedido.id)} confirmada`)).toBeVisible();
  await movil.context().close();

  const devuelto = await apiGet<{ estado: string; intento: { motivo: string; devueltoA: string } }>(CUENTAS.cliente, `/pedidos/${pedido.id}`);
  expect(devuelto).toMatchObject({ estado: "DEVUELTO", intento: { motivo: "AUSENTE", devueltoA: "Encargado de almacén" } });
  expect((await apiGet<{ estado: string }>(CUENTAS.cliente, `/pedidos/${pedido.id}/factura`)).estado).toBe("PAGADA");
});
