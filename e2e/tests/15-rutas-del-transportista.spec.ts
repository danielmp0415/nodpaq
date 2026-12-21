import { expect, test, type Page } from "@playwright/test";
import {
  API, apiGet, atrasarRuta, cerrarRutasDe, codigoPedido, codigoRuta, conductorDeRuta, contarCorreos, correo, CUENTAS, crearPedidoApi, diaHabil, ejecutarJobs, entrar,
  paginaMovil, rutaYAdmin, type PedidoApi,
} from "./helpers";

// Lo que el transportista ve y decide sobre sus rutas. Cada caso usa sus propias fechas.
const CLIENTE = CUENTAS.sucursalEste;
const FECHA_RECHAZO = diaHabil(17);
const FECHA_GANANCIA = diaHabil(63);
const FECHA_CONDUCTOR = diaHabil(69);
const FECHA_CAMION = diaHabil(72);
const FECHA_ATRASO = diaHabil(78);
const moneda = (n: number) => `RD$ ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const centavos = (n: number) => Math.round(n * 100) / 100;

/** 8,500 kg: al cerrar, la ruta pasa al camión de 10,000 kg de Transportes Duarte, que tiene dos conductores (ver E2E-18). */
const cargaDuarte = (fecha: string) => crearPedidoApi(CLIENTE, { destino: "villaMella", pesoKg: 8500, volumenM3: 10, fecha });

test("E2E-58 el transportista ve su ganancia estimada antes de completar la ruta; el conductor, nunca", async ({ page }) => {
  const { pedido } = await cargaDuarte(FECHA_GANANCIA);
  const verDetalle = async (admin: string) => {
    await entrar(page, admin);
    await page.goto(`/transportista/rutas/${pedido.rutaId}`);
    const { precioCotizado } = await apiGet<PedidoApi>(CLIENTE, `/pedidos/${pedido.id}`);
    await expect(page.getByText("GANANCIA ESTIMADA").locator("..")).toContainText(moneda(centavos(precioCotizado - centavos(precioCotizado * 0.1)))); // menos el 10 % de comisión
  };
  await verDetalle((await rutaYAdmin(pedido.rutaId)).admin);
  await expect(page.getByText("Puede cambiar hasta que la ruta cierre")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  await cerrarRutasDe(FECHA_GANANCIA);
  await verDetalle((await rutaYAdmin(pedido.rutaId)).admin); // al cerrar pudo pasar a otro camión
  await expect(page.getByText("Puede cambiar hasta que la ruta cierre")).toHaveCount(0);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  const conductor = await conductorDeRuta(pedido.rutaId ?? 0);
  await entrar(page, conductor);
  await page.goto(`/conductor/rutas/${pedido.rutaId}`);
  await expect(page.getByRole("heading", { level: 1, name: codigoRuta(pedido.rutaId ?? 0) })).toBeVisible();
  await expect(page.getByText(/GANANCIA|RD\$/)).toHaveCount(0);
  expect(JSON.stringify(await apiGet<unknown>(conductor, "/rutas"))).not.toContain("netoEstimado");
});

/** Marca un día no disponible desde la página abierta (Flota o Conductores); el diálogo queda abierto. */
async function marcarDia(page: Page, nombre: string, fecha: string): Promise<void> {
  await page.getByRole("button", { name: `Días no disponibles de ${nombre}` }).click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Desde").fill(fecha);
  await modal.getByLabel("Hasta (opcional)").fill(fecha);
  await modal.getByRole("button", { name: "Agregar" }).click();
}

/** Quita el día marcado, para no cambiar las rutas de los demás casos. */
async function quitarDia(page: Page, nombre: string): Promise<void> {
  await page.getByRole("button", { name: `Días no disponibles de ${nombre}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Quitar/ }).click();
  await expect(page.getByRole("dialog").getByText("Sin días no disponibles.")).toBeVisible();
}

test("E2E-59 en sus días no disponibles, ni el conductor ni el camión reciben rutas, y no se marcan si ya tienen una", async ({ page }) => {
  const juan = "Juan Pérez";
  await entrar(page, CUENTAS.adminTransportista);
  await page.goto("/transportista/conductores");
  await marcarDia(page, juan, FECHA_CONDUCTOR);
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Quitar/ })).toBeVisible();
  const { pedido } = await cargaDuarte(FECHA_CONDUCTOR);
  await cerrarRutasDe(FECHA_CONDUCTOR);
  const { ruta } = await rutaYAdmin(pedido.rutaId);
  expect(ruta.conductor?.nombre).toBe("Carlos Guzmán");
  const { id } = (await apiGet<{ id: number; nombre: string }[]>(CUENTAS.adminTransportista, "/conductores")).find((c) => c.nombre === juan) ?? { id: 0 };
  const aMano = await page.context().request.patch(`${API}/rutas/${ruta.id}`, { data: { conductorId: id } });
  expect(aMano.status()).toBe(409);
  expect(await aMano.json()).toMatchObject({ error: "El conductor no está disponible ese día" });
  await page.reload();
  await quitarDia(page, juan);

  await page.goto("/transportista/flota");
  await marcarDia(page, ruta.placa, FECHA_CONDUCTOR);
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText(`Tiene la ruta ${codigoRuta(ruta.id)} en esas fechas: reasígnala antes`);
  await page.reload();
  await marcarDia(page, ruta.placa, FECHA_CAMION);
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Quitar/ })).toBeVisible();
  const otro = await cargaDuarte(FECHA_CAMION);
  await cerrarRutasDe(FECHA_CAMION);
  expect((await rutaYAdmin(otro.pedido.rutaId)).ruta.placa).not.toBe(ruta.placa);
  await page.reload();
  await quitarDia(page, ruta.placa);
});

