import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { apiGet, CUENTAS, entrar, paginaMovil } from "./helpers";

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

// Detalles: el primer elemento de cada lista de los datos semilla.
type ConId = { id: number; rutaId?: number | null };
const primero = async (correo: string, ruta: string, filtro: (x: ConId) => boolean = () => true) => {
  const x = (await apiGet<ConId[]>(correo, ruta)).find(filtro);
  expect(x, `${ruta} sin datos en la semilla`).toBeTruthy();
  return x!;
};

test("A11Y-06 pantallas públicas sin enlace válido", async ({ page }) => {
  await revisar(page, ["/restablecer", "/seguimiento/enlace-que-no-existe"]);
});

test("A11Y-07 detalles de la empresa", async ({ page }) => {
  const p = await primero(CUENTAS.adminEmpresa, "/pedidos", (x) => !!x.rutaId);
  await entrar(page, CUENTAS.adminEmpresa);
  await revisar(page, [`/empresa/pedidos/${p.id}`, `/empresa/pedidos/${p.id}/ruta`, `/empresa/pedidos/${p.id}/recibo`, `/empresa/pedidos/${p.id}/etiquetas`, "/empresa/facturacion"]);
});

test("A11Y-08 detalles del transportista y del conductor", async ({ page, browser }) => {
  const r = await primero(CUENTAS.adminTransportista, "/rutas");
  await entrar(page, CUENTAS.adminTransportista);
  await revisar(page, [`/transportista/rutas/${r.id}`, "/transportista/perfil"]);
  const c = await primero(CUENTAS.conductor, "/rutas");
  const movil = await paginaMovil(browser);
  await entrar(movil, CUENTAS.conductor);
  await revisar(movil, [`/conductor/rutas/${c.id}`]);
});

test("A11Y-09 detalles de la plataforma", async ({ page }) => {
  const [e, t, p, r] = await Promise.all([
    primero(CUENTAS.plataforma, "/admin/empresas"), primero(CUENTAS.plataforma, "/admin/transportistas"),
    primero(CUENTAS.plataforma, "/pedidos", (x) => !!x.rutaId), primero(CUENTAS.plataforma, "/rutas"),
  ]);
  await entrar(page, CUENTAS.plataforma);
  await revisar(page, [
    "/plataforma/empresas", `/plataforma/empresas/${e.id}`, `/plataforma/aprobaciones/${t.id}`, `/plataforma/pedidos/${p.id}`,
    `/plataforma/rutas/${r.id}`, "/plataforma/reclamos", "/plataforma/cobros", "/plataforma/errores", "/plataforma/perfil",
  ]);
});
