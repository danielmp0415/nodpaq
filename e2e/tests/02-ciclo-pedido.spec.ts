import { expect, test, type Page } from "@playwright/test";
import {
  API, apiGet, cerrarRutasDe, codigoPedido, conductorDeRuta, contarCorreos, correo, CUENTAS, crearPedido, diaHabil, entrar, paginaMovil,
} from "./helpers";

// Ciclo completo de un pedido; cada caso usa lo que dejó el anterior.
test.describe.configure({ mode: "serial" });

const FECHA = diaHabil(20); // lejos de las rutas de los datos semilla
const CARGA = { pesoKg: 300, volumenM3: 1.5, bultos: 6, fecha: FECHA };
const PNG_1X1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
type Pedido = { id: number; estado: string; rutaId: number | null };

const s = { a: 0, b: 0, c: 0, rutaId: 0, conductor: "" };

test("E2E-08 un pedido sin ruta compatible crea una ruta nueva", async ({ page }) => {
  await entrar(page, CUENTAS.cliente);
  s.a = await crearPedido(page, { ...CARGA, destino: "Villa Mella, Santo Domingo Norte" });
  await expect(page.getByText("Creamos una ruta nueva para tu pedido")).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Pedido asignado" })).toBeVisible();
  await expect(page.getByText("PRECIO", { exact: true })).toBeVisible();
  s.rutaId = (await apiGet<Pedido>(CUENTAS.cliente, `/pedidos/${s.a}`)).rutaId ?? 0;
  expect(s.rutaId).toBeGreaterThan(0);
});

test("E2E-07 un pedido compatible se consolida en la ruta existente (ruta ganadora)", async ({ page }) => {
  await entrar(page, CUENTAS.cliente);
  s.b = await crearPedido(page, { ...CARGA, destino: "Los Alcarrizos, Santo Domingo Oeste" });
  await expect(page.getByText("GANADORA")).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Pedido asignado" })).toBeVisible();
  expect((await apiGet<Pedido>(CUENTAS.cliente, `/pedidos/${s.b}`)).rutaId).toBe(s.rutaId);

  // El plan de ruta (RF-02.4) muestra la ruta compartida sin la dirección de entrega del otro pedido.
  await page.goto(`/empresa/pedidos/${s.b}/ruta`);
  await expect(page.getByText(codigoPedido(s.b)).first()).toBeVisible();
  await expect(page.getByText("Villa Mella, Santo Domingo Norte")).toHaveCount(0);
});

/** Páginas del PDF que saldría al imprimir, con el tamaño de papel que pide la propia página. */
const paginasImpresas = async (page: Page) => (await page.pdf({ preferCSSPageSize: true })).toString("latin1").match(/\/Type \/Page\b/g)?.length;

test("E2E-41 el cliente imprime una etiqueta por bulto, en térmica o en hoja carta", async ({ page }) => {
  await entrar(page, CUENTAS.cliente);
  await page.goto(`/empresa/pedidos/${s.b}`);
  await page.getByRole("link", { name: "Etiquetas" }).click();
  const etiquetas = page.getByRole("list", { name: "Etiquetas" }).getByRole("listitem");
  await expect(etiquetas).toHaveCount(CARGA.bultos);
  await expect(etiquetas.last()).toContainText(`${codigoPedido(s.b)}Bulto 6 de 6`);
  expect(await paginasImpresas(page)).toBe(6); // una por página, sin hojas en blanco
  await page.getByLabel("Formato").selectOption({ label: "Hoja carta (4 por hoja)" });
  expect(await paginasImpresas(page)).toBe(2);

  // El peor caso (direcciones de 200 caracteres en mayúsculas y 67 etiquetas) cabe sin recortes ni una hoja en blanco al final.
  await page.route(`${API}/pedidos/${s.b}`, async (r) => {
    const respuesta = await r.fetch();
    const pedido = (await respuesta.json()) as { origen: object; destino: object };
    const direccion = "AVENIDA CIRCUNVALACIÓN, NAVE INDUSTRIAL 14, ".repeat(5).slice(0, 200);
    await r.fulfill({ response: respuesta, json: { ...pedido, bultos: 67, origen: { ...pedido.origen, direccion }, destino: { ...pedido.destino, direccion } } });
  });
  await page.reload();
  await expect(etiquetas).toHaveCount(67);
  const sinRecortes = () => etiquetas.first().evaluate((e) => e.scrollHeight <= e.clientHeight);
  expect(await sinRecortes()).toBe(true);
  await page.getByLabel("Formato").selectOption({ label: "Hoja carta (4 por hoja)" });
  expect(await sinRecortes()).toBe(true);
  expect(await paginasImpresas(page)).toBe(17);
});

