import { expect, test, type Page } from "@playwright/test";
import {
  apiGet, apiPost, cerrarRutasDe, codigoPedido, codigoRuta, conductorDeRuta, correo, CUENTAS, crearPedidoApi, diaHabil, entrar, paginaMovil, rutaYAdmin, type PedidoApi,
} from "./helpers";

// Actividad de la cuenta, campana de cada rol y suspensión. En orden: E2E-56 usa la ruta sin completar de E2E-55.
test.describe.configure({ mode: "serial" });

const FECHA_CLIENTE = diaHabil(60);
const FECHA_TRANSPORTE = diaHabil(66);
const PEDRO = "pedro.almonte@ferrenacional.do";
const s = { admin: "", transportista: "" };

const campana = (page: Page) => page.getByRole("button", { name: /^Notificaciones/ });
const avisos = (page: Page) => page.getByRole("list", { name: "Notificaciones" });

/** Abre la campana, comprueba el aviso y que lo leído se queda leído al recargar. */
async function leerAviso(page: Page, aviso: string | RegExp): Promise<void> {
  await expect(campana(page)).toHaveAccessibleName(/^Notificaciones, \d+ sin leer$/);
  await campana(page).click();
  await expect(avisos(page).getByText(aviso)).toBeVisible();
  await expect(campana(page)).toHaveAccessibleName("Notificaciones");
  await page.reload();
  await expect(campana(page)).toHaveAccessibleName("Notificaciones");
}

async function intentarEntrar(page: Page, email: string, clave = "demo1234"): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
}

test("E2E-53 el usuario ve la actividad de su cuenta y cierra las sesiones de los demás dispositivos", async ({ page, browser }) => {
  const otro = await paginaMovil(browser);
  await entrar(otro, CUENTAS.sucursalEste);
  await intentarEntrar(page, CUENTAS.sucursalEste, "clave-equivocada");
  await entrar(page, CUENTAS.sucursalEste);
  await page.goto("/empresa/perfil");
  const actividad = page.getByRole("list", { name: "Actividad reciente" });
  await expect(actividad.getByText("Intento fallido de inicio de sesión").first()).toBeVisible();
  await expect(actividad.getByText("Inicio de sesión", { exact: true }).first()).toBeVisible();
  await expect(actividad).not.toContainText(/\d+\.\d+\.\d+\.\d+|::1/); // sin la IP

  await page.getByRole("button", { name: "Cerrar las demás sesiones" }).click();
  await page.getByRole("dialog").getByLabel("Contraseña").fill("demo1234");
  await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesiones" }).click();
  await expect(actividad.getByText("Se cerraron las demás sesiones")).toBeVisible();
  await otro.goto("/empresa/pedidos");
  await expect(otro).toHaveURL(/\/login/);
  await page.reload();
  await expect(actividad).toBeVisible(); // este dispositivo sigue dentro
  await otro.context().close();
});

test("E2E-54 la campana avisa al cliente de su pedido y lo leído es de cada usuario", async ({ page, browser }) => {
  const { pedido } = await crearPedidoApi(CUENTAS.sucursalEste, { destino: "villaMella", pesoKg: 100, volumenM3: 1, fecha: FECHA_CLIENTE });
  expect((await apiPost(CUENTAS.sucursalEste, `/pedidos/${pedido.id}/cancelar`, {})).status).toBe(200);
  const aviso = new RegExp(`Pedido ${codigoPedido(pedido.id)} cancelado`);
  const admin = await (await browser.newContext()).newPage();
  await entrar(admin, CUENTAS.adminEste);
  await entrar(page, CUENTAS.sucursalEste);
  await campana(page).click();
  await avisos(page).getByRole("link", { name: aviso }).click();
  await expect(page).toHaveURL(new RegExp(`/empresa/pedidos/${pedido.id}$`));

  await admin.reload();
  await expect(campana(admin)).toHaveAccessibleName(/sin leer$/); // quien no la ha abierto la sigue teniendo sin leer
  await campana(admin).click();
  await expect(avisos(admin).getByText(aviso)).toBeVisible();
  await admin.context().close();
});

test("E2E-55 la campana avisa la ruta asignada al transportista y al conductor, sin montos para el conductor", async ({ page, browser }) => {
  const { pedido } = await crearPedidoApi(CUENTAS.sucursalEste, { destino: "villaMella", pesoKg: 8500, volumenM3: 10, fecha: FECHA_TRANSPORTE });
  await cerrarRutasDe(FECHA_TRANSPORTE);
  const { ruta, admin } = await rutaYAdmin(pedido.rutaId);
  s.admin = admin;
  s.transportista = ruta.transportista.nombre;
  const aviso = new RegExp(`Ruta ${codigoRuta(ruta.id)} asignada`);
  await entrar(page, admin);
  await leerAviso(page, aviso);
  await campana(page).click();
  await avisos(page).getByRole("link", { name: aviso }).click();
  await expect(page).toHaveURL(new RegExp(`/transportista/rutas/${ruta.id}$`));

  const movil = await paginaMovil(browser);
  await entrar(movil, await conductorDeRuta(ruta.id));
  await leerAviso(movil, aviso); // que lo leyera el administrador no lo marcó aquí
  await campana(movil).click();
  await expect(avisos(movil)).not.toContainText("RD$");
  await movil.context().close();
});

