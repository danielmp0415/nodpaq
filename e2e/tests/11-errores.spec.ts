import { expect, test } from "@playwright/test";

test("E2E-46 un error que se escapa en el navegador llega al backend, sin la parte de «?» de la dirección", async ({ page }) => {
  await page.goto("/login?token=secreto");
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  const reporte = page.waitForRequest((r) => r.url().endsWith("/errores-cliente") && r.method() === "POST");
  const respuesta = page.waitForResponse((r) => r.url().endsWith("/errores-cliente"));
  await page.evaluate(() => setTimeout(() => { throw new Error("prueba e2e del reporte"); }));
  expect((await reporte).postDataJSON()).toMatchObject({ tipo: "error", mensaje: "Error: prueba e2e del reporte", ruta: "/login" });
  expect((await respuesta).status()).toBe(204);
  expect((await reporte).postData()).not.toContain("secreto");
});
