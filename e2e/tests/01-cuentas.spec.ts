import { expect, test, type Page } from "@playwright/test";
import { CUENTAS, correo, entrar } from "./helpers";

// Los casos comparten datos (la empresa de E2E-01 se usa en E2E-04): se ejecutan en orden.
test.describe.configure({ mode: "serial" });

const EMPRESA = { email: "laura.e2e@ferreteria-e2e.do", clave: "Clave-E2E-01" };
const TRANSPORTISTA = { razon: "Transportes E2E SRL", email: "pedro.e2e@transportes-e2e.do", correoEmpresa: "ops@transportes-e2e.do" };

async function llenarOrganizacion(page: Page, d: { razon: string; rnc: string; correoEmpresa: string }) {
  await page.getByLabel("Razón social").fill(d.razon);
  await page.getByLabel("RNC").fill(d.rnc);
  await page.getByLabel("Persona de contacto").fill("Contacto E2E");
  await page.getByLabel("Correo de la empresa").fill(d.correoEmpresa);
  await page.getByLabel("Provincia").fill("Santo Domingo");
  await page.getByLabel("Dirección", { exact: true }).fill("Av. Duarte #100");
}

async function llenarAcceso(page: Page, nombre: string, email: string, clave: string) {
  await page.getByLabel("Tu nombre").fill(nombre);
  await page.getByLabel("Correo", { exact: true }).fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByLabel("Confirmar contraseña").fill(clave);
}

test("E2E-01 registro de empresa cliente: exige aceptar los términos y entra a su panel", async ({ page }) => {
  await page.goto("/registro");
  await llenarOrganizacion(page, { razon: "Ferretería E2E SRL", rnc: "131000001", correoEmpresa: "admin@ferreteria-e2e.do" });
  await page.getByLabel("Nombre de la sucursal").fill("Principal");
  await llenarAcceso(page, "Laura E2E", EMPRESA.email, EMPRESA.clave);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("Revisa los campos marcados en rojo")).toBeVisible();
  await expect(page.getByText("Debes aceptar los términos y condiciones para crear la cuenta")).toBeVisible();

  await page.getByRole("checkbox", { name: /Acepto los/ }).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/empresa$/);
});

test("E2E-02 registro de transportista con camión: queda pendiente de aprobación", async ({ page }) => {
  await page.goto("/registro");
  await page.getByRole("radio", { name: "Transportista" }).check();
  await llenarOrganizacion(page, { razon: TRANSPORTISTA.razon, rnc: "131000002", correoEmpresa: TRANSPORTISTA.correoEmpresa });
  await page.getByLabel("Placa").fill("E2E-001");
  await page.getByLabel("Costo por km (RD$)").fill("45");
  await page.getByLabel("Capacidad de peso (kg)").fill("8000");
  await page.getByLabel("Capacidad de volumen (m³)").fill("30");
  await llenarAcceso(page, "Pedro E2E", TRANSPORTISTA.email, "Clave-E2E-02");
  await page.getByRole("checkbox", { name: /Acepto los/ }).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("Tu cuenta quedó pendiente de aprobación")).toBeVisible();
  await expect(page).toHaveURL(/\/transportista$/);
});

test("E2E-03 la plataforma aprueba al transportista y le llega el correo", async ({ page }) => {
  await entrar(page, CUENTAS.plataforma);
  await page.goto("/plataforma/aprobaciones");
  await page.getByRole("row", { name: new RegExp(TRANSPORTISTA.razon) }).getByRole("link", { name: "Revisar" }).click();
  await page.getByRole("button", { name: "Aprobar cuenta" }).click();
  await expect(page.getByText("Cuenta aprobada").first()).toBeVisible();
  expect(await correo(TRANSPORTISTA.email, "Tu cuenta de transportista fue aprobada")).toContain("Ya puedes recibir rutas");
});

test("E2E-04 verificación en dos pasos con código por correo, y bloqueo tras 5 claves erróneas", async ({ page }) => {
  await entrar(page, EMPRESA.email, EMPRESA.clave);
  await page.goto("/empresa/perfil");
  await page.getByRole("switch", { name: "Verificación en dos pasos" }).click();
  await page.getByRole("dialog").getByLabel("Contraseña").fill(EMPRESA.clave);
  await page.getByRole("dialog").getByRole("button", { name: "Activar" }).click();
  await expect(page.getByText("Cambios guardados")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  await page.goto("/login");
  await page.getByLabel("Correo").fill(EMPRESA.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(EMPRESA.clave);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).toHaveURL(/\/login\/codigo/);
  const codigo = /(\d{6})/.exec(await correo(EMPRESA.email, "Tu código de verificación"))?.[1] ?? "";
  await page.getByRole("textbox").first().fill(codigo);
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/empresa$/);

  // Bloqueo (RNF-01): con un correo propio de la prueba para no bloquear las cuentas demo.
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.goto("/login");
  await page.getByLabel("Correo").fill("bloqueo@e2e.do");
  for (let i = 0; i < 5; i++) {
    await page.getByLabel("Contraseña", { exact: true }).fill(`mala-${i}`);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
  }
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("alert")).toContainText("Demasiados intentos fallidos");
});

