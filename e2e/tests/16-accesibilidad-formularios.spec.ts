import { expect, test, type Browser, type Page } from "@playwright/test";
import { apiGet, apiPost, auditar, cerrarRutasDe, codigoPedido, conductorDeRuta, crearPedidoApi, CUENTAS, diaHabil, entrar, paginaMovil, rutaYAdmin } from "./helpers";

// Formularios que solo aparecen en cierto estado del pedido, vacíos y con su mensaje de error. En orden: dos pedidos de la
// misma ruta, uno que se entrega y se reclama y otro que vuelve al origen.
test.describe.configure({ mode: "serial" });

const FECHA = diaHabil(81);
const CLIENTE = CUENTAS.sucursalEste;
const s = { entregado: 0, devuelto: 0, rutaId: 0, conductor: "" };

/** Revisa el formulario como llega y otra vez con el error de enviarlo así. */
async function auditarFormulario(page: Page, pantalla: string, enviar: string): Promise<void> {
  await expect(page.getByRole("button", { name: enviar, exact: true })).toBeVisible();
  await auditar(page, pantalla);
  await page.getByRole("button", { name: enviar, exact: true }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await auditar(page, `${pantalla}, con error`);
}

async function conductorEn(browser: Browser, ruta: string): Promise<Page> {
  const movil = await paginaMovil(browser);
  await entrar(movil, s.conductor);
  await movil.goto(`/conductor/rutas/${s.rutaId}/${ruta}`);
  return movil;
}

test("A11Y-10 editar un pedido", async ({ page }) => {
  const crear = async () => (await crearPedidoApi(CLIENTE, { destino: "villaMella", pesoKg: 200, volumenM3: 1, fecha: FECHA })).pedido;
  const [a, b] = [await crear(), await crear()];
  expect(b.rutaId, "los dos van en la misma ruta").toBe(a.rutaId);
  Object.assign(s, { entregado: a.id, devuelto: b.id, rutaId: a.rutaId });
  await entrar(page, CLIENTE);
  await page.goto(`/empresa/pedidos/${s.entregado}/editar`);
  await page.getByRole("button", { name: "Ver precio nuevo" }).click();
  await expect(page.getByText("Precio estimado")).toBeVisible();
  await auditar(page, "editar pedido, con el precio nuevo");
  await page.getByLabel("Peso (kg)").fill("");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByLabel("Peso (kg)")).toHaveAttribute("aria-invalid", "true");
  await auditar(page, "editar pedido, con error");
});

test("A11Y-11 el conductor recoge y entrega", async ({ browser }) => {
  await cerrarRutasDe(FECHA);
  s.conductor = await conductorDeRuta(s.rutaId);
  const movil = await conductorEn(browser, `paradas/${s.entregado}/recogida`);
  await movil.getByLabel("Bultos recogidos").fill("1"); // eran 2: exige explicar la diferencia
  await auditarFormulario(movil, "confirmar recogida", "Confirmar recogida");
  for (const id of [s.entregado, s.devuelto]) expect((await apiPost(s.conductor, `/pedidos/${id}/recogida`, { bultos: 2 })).status).toBe(204);
  await movil.goto(`/conductor/rutas/${s.rutaId}/paradas/${s.entregado}/entrega`);
  await auditarFormulario(movil, "confirmar entrega", "Confirmar entrega");
  await movil.context().close();
});

test("A11Y-12 el conductor reporta una incidencia", async ({ browser }) => {
  const movil = await conductorEn(browser, "incidencia");
  await auditarFormulario(movil, "reportar incidencia", "Enviar reporte");
  await movil.context().close();
});

test("A11Y-13 el conductor no puede entregar y devuelve la carga", async ({ browser }) => {
  const movil = await conductorEn(browser, `paradas/${s.devuelto}/no-entrega`);
  await auditarFormulario(movil, "no se pudo entregar", "Registrar no entrega");
  await movil.getByLabel("No estaba el destinatario").check();
  await movil.getByRole("button", { name: "Registrar no entrega" }).click();
  await expect(movil.getByText(`${codigoPedido(s.devuelto)}: la carga vuelve al origen al final de la ruta`)).toBeVisible();
  const { codigoEntrega: codigo } = await apiGet<{ codigoEntrega: string }>(CLIENTE, `/pedidos/${s.entregado}`);
  expect((await apiPost(s.conductor, `/pedidos/${s.entregado}/entrega`, { codigo, recibidoPor: "Recepción", bultosCompletos: false })).status).toBe(204);
  await movil.goto(`/conductor/rutas/${s.rutaId}/paradas/${s.devuelto}/devolucion`);
  await auditarFormulario(movil, "confirmar devolución", "Confirmar devolución");
  await movil.context().close();
});

test("A11Y-14 el cliente reclama y el transportista responde", async ({ page, browser }) => {
  await entrar(page, CLIENTE);
  await page.goto(`/empresa/pedidos/${s.entregado}`);
  await page.getByRole("button", { name: "Reportar un problema" }).click();
  await auditarFormulario(page, "abrir un reclamo", "Enviar reclamo");
  await page.getByRole("form", { name: "Reportar un problema" }).getByRole("textbox").fill("Llegó una caja menos");
  await page.getByRole("button", { name: "Enviar reclamo" }).click();
  await expect(page.getByRole("region", { name: "Reclamo" })).toContainText("ABIERTO");

  const transportista = await (await browser.newContext()).newPage();
  await entrar(transportista, (await rutaYAdmin(s.rutaId)).admin);
  await transportista.goto("/transportista/reclamos");
  const tarjeta = transportista.getByRole("article").filter({ hasText: codigoPedido(s.entregado) });
  await expect(tarjeta).toBeVisible();
  await auditar(transportista, "reclamos del transportista");
  await tarjeta.getByRole("button", { name: "Responder" }).click();
  await auditarFormulario(transportista, "responder un reclamo", "Enviar respuesta");
  await transportista.context().close();
});
