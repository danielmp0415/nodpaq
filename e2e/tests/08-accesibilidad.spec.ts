import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CUENTAS, entrar, paginaMovil } from "./helpers";

// Accesibilidad automática (RNF de usabilidad): axe-core revisa cada pantalla contra WCAG 2.1 A y AA.
// No reemplaza a Lighthouse ni a las pruebas con usuarios (plan de pruebas, secciones 7 y 8): solo atrapa lo detectable por código.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/** Abre cada ruta y falla (sin cortar) por cada regla violada, con los elementos afectados. */
async function revisar(page: Page, rutas: string[]): Promise<void> {
  for (const ruta of rutas) {
    await page.goto(ruta);
    await page.waitForLoadState("networkidle"); // los datos de la API llegan después del primer render
    await page.locator("[data-entrada]").waitFor({ state: "detached", timeout: 10_000 }); // la intro del landing se revisa ya terminada
    expect(new URL(page.url()).pathname, "sin redirección: se revisa la pantalla pedida").toBe(ruta);
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    const resumen = violations.map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    expect.soft(resumen, `violaciones de accesibilidad en ${ruta}`).toEqual([]);
  }
}

test("A11Y-01 pantallas públicas", async ({ page }) => {
  await revisar(page, ["/", "/login", "/registro", "/recuperar", "/terminos", "/privacidad", "/no-existe"]);
});

test("A11Y-02 empresa", async ({ page }) => {
  await entrar(page, CUENTAS.adminEmpresa);
  await revisar(page, ["/empresa", "/empresa/pedidos", "/empresa/pedidos/nuevo", "/empresa/sucursales", "/empresa/usuarios", "/empresa/perfil"]);
});

test("A11Y-03 transportista", async ({ page }) => {
  await entrar(page, CUENTAS.adminTransportista);
  await revisar(page, ["/transportista", "/transportista/rutas", "/transportista/flota", "/transportista/conductores", "/transportista/ganancias"]);
});

test("A11Y-04 conductor en el teléfono", async ({ browser }) => {
  const page = await paginaMovil(browser);
  await entrar(page, CUENTAS.conductor);
  await revisar(page, ["/conductor", "/conductor/rutas", "/conductor/perfil"]);
});

test("A11Y-05 plataforma", async ({ page }) => {
  await entrar(page, CUENTAS.plataforma);
  await revisar(page, ["/plataforma", "/plataforma/aprobaciones", "/plataforma/pedidos", "/plataforma/rutas", "/plataforma/incidencias", "/plataforma/liquidaciones"]);
});
