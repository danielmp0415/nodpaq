import { expect, test, type Page } from "@playwright/test";
import { apiGet, cerrarRutasDe, crearPedidoApi, CUENTAS, diaAnterior, diaHabil, entrar } from "./helpers";

// Fechas propias: ninguna ruta de otro caso ocupa ese día los camiones ni los conductores.
const FECHA_VENCIDO = diaHabil(50);
const FECHA_RENOVADO = diaHabil(57);
const LEJOS = diaHabil(400);
const CAMION = "L000101"; // 10,000 kg, de Transportes Duarte
type Conductor = { nombre: string; rutaActual: { estadoOperativo: string } | null };
type Ruta = { id: number; placa: string; conductor: { nombre: string } | null };

/** 8,500 kg: al cerrar, la ruta pasa al camión más barato donde caben, que es CAMION si puede recibirla (ver E2E-18). */
async function rutaCerrada(fecha: string): Promise<Ruta | undefined> {
  const { pedido } = await crearPedidoApi(CUENTAS.cliente, { destino: "villaMella", pesoKg: 8500, volumenM3: 10, fecha });
  await cerrarRutasDe(fecha);
  return (await apiGet<Ruta[]>(CUENTAS.plataforma, "/rutas")).find((r) => r.id === pedido.rutaId);
}

async function cambiarSeguro(page: Page, vence: string): Promise<void> {
  await page.goto("/transportista/flota");
  await page.getByRole("button", { name: `Editar ${CAMION}` }).click();
  await page.getByLabel("El seguro vence el").fill(vence);
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** Un conductor que no esté en ruta (otros casos dejan alguna sin terminar: a ese no se le asigna otra) y su compañero. */
async function conductores(): Promise<{ libre: string; otro: string }> {
  const lista = await apiGet<Conductor[]>(CUENTAS.adminTransportista, "/conductores");
  const libre = lista.find((c) => c.rutaActual?.estadoOperativo !== "EN_CURSO")?.nombre ?? "";
  const otro = lista.find((c) => c.nombre !== libre)?.nombre ?? "";
  expect(libre && otro, "Transportes Duarte tiene dos conductores y uno no está en ruta").toBeTruthy();
  return { libre, otro };
}

async function cambiarLicencia(page: Page, conductor: string, vence: string): Promise<void> {
  await page.goto("/transportista/conductores");
  await page.getByRole("button", { name: `Licencia de ${conductor}` }).click();
  await page.getByLabel("La licencia vence el").fill(vence);
  await page.getByRole("dialog").getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("E2E-49 con el seguro o la licencia vencidos ese día no hay ruta, ni sola ni a mano; al renovarlos, sí", async ({ page }) => {
  await entrar(page, CUENTAS.adminTransportista);

  await cambiarSeguro(page, diaAnterior(FECHA_VENCIDO));
  const sinCamion = await rutaCerrada(FECHA_VENCIDO);
  expect(sinCamion?.placa).toBeTruthy();
  expect(sinCamion?.placa).not.toBe(CAMION);
  await cambiarSeguro(page, LEJOS);

  const { libre, otro } = await conductores();
  await cambiarLicencia(page, libre, diaAnterior(diaHabil(-7))); // con diaHabil(0), en fin de semana aún no habría vencido
  const fila = page.getByRole("row", { name: new RegExp(libre) }).filter({ has: page.getByRole("button", { name: `Licencia de ${libre}` }) });
  await expect(fila.getByText("VENCIDO")).toBeVisible();
  const ruta = await rutaCerrada(FECHA_RENOVADO);
  expect(ruta).toMatchObject({ placa: CAMION, conductor: { nombre: otro } }); // seguro renovado; el de la licencia vencida no se asigna solo

  const codigo = new RegExp(`^R-${String(ruta?.id).padStart(4, "0")}`);
  const modal = page.getByRole("dialog");
  await fila.getByRole("button", { name: /Asignar ruta|Cambiar/ }).click();
  await modal.getByRole("button", { name: codigo }).click();
  await expect(modal.getByRole("alert")).toHaveText("La licencia del conductor estará vencida ese día");
  await modal.getByRole("button", { name: "Cancelar" }).click();

  await cambiarLicencia(page, libre, LEJOS);
  await fila.getByRole("button", { name: /Asignar ruta|Cambiar/ }).click();
  await modal.getByRole("button", { name: codigo }).click();
  await expect(modal).toHaveCount(0);
  const rutas = await apiGet<Ruta[]>(CUENTAS.adminTransportista, "/rutas");
  expect(rutas.find((r) => r.id === ruta?.id)?.conductor?.nombre).toBe(libre);
});
