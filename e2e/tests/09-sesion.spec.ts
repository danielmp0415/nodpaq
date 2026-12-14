import { expect, test, type Page } from "@playwright/test";
import { API, correo, CUENTAS, entrar, paginaMovil } from "./helpers";

/** Lo que podría leer un script inyectado en la página: ni el JWT ni el token del dispositivo (64 hexadecimales). */
async function sinTokensALaVista(page: Page): Promise<void> {
  const visible = await page.evaluate(() => document.cookie + JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(visible).not.toMatch(/eyJ|[0-9a-f]{64}/);
}
const cookieDe = async (page: Page, nombre: string) => (await page.context().cookies()).find((c) => c.name.startsWith(nombre));
const cerrarSesion = (page: Page) => page.getByRole("button", { name: "Cerrar sesión" }).click();
const formulario = (page: Page) => expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();

test("E2E-42 la sesión vive en una cookie HttpOnly: sobrevive a la recarga y cerrar sesión la borra", async ({ page }) => {
  await entrar(page, CUENTAS.cliente);
  expect(await cookieDe(page, "sesion")).toMatchObject({ httpOnly: true, sameSite: "Strict", path: "/" });
  await sinTokensALaVista(page);
  await page.reload();
  await expect(page).toHaveURL(/\/empresa/);
  await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  await cerrarSesion(page);
  await formulario(page);
  await expect.poll(() => cookieDe(page, "sesion")).toBeUndefined();
  expect((await page.context().request.get(`${API}/perfil`)).status()).toBe(401);
});

test("E2E-43 con «Recordar este dispositivo» el segundo paso se pide una vez, también tras cerrar sesión", async ({ page }) => {
  const clave = "demo1234";
  await entrar(page, CUENTAS.adminTransportista);
  const dosPasos = (activo: boolean) => page.context().request.patch(`${API}/perfil/dos-pasos`, { data: { activo, password: clave } });
  expect((await dosPasos(true)).status()).toBe(204);
  await cerrarSesion(page);
  await formulario(page);

  await page.getByLabel("Correo").fill(CUENTAS.adminTransportista);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  const codigo = /(\d{6})/.exec(await correo(CUENTAS.adminTransportista, "Tu código de verificación"))?.[1] ?? "";
  await page.getByLabel("Dígito 1").click();
  await page.keyboard.type(codigo);
  await page.getByLabel("Recordar este dispositivo durante 30 días").check();
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/transportista/);
  await sinTokensALaVista(page);

  await cerrarSesion(page);
  await formulario(page);
  expect(await cookieDe(page, "dispositivo")).toMatchObject({ httpOnly: true, sameSite: "Strict" });
  await entrar(page, CUENTAS.adminTransportista);
  await expect(page).toHaveURL(/\/transportista/); // sin pasar por el código
  expect((await dosPasos(false)).status()).toBe(204); // deja la cuenta como estaba
});

test("E2E-44 cerrar sesión sin señal se completa al volver, y no borra un inicio de sesión nuevo", async ({ browser }) => {
  const movil = await paginaMovil(browser);
  await entrar(movil, CUENTAS.conductor);
  await movil.context().setOffline(true);
  await cerrarSesion(movil);
  await formulario(movil);
  expect(await movil.evaluate(() => Object.keys(localStorage))).toEqual(["cierre-pendiente"]);
  expect(await cookieDe(movil, "sesion")).toBeDefined(); // sin señal la app no puede borrarla
  await movil.context().setOffline(false);
  await expect.poll(() => cookieDe(movil, "sesion")).toBeUndefined();

  // El servidor no responde al cierre, pero sí al login: el cierre pendiente se descarta.
  await movil.route("**/auth/logout", (r) => r.abort());
  await entrar(movil, CUENTAS.conductor);
  await cerrarSesion(movil);
  await formulario(movil);
  await entrar(movil, CUENTAS.conductor);
  await movil.unroute("**/auth/logout");
  await movil.reload();
  await expect(movil.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
  expect(await movil.evaluate(() => localStorage.getItem("cierre-pendiente"))).toBeNull();
  await movil.context().close();
});