test("E2E-05 recuperación de contraseña con enlace de un solo uso", async ({ page }) => {
  await page.goto("/recuperar");
  await page.getByLabel("Correo").fill(TRANSPORTISTA.email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText("Solicitud recibida")).toBeVisible();

  const enlace = /(http\S+)/.exec(await correo(TRANSPORTISTA.email, "Restablece tu contraseña"))?.[1] ?? "";
  await page.goto(enlace);
  await page.getByLabel("Nueva contraseña").fill("Nueva-Clave-E2E");
  await page.getByLabel("Confirmar contraseña").fill("Nueva-Clave-E2E");
  await page.getByRole("button", { name: "Restablecer contraseña" }).click();
  await expect(page.getByText("Contraseña actualizada")).toBeVisible();

  await page.goto(enlace);
  await page.getByLabel("Nueva contraseña").fill("Otra-Clave-E2E");
  await page.getByLabel("Confirmar contraseña").fill("Otra-Clave-E2E");
  await page.getByRole("button", { name: "Restablecer contraseña" }).click();
  await expect(page.getByRole("alert")).toBeVisible(); // el backend rechaza el enlace ya usado
  await expect(page).toHaveURL(/\/restablecer/);

  await entrar(page, TRANSPORTISTA.email, "Nueva-Clave-E2E");
  await expect(page).toHaveURL(/\/transportista/);
});

test("E2E-06 el admin de la empresa crea una sucursal; el usuario de sucursal no puede gestionarlas", async ({ page }) => {
  await entrar(page, CUENTAS.adminEmpresa);
  await page.goto("/empresa/sucursales");
  await page.getByRole("button", { name: "Agregar sucursal" }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByLabel("Nombre").fill("Sucursal E2E Haina");
  await dialogo.getByLabel("Dirección de recogida").selectOption({ label: "Parque Industrial de Haina, San Cristóbal" });
  await dialogo.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("row", { name: /Sucursal E2E Haina/ })).toBeVisible();

  // RF-01.7: también la edita.
  await page.getByRole("row", { name: /Sucursal E2E Haina/ }).getByRole("button", { name: "Editar" }).click();
  await dialogo.getByLabel("Nombre").fill("Sucursal E2E Haina Norte");
  await dialogo.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("row", { name: /Sucursal E2E Haina Norte/ })).toBeVisible();

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await entrar(page, CUENTAS.cliente);
  await expect(page.getByRole("link", { name: "Sucursales" })).toHaveCount(0);
  await page.goto("/empresa/sucursales");
  await expect(page).not.toHaveURL(/\/empresa\/sucursales/);
});

test("E2E-27 los términos y condiciones se leen sin sesión y el registro enlaza a ellos", async ({ page }) => {
  await page.goto("/terminos");
  await expect(page.getByRole("heading", { name: "Términos y condiciones" })).toBeVisible();
  await expect(page.getByText(/nunca supera el precio de enviar la carga sola/i)).toBeVisible();
  await page.goto("/registro");
  await expect(page.getByRole("link", { name: /términos y condiciones/i })).toBeVisible();
});

test("E2E-28 la plataforma rechaza a un transportista y le llega el correo", async ({ page }) => {
  const rechazado = { razon: "Fletes Rechazo E2E SRL", email: "ana.e2e@fletes-rechazo.do" };
  await page.goto("/registro");
  await page.getByRole("radio", { name: "Transportista" }).check();
  await llenarOrganizacion(page, { razon: rechazado.razon, rnc: "131000003", correoEmpresa: "ops@fletes-rechazo.do" });
  await page.getByLabel("Placa").fill("E2E-002");
  await page.getByLabel("Costo por km (RD$)").fill("40");
  await page.getByLabel("Capacidad de peso (kg)").fill("6000");
  await page.getByLabel("Capacidad de volumen (m³)").fill("25");
  await llenarAcceso(page, "Ana E2E", rechazado.email, "Clave-E2E-03");
  await page.getByRole("checkbox", { name: /Acepto los/ }).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("Tu cuenta quedó pendiente de aprobación")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  await entrar(page, CUENTAS.plataforma);
  await page.goto("/plataforma/aprobaciones");
  await page.getByRole("row", { name: new RegExp(rechazado.razon) }).getByRole("link", { name: "Revisar" }).click();
  await page.getByRole("button", { name: "Rechazar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmar rechazo" }).click();
  await expect(page.getByText("Cuenta rechazada").first()).toBeVisible();
  expect(await correo(rechazado.email, "Tu cuenta de transportista no fue aprobada")).toContain("no pudimos aprobarla");
});

