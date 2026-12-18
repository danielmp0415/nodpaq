import { expect, test } from "@playwright/test";
import { apiGet, cerrarRutasDe, conductorDeRuta, CUENTAS, crearPedidoApi, diaHabil, entrar, paginaMovil } from "./helpers";

type Posicion = { lat: number; lng: number; actualizada: string } | null;

// RF-07.5: el conductor inicia la ruta y, con ella en curso, el teléfono del conductor envía su ubicación (simulada) y el cliente ve la última.
test("E2E-45 el cliente ve la última ubicación conocida del camión que lleva su pedido", async ({ browser, page }) => {
  // Fecha propia y anterior a la de los otros casos: con una ruta suya sin iniciar de un día anterior, el conductor vería esa primero (RF-05.6).
  const fecha = diaHabil(14);
  const { pedido } = await crearPedidoApi(CUENTAS.cliente, { destino: "zonaFranca", pesoKg: 150, volumenM3: 1, fecha });
  await cerrarRutasDe(fecha);
  const conductor = await conductorDeRuta(pedido.rutaId ?? 0);
  const posicion = () => apiGet<Posicion>(CUENTAS.cliente, `/pedidos/${pedido.id}/posicion`);
  expect(await posicion()).toBeNull(); // la ruta aún no está en curso

  const movil = await paginaMovil(browser, { geolocation: { latitude: 18.47, longitude: -69.89 }, permissions: ["geolocation"] });
  await entrar(movil, conductor);
  await movil.clock.setFixedTime(new Date(`${fecha}T10:00:00-04:00`)); // «hoy» es el día de la ruta; los timers siguen corriendo
  await movil.goto("/conductor");
  await movil.getByRole("button", { name: "Iniciar ruta" }).click(); // antes de la primera recogida: el cliente ya ve el camión venir
  await expect(movil.getByText("Ruta iniciada: ve a la primera recogida")).toBeVisible();
  await expect(movil.getByRole("region", { name: "Parada actual" })).toBeFocused();
  await expect(movil.getByText(/^Estás compartiendo tu ubicación/)).toBeVisible({ timeout: 20_000 });
  expect(await posicion()).toMatchObject({ lat: 18.47, lng: -69.89 });

  await entrar(page, CUENTAS.cliente);
  await page.goto(`/empresa/pedidos/${pedido.id}/ruta`);
  await expect(page.getByText(/^Camión: última ubicación hace \d+ s$/)).toBeVisible();

  await movil.context().setGeolocation({ latitude: 18.5, longitude: -69.95 }); // el camión avanza
  await expect.poll(async () => (await posicion())?.lat, { timeout: 25_000 }).toBe(18.5);
  await movil.context().close();
});
