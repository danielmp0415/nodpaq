import { expect, test } from "@playwright/test";
import { apiGet, CUENTAS, entrar } from "./helpers";

// Consultas por rol: historial del conductor, supervisión de la plataforma, alcance del historial y calificaciones.
type Ruta = { id: number; estadoOperativo: string };
type Pedido = { id: number; sucursal: { id: number } | null };
const codigoRuta = (id: number) => `R-${String(id).padStart(4, "0")}`;

test("E2E-35 el conductor ve sus rutas próximas y el historial de las completadas", async ({ page }) => {
  const rutas = await apiGet<Ruta[]>(CUENTAS.conductor, "/rutas");
  const completada = rutas.find((r) => r.estadoOperativo === "COMPLETADA");
  expect(completada, "Juan Pérez tiene rutas completadas en los datos").toBeTruthy();

  await entrar(page, CUENTAS.conductor);
  await page.goto("/conductor/rutas");
  await expect(page.getByRole("heading", { name: "Mis rutas" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Próximas" })).toBeVisible();
  const historial = page.getByRole("region", { name: "Completadas" });
  await expect(historial.getByText(codigoRuta(completada?.id ?? 0)).first()).toBeVisible();
  await expect(historial).not.toContainText(/RD\$/); // el conductor no ve precios
});

test("E2E-36 la plataforma supervisa los pedidos y las rutas de todas las empresas", async ({ page }) => {
  const pedidos = await apiGet<Pedido[]>(CUENTAS.plataforma, "/pedidos");
  expect(new Set(pedidos.map((p) => p.sucursal?.id)).size).toBeGreaterThan(1);

  await entrar(page, CUENTAS.plataforma);
  await page.goto("/plataforma/pedidos");
  await expect(page.getByRole("table")).toBeVisible();
  await page.goto("/plataforma/pedidos/1");
  await expect(page.getByText("PED-0001").first()).toBeVisible();
  await page.goto("/plataforma/rutas");
  await expect(page.getByRole("heading", { name: "Rutas", exact: true })).toBeVisible();
  await expect(page.getByText("Todas las rutas de la plataforma, con su camión y su conductor.")).toBeVisible();
  await expect(page.getByRole("row", { name: /R-0001/ })).toBeVisible();
});

test("E2E-37 el usuario de sucursal ve solo los pedidos de su sucursal; el admin, los de toda la empresa", async () => {
  const propios = await apiGet<Pedido[]>(CUENTAS.cliente, "/pedidos");
  const empresa = await apiGet<Pedido[]>(CUENTAS.adminEmpresa, "/pedidos");
  expect(new Set(propios.map((p) => p.sucursal?.id)).size).toBe(1);
  const idsEmpresa = new Set(empresa.map((p) => p.id));
  expect(propios.every((p) => idsEmpresa.has(p.id))).toBe(true);
  expect(empresa.length).toBeGreaterThan(propios.length);
});

test("E2E-38 el transportista ve las calificaciones de sus conductores sin saber qué empresa las dio", async ({ page }) => {
  const suyas = await apiGet<Record<string, unknown>[]>(CUENTAS.adminTransportista, "/calificaciones");
  expect(suyas.length).toBeGreaterThan(0);
  expect(suyas.some((c) => "empresa" in c)).toBe(false);
  const todas = await apiGet<Record<string, unknown>[]>(CUENTAS.plataforma, "/calificaciones");
  expect(todas.every((c) => "empresa" in c)).toBe(true);

  await entrar(page, CUENTAS.adminTransportista);
  await page.goto("/transportista/conductores");
  await expect(page.getByRole("columnheader", { name: "Calificación" })).toBeVisible();
  await expect(page.getByText(/\d\.\d · \d+ calificaci(ón|ones)/).first()).toBeVisible();
});