test("E2E-29 el usuario actualiza su teléfono y su contraseña desde el perfil", async ({ page }) => {
  await entrar(page, EMPRESA.email, EMPRESA.clave);
  await page.goto("/empresa/perfil");
  await page.getByLabel("Teléfono").fill("8095550101");
  await page.getByRole("button", { name: "Guardar cambios" }).first().click();
  await expect(page.getByText("Cambios guardados")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Teléfono")).toHaveValue("8095550101");

  await page.getByLabel("Contraseña actual").fill(EMPRESA.clave);
  await page.getByLabel("Nueva contraseña", { exact: true }).fill("Clave-E2E-Nueva");
  await page.getByLabel("Confirmar nueva contraseña").fill("Clave-E2E-Nueva");
  await page.getByRole("button", { name: "Actualizar contraseña" }).click();
  await expect(page.getByText("Contraseña actualizada")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await entrar(page, EMPRESA.email, "Clave-E2E-Nueva");
  await expect(page).toHaveURL(/\/empresa/);
});

// Invitación de un admin: el enlace del correo lleva a elegir la contraseña y con ella se entra.
async function aceptarInvitacion(page: Page, email: string, clave: string) {
  const enlace = /(http\S+)/.exec(await correo(email, "Te invitaron"))?.[1] ?? "";
  await page.goto(enlace);
  await page.getByLabel("Nueva contraseña").fill(clave);
  await page.getByLabel("Confirmar contraseña").fill(clave);
  await page.getByRole("button", { name: "Restablecer contraseña" }).click();
  await expect(page.getByText("Contraseña actualizada")).toBeVisible();
  await entrar(page, email, clave);
}

async function loginRechazado(page: Page, email: string, clave: string) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
}

// Con la empresa semilla (sin 2FA): la empresa E2E ya gastó en E2E-04 y E2E-29 los 3 códigos por 10 minutos.
// El operador termina desactivado, así no cambia lo que ven los demás specs.
test("E2E-39 el admin de la empresa invita a un usuario de sucursal y luego lo desactiva", async ({ page }) => {
  const operador = { email: "rosa.e2e@districaribe.do", clave: "Clave-Operador-E2E" };
  await entrar(page, CUENTAS.adminEmpresa);
  await page.getByRole("link", { name: "Usuarios", exact: true }).click();
  await page.getByRole("button", { name: "+ Invitar usuario" }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByLabel("Nombre completo").fill("Rosa E2E");
  await dialogo.getByLabel("Correo (será su usuario)").fill(operador.email);
  await dialogo.getByLabel("Sucursal").selectOption({ label: "Almacén Herrera" });
  await dialogo.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText("Invitación enviada", { exact: true })).toBeVisible(); // el aviso; la insignia va en mayúsculas
  await expect(page.getByRole("row", { name: /Rosa E2E/ }).getByText("INVITACIÓN ENVIADA")).toBeVisible(); // aún no elige su clave
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  await aceptarInvitacion(page, operador.email, operador.clave);
  await expect(page).toHaveURL(/\/empresa$/);
  await expect(page.getByRole("link", { name: "Usuarios" })).toHaveCount(0); // el operador no gestiona usuarios
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  await entrar(page, CUENTAS.adminEmpresa);
  await page.goto("/empresa/usuarios");
  await page.getByRole("row", { name: /Rosa E2E/ }).getByRole("button", { name: "Desactivar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Desactivar" }).click();
  await expect(page.getByText("Rosa E2E ya no puede entrar")).toBeVisible();
  await expect(page.getByRole("row", { name: /Rosa E2E/ }).getByText("INACTIVO")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await loginRechazado(page, operador.email, operador.clave);
});

// Va después de E2E-05, que cambia la clave del transportista. El conductor termina desactivado:
// activo haría elegible el camión E2E-001 y cambiaría las rutas de los demás specs.
test("E2E-40 el admin del transportista da de alta un conductor y luego lo desactiva", async ({ page }) => {
  const conductor = { email: "mario.e2e@transportes-e2e.do", clave: "Clave-Conductor-E2E" };
  await entrar(page, TRANSPORTISTA.email, "Nueva-Clave-E2E");
  await page.goto("/transportista/conductores");
  await page.getByRole("button", { name: "+ Agregar conductor" }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByLabel("Nombre completo").fill("Mario E2E");
  await dialogo.getByLabel("Correo (será su usuario)").fill(conductor.email);
  await dialogo.getByLabel("Cédula").fill("402-0000040-1");
  await dialogo.getByLabel("Licencia de conducir").fill("LIC-E2E-40");
  await dialogo.getByLabel("La licencia vence el").fill("2035-12-31");
  await dialogo.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText("Invitación enviada", { exact: true })).toBeVisible();
  await expect(page.getByRole("row", { name: /Mario E2E/ }).getByText("INVITACIÓN ENVIADA")).toBeVisible(); // sin rutas hasta aceptar
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  await aceptarInvitacion(page, conductor.email, conductor.clave);
  await expect(page).toHaveURL(/\/conductor/);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  await entrar(page, TRANSPORTISTA.email, "Nueva-Clave-E2E");
  await page.goto("/transportista/conductores");
  await page.getByRole("row", { name: /Mario E2E/ }).getByRole("button", { name: "Desactivar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Desactivar" }).click();
  await expect(page.getByText("Mario E2E ya no puede entrar ni recibir rutas")).toBeVisible();
  await expect(page.getByRole("row", { name: /Mario E2E/ }).getByText("INACTIVO")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await loginRechazado(page, conductor.email, conductor.clave);
});