test("E2E-09 cancelar desde el menú ⋮ pide confirmación, informa el cargo y saca el pedido de la ruta", async ({ page }) => {
  await entrar(page, CUENTAS.cliente);
  s.c = await crearPedido(page, { ...CARGA, destino: "San Isidro, Santo Domingo Este" });
  await page.goto("/empresa/pedidos");
  await page.getByRole("button", { name: `Acciones de ${codigoPedido(s.c)}` }).click();
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toContainText("Cancelar ahora no tiene costo"); // faltan más de 72 h para la recogida
  await dialogo.getByRole("button", { name: /Confirmar/ }).click();
  await expect(page.getByRole("button", { name: `Acciones de ${codigoPedido(s.c)}` })).toHaveCount(0);
  const cancelado = await apiGet<Pedido>(CUENTAS.cliente, `/pedidos/${s.c}`);
  expect(cancelado.estado).toBe("CANCELADO");
});

test("E2E-10 al corte la ruta se cierra con camión y conductor, y se emite la factura", async ({ page }) => {
  const { rutasCerradas } = await cerrarRutasDe(FECHA);
  expect(rutasCerradas).toBeGreaterThanOrEqual(1);
  expect((await apiGet<Pedido>(CUENTAS.cliente, `/pedidos/${s.a}`)).estado).toBe("PROGRAMADO");
  s.conductor = await conductorDeRuta(s.rutaId);
  expect(await correo(CUENTAS.cliente, `Mañana recogemos tu pedido ${codigoPedido(s.a)}`)).toContain(codigoPedido(s.a)); // RF-06.1

  await entrar(page, CUENTAS.cliente);
  await page.goto(`/empresa/pedidos/${s.a}/recibo`);
  await expect(page.getByText("FACTURA", { exact: true })).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(`^Factura REC-\\d+ ${codigoPedido(s.a)}$`)); // nombre propio del PDF
  await expect(page.getByText("SE COBRA AL COMPLETAR LA RUTA")).toBeVisible();
});

