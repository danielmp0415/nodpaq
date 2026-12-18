import { expect, test } from "@playwright/test";
import { CUENTAS, correo, entrar } from "./helpers";

// Datos semilla: liquidaciones pendientes de Logística Oriental (R-0004, neto 3,375) y TransVega (R-0005, neto 9,000), ambos con cuenta.
// Se ejecutan en orden: E2E-24 paga una, E2E-25 el resto.
test.describe.configure({ mode: "serial" });

test("E2E-24 la plataforma paga una liquidación elegida y le llega el aviso al transportista", async ({ page }) => {
  await entrar(page, CUENTAS.plataforma);
  await page.goto("/plataforma/liquidaciones");
  await page.getByRole("checkbox", { name: "Pagar R-0005 de TransVega SRL" }).check();
  await page.getByRole("button", { name: "Pagar seleccionadas (1)" }).click();
  const modal = page.getByRole("dialog", { name: "Confirmar pago" });
  await expect(modal.getByText(/Vas a transferir RD\$ 9,000.00 a 1 transportista/)).toBeVisible();
  await modal.getByRole("button", { name: "Transferir" }).click();
  await expect(page.getByText("Pagamos 1 liquidación(es) por RD$ 9,000.00")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Pagar R-0005 de TransVega SRL" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Pagar R-0004 de Logística Oriental EIRL" })).toBeVisible();
  expect(await correo("admin@transvega.do", "Te pagamos tus liquidaciones")).toContain("RD$ 9000.00");

  await page.getByRole("button", { name: "Pagadas" }).click();
  await expect(page.getByRole("row", { name: /TransVega SRL/ }).getByText(/^PAGADA/)).toBeVisible();
});

test("E2E-25 la plataforma paga todas las pendientes de una vez", async ({ page }) => {
  await entrar(page, CUENTAS.plataforma);
  await page.goto("/plataforma/liquidaciones");
  await page.getByRole("button", { name: /^Pagar todas/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Transferir" }).click();
  await expect(page.getByText(/^Pagamos \d+ liquidación\(es\)/)).toBeVisible();
  await expect(page.getByText("No hay liquidaciones.")).toBeVisible();
});

test("E2E-26 el transportista ve sus ganancias: lo pagado por ruta, sin la comisión", async ({ page }) => {
  await entrar(page, CUENTAS.adminTransportista);
  await page.getByRole("link", { name: "Ganancias", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ganancias" })).toBeVisible();
  // La semilla pagó R-0001 el 2026-10-10: la tabla muestra lo pagado del mes elegido.
  await page.goto("/transportista/ganancias?mes=2026-10");
  const r1 = page.getByRole("row", { name: /R-0001/ });
  await expect(r1.getByText("RD$ 10,850.00")).toBeVisible();
  await expect(r1.getByText("RD$ 1,085.00")).toBeVisible();
  await expect(r1.getByText("RD$ 9,765.00")).toBeVisible();
  await expect(page.getByText("Sin cuenta bancaria no te podemos pagar")).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Transportista" })).toHaveCount(0);
});