/** Pulsa el botón y confirma en el diálogo. */
async function confirmar(page: Page, boton: ReturnType<Page["getByRole"]>, texto: string): Promise<void> {
  await boton.click();
  await page.getByRole("dialog").getByRole("button", { name: texto, exact: true }).click();
}

test("E2E-56 la plataforma suspende y reactiva cuentas, y un usuario bloqueado no lo reactiva su empresa", async ({ page, browser }) => {
  const { pedido } = await crearPedidoApi(PEDRO, { destino: "villaMella", pesoKg: 100, volumenM3: 1, fecha: FECHA_CLIENTE });
  const usuario = await (await browser.newContext()).newPage();
  await entrar(usuario, PEDRO);
  await entrar(page, CUENTAS.plataforma);
  await page.goto("/plataforma/empresas");
  await page.getByRole("row", { name: /FerreNacional/ }).getByRole("link", { name: "Ver" }).click();
  await confirmar(page, page.getByRole("button", { name: "Suspender empresa" }), "Suspender");
  await expect(page.getByText("SUSPENDIDA", { exact: true })).toBeVisible();
  await usuario.goto("/empresa/pedidos");
  await expect(usuario).toHaveURL(/\/login/); // sale al instante
  await intentarEntrar(usuario, PEDRO);
  expect((await apiGet<PedidoApi>(CUENTAS.plataforma, `/pedidos/${pedido.id}`)).estado).toBe("ASIGNADO"); // su pedido sigue

  await confirmar(page, page.getByRole("button", { name: "Reactivar empresa" }), "Reactivar");
  await expect(page.getByText("SUSPENDIDA", { exact: true })).toHaveCount(0);
  await entrar(usuario, PEDRO);
  const fila = page.getByRole("row", { name: /pedro\.almonte/ });
  await confirmar(page, fila.getByRole("button", { name: "Bloquear" }), "Bloquear");
  await expect(fila.getByText("BLOQUEADO")).toBeVisible();
  await intentarEntrar(usuario, PEDRO);
  await entrar(usuario, "elena.ruiz@ferrenacional.do");
  await usuario.goto("/empresa/usuarios");
  await usuario.getByRole("row", { name: /Pedro Almonte/ }).getByRole("button", { name: "Activar" }).click();
  await expect(usuario.getByText("La plataforma bloqueó a este usuario; solo ella puede reactivarlo")).toBeVisible();
  await confirmar(page, fila.getByRole("button", { name: "Activar" }), "Activar");
  await expect(fila.getByText("ACTIVO", { exact: true })).toBeVisible();
  await usuario.getByRole("button", { name: "Cerrar sesión" }).click();
  await entrar(usuario, PEDRO);
  await usuario.context().close();
});

test("E2E-57 la plataforma no suspende a un transportista con rutas sin completar; sin rutas sí, y sus usuarios quedan fuera", async ({ page, browser }) => {
  const abrir = async (nombre: string, pestana: RegExp) => {
    await page.goto("/plataforma/aprobaciones");
    await page.getByRole("button", { name: pestana }).click();
    await page.getByRole("row", { name: new RegExp(nombre) }).getByRole("link").first().click();
    await expect(page.getByRole("heading", { level: 1, name: nombre })).toBeVisible();
  };
  await entrar(page, CUENTAS.plataforma);
  await abrir(s.transportista, /^Aprobados/);
  await confirmar(page, page.getByRole("button", { name: "Suspender" }), "Suspender");
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Tiene rutas sin completar; espera a que terminen o reasígnalas antes de suspenderlo");

  const julio = "julio.almonte@transcibao.do";
  const cibao = "Transportes del Cibao SRL"; // pendiente en los datos semilla: recién aprobado no tiene rutas
  await abrir(cibao, /^Pendientes/);
  await page.getByRole("button", { name: "Aprobar cuenta" }).click();
  await expect(page.getByText("Cuenta aprobada").first()).toBeVisible();
  await abrir(cibao, /^Aprobados/);
  await confirmar(page, page.getByRole("button", { name: "Suspender" }), "Suspender");
  await expect(page.getByText("SUSPENDIDO", { exact: true })).toBeVisible();
  await correo(julio, "Tu cuenta de transportista fue suspendida");
  const usuario = await (await browser.newContext()).newPage();
  await intentarEntrar(usuario, julio);
  await page.getByRole("button", { name: "Reactivar" }).click();
  await expect(page.getByText("APROBADO", { exact: true })).toBeVisible();
  await entrar(usuario, julio);
  await usuario.context().close();
});
