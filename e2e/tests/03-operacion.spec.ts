import { expect, test } from "@playwright/test";
import {
  API, apiGet, cerrarRutasDe, codigoPedido, conductorDeRuta, correo, CUENTAS, crearPedido, diaHabil, entrar, paginaMovil, token,
} from "./helpers";

test.describe.configure({ mode: "serial" });

const FECHA = diaHabil(22); // otra fecha que la del ciclo del pedido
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
  await entrar(page, CUENTAS.adminTransportista);
  await page.goto("/transportista/conductores");
  await page.getByRole("row", { name: /Carlos Guzmán/ }).getByRole("button", { name: /Asignar ruta|Cambiar/ }).click();
  const modal = page.getByRole("dialog");
  const opcion = modal.getByRole("button", { name: /^R-\d+/ }).first();
  const rutaId = Number(/R-(\d+)/.exec((await opcion.textContent()) ?? "")?.[1]);
  await opcion.click();
  await expect(modal).toHaveCount(0);

  const rutas = await apiGet<{ id: number; estadoOperativo: string; conductor: { nombre: string } | null }[]>(CUENTAS.adminTransportista, "/rutas");
  const ruta = rutas.find((r) => r.id === rutaId);
  expect(ruta?.conductor?.nombre).toBe("Carlos Guzmán");
  expect(["EN_CONSOLIDACION", "PROGRAMADA"]).toContain(ruta?.estadoOperativo);
});

test("E2E-19 la plataforma ve su panel y la evolución de calificaciones", async ({ page }) => {
  await entrar(page, CUENTAS.plataforma);
  for (const rotulo of ["PEDIDOS ACTIVOS", "RUTAS DE HOY", "OCUPACIÓN PROMEDIO", "AHORRO GENERADO"]) {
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