test("E2E-60 el transportista avisa que no puede hacer una ruta y la plataforma la pasa a otro", async ({ page, browser }) => {
  const { pedido } = await cargaDuarte(FECHA_RECHAZO);
  await cerrarRutasDe(FECHA_RECHAZO);
  const antes = await rutaYAdmin(pedido.rutaId);
  const conductorAntes = await conductorDeRuta(antes.ruta.id);
  const codigo = codigoRuta(antes.ruta.id);
  await entrar(page, antes.admin);
  await page.goto(`/transportista/rutas/${antes.ruta.id}`);
  await page.getByRole("button", { name: "No puedo hacer esta ruta" }).click();
  await page.getByLabel("Motivo").fill("El camión entra a mantenimiento ese día");
  await page.getByRole("button", { name: "Avisar a la plataforma" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sigue a tu cargo hasta que la plataforma la reasigne" })).toBeVisible();
  expect(await correo(CUENTAS.plataforma, `El transportista no puede hacer la ruta ${codigo}`)).toContain("El camión entra a mantenimiento ese día");
  expect(await contarCorreos(CLIENTE, `Incidencia en la ruta ${codigo}`)).toBe(0); // a los clientes no se les avisa

  const plataforma = await (await browser.newContext()).newPage();
  await entrar(plataforma, CUENTAS.plataforma);
  await plataforma.goto("/plataforma/incidencias");
  await plataforma.getByRole("button", { name: new RegExp(codigo) }).click();
  await plataforma.getByRole("button", { name: "Reasignar pedidos" }).click();
  const modal = plataforma.getByRole("dialog", { name: "Reasignar pedidos" });
  await modal.getByRole("radio", { name: /TransVega/ }).check();
  await modal.getByRole("button", { name: "Confirmar" }).click();
  await expect(plataforma.getByText("Pedidos reasignados")).toBeVisible();
  await plataforma.context().close();

  const despues = await rutaYAdmin(antes.ruta.id);
  expect(despues.ruta.transportista.nombre).toBe("TransVega SRL");
  for (const quien of [antes.admin, conductorAntes]) await correo(quien, `La ruta ${codigo} pasó a otro camión`);
  for (const quien of [despues.admin, await conductorDeRuta(antes.ruta.id)]) await correo(quien, `Te asignaron la ruta ${codigo}`);
});

test("E2E-61 una ruta que no salió a tiempo se marca atrasada, avisa una vez y al iniciarla da la hora nueva", async ({ page, browser }) => {
  // 14,000 kg solo caben en el camión de TransVega: su conductor no tiene otra ruta en curso que tape esta en su pantalla.
  const { pedido } = await crearPedidoApi(CLIENTE, { destino: "villaMella", pesoKg: 14000, volumenM3: 10, fecha: FECHA_ATRASO });
  await cerrarRutasDe(FECHA_ATRASO);
  const { ruta, admin } = await rutaYAdmin(pedido.rutaId);
  const conductor = await conductorDeRuta(ruta.id);
  atrasarRuta(ruta.id);
  await ejecutarJobs(new Date().toISOString());
  await ejecutarJobs(new Date().toISOString());
  const asunto = `La ruta ${codigoRuta(ruta.id)} no ha salido`;
  for (const quien of [admin, conductor, CUENTAS.plataforma]) {
    await correo(quien, asunto);
    expect(await contarCorreos(quien, asunto), quien).toBe(1); // una sola vez
  }
  await correo(CLIENTE, "El camión de tu pedido no ha salido");
  await entrar(page, admin);
  await page.goto("/transportista/rutas");
  await expect(page.getByRole("row", { name: new RegExp(codigoRuta(ruta.id)) }).getByText("ATRASADA")).toBeVisible();

  const movil = await paginaMovil(browser);
  await entrar(movil, conductor);
  await expect(movil.getByRole("heading", { level: 1 })).toHaveText(`Ruta ${codigoRuta(ruta.id)} · atrasada`);
  await movil.getByRole("button", { name: "Iniciar ruta" }).click();
  await expect(movil.getByText("Ruta iniciada: ve a la primera recogida")).toBeVisible();
  await movil.context().close();
  await correo(CLIENTE, `Nueva hora de recogida de tu pedido ${codigoPedido(pedido.id)}`);
  const { horaRecogidaEstimada } = await apiGet<PedidoApi>(CLIENTE, `/pedidos/${pedido.id}`);
  expect(Math.abs(new Date(horaRecogidaEstimada ?? 0).getTime() - Date.now())).toBeLessThan(120_000); // desde el momento en que salió
});