async function confirmarEntrega(movil: Page, pedidoId: number, dobleClic: boolean) {
  const texto = await correo(CUENTAS.cliente, `Recogimos tu pedido ${codigoPedido(pedidoId)}`); // RF-06.2
  const codigo = /Código de entrega: (\d{6})/.exec(texto)?.[1] ?? "";
  await movil.getByRole("link", { name: "Confirmar entrega" }).click();
  await movil.getByLabel("Recibido por").fill("Recepción E2E");
  await movil.getByLabel("Dígito 1").click();
  await movil.keyboard.type(codigo);
  await movil.getByRole("checkbox", { name: "Se entregaron los bultos completos" }).check();
  await movil.getByLabel("Agregar foto del recibido (opcional)").setInputFiles({ name: "recibido.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(movil.getByAltText("Vista previa de la foto")).toBeVisible();
  const boton = movil.getByRole("button", { name: "Confirmar entrega" });
  await (dobleClic ? boton.dblclick() : boton.click());
  await expect(movil.getByText(`Entrega de ${codigoPedido(pedidoId)} confirmada`)).toBeVisible();
}

test("E2E-11 y E2E-12 el conductor, desde el teléfono, recoge y entrega con código y foto; el doble toque cuenta una vez", async ({ browser }) => {
  const movil = await paginaMovil(browser);
  await entrar(movil, s.conductor);
  await expect(movil).toHaveURL(/\/conductor$/);
  // El teléfono cree que es el día de la ruta (después del login: con el reloj fijo el clic de login no termina).
  await movil.clock.setFixedTime(new Date(`${FECHA}T08:00:00-04:00`));
  await movil.reload();
  const actual = movil.getByRole("region", { name: "Parada actual" });

  // Recorre las paradas en el orden que calculó el sistema (RF-05.3): recogidas y entregas.
  const entregados: number[] = [];
  const fin = movil.getByText("Todas las paradas de la ruta están hechas");
  await expect(actual).toBeVisible();
  while (await actual.isVisible()) {
    const titulo = (await actual.getByRole("heading").textContent()) ?? "";
    const pedidoId = Number(/PED-(\d+)/.exec((await actual.textContent()) ?? "")?.[1]);
    const recoger = actual.getByRole("link", { name: "Confirmar recogida" });
    if (await recoger.isVisible()) {
      await recoger.click();
      if (pedidoId === s.a) { // RF-07.7: un conteo distinto exige nota y el cliente lo ve
        await movil.getByLabel("Bultos recogidos").fill("1");
        await movil.getByLabel("Nota").fill("Una caja se quedó en el almacén");
      }
      await movil.getByRole("button", { name: "Confirmar recogida" }).click();
      await expect(movil.getByText(`Recogida de ${codigoPedido(pedidoId)} confirmada`)).toBeVisible();
    } else {
      await confirmarEntrega(movil, pedidoId, entregados.length === 0); // E2E-12: la primera entrega con doble toque
      entregados.push(pedidoId);
    }
    await expect(fin.or(actual.getByRole("heading").filter({ hasNotText: titulo }))).toBeVisible(); // pasó a la siguiente parada
  }
  expect(entregados.sort()).toEqual([s.a, s.b].sort());
  expect((await apiGet<{ recogida: unknown }>(CUENTAS.cliente, `/pedidos/${s.a}`)).recogida).toEqual({ bultos: 1, nota: "Una caja se quedó en el almacén", tieneFoto: false });
  await expect(fin).toBeVisible();

  // RNF-07: una sola entrega registrada → un solo correo de entrega aunque se tocó dos veces.
  const primero = entregados[0];
  const aviso = await correo(CUENTAS.cliente, `Tu pedido ${codigoPedido(primero)} fue entregado`);
  expect(aviso).toMatch(/Te adjuntamos la factura REC-\d{4}/); // RF-06.2
  expect(await contarCorreos(CUENTAS.cliente, `Tu pedido ${codigoPedido(primero)} fue entregado`)).toBe(1);
  await movil.context().close();
});

test("E2E-15 al completar la ruta se cobran las facturas con la pasarela simulada", async ({ page }) => {
  await entrar(page, CUENTAS.cliente);
  for (const id of [s.a, s.b]) {
    await page.goto(`/empresa/pedidos/${id}/recibo`);
    await expect(page.getByText("PAGADA", { exact: true })).toBeVisible();
  }
});

test("E2E-16 el cliente califica el pedido entregado una sola vez", async ({ page }) => {
  await entrar(page, CUENTAS.cliente);
  await page.goto(`/empresa/pedidos/${s.a}`);
  const form = page.getByRole("form", { name: "Calificar el pedido" });
  await form.getByRole("group", { name: "Conductor" }).getByLabel("5 de 5").check();
  await form.getByRole("group", { name: /Servicio/ }).getByLabel("4 de 5").check();
  await form.getByRole("button", { name: "Enviar calificación" }).click();
  await expect(page.getByText("¡Gracias por tu calificación!")).toBeVisible();
  await page.reload();
  await expect(page.getByText("TU CALIFICACIÓN")).toBeVisible();
  await expect(page.getByRole("form", { name: "Calificar el pedido" })).toHaveCount(0);
});

test("E2E-17 el admin de la empresa ve su panel de ahorro y el historial paginado de 10 en 10", async ({ page }) => {
  await entrar(page, CUENTAS.adminEmpresa);
  await expect(page.getByText(/ahorro/i).first()).toBeVisible();
  const total = (await apiGet<Pedido[]>(CUENTAS.adminEmpresa, "/pedidos")).length;
  await page.goto("/empresa/pedidos");
  if (total > 10) {
    const nav = page.getByRole("navigation", { name: "Paginación" });
    await expect(nav).toContainText("Página 1 de");
    await nav.getByRole("button", { name: "Siguiente" }).click();
    await expect(nav).toContainText("Página 2 de");
  } else {
    await expect(page.getByRole("navigation", { name: "Paginación" })).toHaveCount(0);
  }
});
