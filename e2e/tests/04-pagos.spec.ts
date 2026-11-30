import { expect, test, type Page } from "@playwright/test";
import { CLAVE_DEMO, CUENTAS, entrar } from "./helpers";

// Datos semilla: DistriCaribe tiene Visa 4242 (predeterminada) y Mastercard 4444; Transportes Duarte cobra en el Popular, cuenta …4567.
const tarjeta = (page: Page, nombre: string) => page.getByRole("listitem").filter({ hasText: nombre });

test("E2E-21 el admin de la empresa agrega una tarjeta, la hace predeterminada y la elimina", async ({ page }) => {
  await entrar(page, CUENTAS.adminEmpresa);
  await page.goto("/empresa/perfil");
  await expect(tarjeta(page, "Visa •••• 4242").getByText("PREDETERMINADA", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Agregar tarjeta" }).click();
  const modal = page.getByRole("dialog", { name: "Agregar tarjeta" });
  await modal.getByLabel("Nombre en la tarjeta").fill("María Rodríguez");
  await modal.getByLabel("Número de tarjeta").fill("4242 4242 4242 4241"); // falla el dígito verificador
  await modal.getByLabel("Vencimiento (MM/AA)").fill("10/30");
  await modal.getByLabel("CVV").fill("123");
  await modal.getByRole("button", { name: "Agregar" }).click();
  await expect(modal.getByText("El número de la tarjeta no es válido")).toBeVisible();
  await modal.getByLabel("Número de tarjeta").fill("2223 0031 2200 3222");
  await modal.getByRole("button", { name: "Agregar" }).click();
  await expect(page.getByText("Tarjeta agregada")).toBeVisible();

  const nueva = tarjeta(page, "Mastercard •••• 3222");
  await nueva.getByRole("button", { name: "Hacer predeterminada" }).click();
  await expect(nueva.getByText("PREDETERMINADA", { exact: true })).toBeVisible();
  await expect(tarjeta(page, "Visa •••• 4242").getByText("PREDETERMINADA", { exact: true })).toHaveCount(0);

  await nueva.getByRole("button", { name: "Eliminar Mastercard •••• 3222" }).click();
  await page.getByRole("dialog", { name: "Eliminar tarjeta" }).getByRole("button", { name: "Eliminar" }).click();
  await expect(page.getByText("Tarjeta eliminada")).toBeVisible();
  await expect(nueva).toHaveCount(0);
  // Al borrar la predeterminada pasa a la más reciente; se deja la Visa como estaba.
  await tarjeta(page, "Visa •••• 4242").getByRole("button", { name: "Hacer predeterminada" }).click();
  await expect(tarjeta(page, "Visa •••• 4242").getByText("PREDETERMINADA", { exact: true })).toBeVisible();
});

test("E2E-22 el operador no gestiona tarjetas y su pedido nuevo parte de la sucursal, con origen editable", async ({ page }) => {
  await entrar(page, CUENTAS.cliente);
  await page.goto("/empresa/perfil");
  await expect(page.getByRole("heading", { name: "Perfil" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Métodos de pago" })).toHaveCount(0);

  await page.goto("/empresa/pedidos/nuevo");
  const origen = page.getByLabel("Origen (recogida)");
  await expect(origen).toHaveValue("Av. Isabel Aguiar #120, Herrera");
  await origen.selectOption({ label: "Parque Industrial de Haina, San Cristóbal" });
  await expect(origen).toHaveValue("Parque Industrial de Haina, San Cristóbal");
});

test("E2E-23 el admin del transportista cambia su cuenta bancaria confirmando con su contraseña", async ({ page }) => {
  await entrar(page, CUENTAS.adminTransportista);
  await page.goto("/transportista/perfil");
  await expect(page.getByText("Pagamos a Banco Popular Dominicano · cuenta corriente terminada en 4567.")).toBeVisible();

  await page.getByLabel("Banco").fill("Banreservas");
  await page.getByLabel("Tipo de cuenta").selectOption("AHORROS");
  await page.getByLabel("Nuevo número de cuenta").fill("200-0123-4589");
  await page.getByLabel("Tu contraseña (para confirmar)").fill("no-es-la-clave");
  await page.getByRole("button", { name: "Guardar cuenta" }).click();
  await expect(page.getByText("Contraseña incorrecta")).toBeVisible();
  await expect(page).toHaveURL(/\/transportista\/perfil$/); // la sesión sigue

  await page.getByLabel("Tu contraseña (para confirmar)").fill(CLAVE_DEMO);
  await page.getByRole("button", { name: "Guardar cuenta" }).click();
  await expect(page.getByText("Cuenta bancaria guardada")).toBeVisible();
  await expect(page.getByText("Pagamos a Banreservas · cuenta ahorros terminada en 4589.")).toBeVisible();
});
