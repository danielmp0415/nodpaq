import { expect, test } from "@playwright/test";
import {
  apiGet, apiPost, cerrarRutasDe, codigoPedido, conductorDeRuta, correo, CUENTAS, crearPedidoApi, diaHabil, entrar, rutaYAdmin, type PedidoApi,
} from "./helpers";

// Lo que el cliente hace con su pedido después de crearlo: incidencias, reclamo (E2E-51 sigue el de E2E-50) y edición.
test.describe.configure({ mode: "serial" });

const FECHA_RECLAMO = diaHabil(46);
const FECHA_EDICION = diaHabil(53);
const CLIENTE = CUENTAS.sucursalEste;
const RESPUESTA = "El conductor contó 2 cajas al entregar.";
const NOTA = "Revisamos la evidencia: el transportista repone la caja.";
const s = { pedido: 0, rutaId: 0 };

/** Recoge y entrega por la API, con una nota en la recogida que queda como evidencia. */
async function entregar(pedidoId: number, conductor: string): Promise<void> {
  expect((await apiPost(conductor, `/pedidos/${pedidoId}/recogida`, { bultos: 1, nota: "Faltó una caja en el almacén" })).status).toBe(204);
  const { codigoEntrega: codigo } = await apiGet<{ codigoEntrega: string }>(CLIENTE, `/pedidos/${pedidoId}`);
  expect((await apiPost(conductor, `/pedidos/${pedidoId}/entrega`, { codigo, recibidoPor: "Recepción E2E", bultosCompletos: true })).status).toBe(204);
}

test("E2E-50 el cliente ve las incidencias de su pedido sin el detalle del conductor y abre un reclamo tras la entrega", async ({ page }) => {
  const { pedido } = await crearPedidoApi(CLIENTE, { destino: "villaMella", pesoKg: 200, volumenM3: 1, fecha: FECHA_RECLAMO });
  s.pedido = pedido.id;
  s.rutaId = pedido.rutaId ?? 0;
  await cerrarRutasDe(FECHA_RECLAMO);
  const conductor = await conductorDeRuta(s.rutaId);
  const incidencia = await apiPost(conductor, "/incidencias", { pedidoId: s.pedido, tipoId: 1, detalle: "Detalle interno del conductor", requiereReasignacion: false });
  expect(incidencia.status).toBe(201);

  await entrar(page, CLIENTE);
  await page.goto(`/empresa/pedidos/${s.pedido}`);
  await expect(page.getByRole("region", { name: "Incidencias" }).getByText("ABIERTA")).toBeVisible();
  await expect(page.getByText("Detalle interno del conductor")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reportar un problema" })).toHaveCount(0); // solo tras la entrega

  await entregar(s.pedido, conductor);
  await page.reload();
  await page.getByRole("button", { name: "Reportar un problema" }).click();
  const form = page.getByRole("form", { name: "Reportar un problema" });
  await form.getByRole("textbox").fill("Llegó una caja menos");
  await form.getByRole("button", { name: "Enviar reclamo" }).click();
  const reclamo = page.getByRole("region", { name: "Reclamo" });
  await expect(reclamo.getByText("ABIERTO", { exact: true })).toBeVisible();
  const repetido = await apiPost<{ error: string }>(CLIENTE, `/pedidos/${s.pedido}/reclamo`, { tipo: "OTRO", detalle: "Otro reclamo" });
  expect(repetido).toMatchObject({ status: 409, body: { error: "Este pedido ya tiene un reclamo" } });
});

test("E2E-51 el transportista responde el reclamo con la evidencia a la vista y la plataforma lo resuelve", async ({ page, browser }) => {
  const { admin } = await rutaYAdmin(s.rutaId);
  await correo(admin, `Reclamo del cliente en el pedido ${codigoPedido(s.pedido)}`);
  await entrar(page, admin);
  await page.goto("/transportista/reclamos");
  const tarjeta = page.getByRole("article").filter({ hasText: codigoPedido(s.pedido) });
  await expect(tarjeta).toContainText("1 bultos · Faltó una caja en el almacén");
  await expect(tarjeta).toContainText("Bultos completos");
  await tarjeta.getByRole("button", { name: "Responder" }).click();
  await page.getByLabel("Tu respuesta para la plataforma").fill(RESPUESTA);
  await page.getByRole("button", { name: "Enviar respuesta" }).click();
  await expect(page.getByText("Respuesta enviada")).toBeVisible();
  await expect(tarjeta.getByRole("button", { name: "Responder" })).toHaveCount(0); // una sola vez

  const plataforma = await (await browser.newContext()).newPage();
  await entrar(plataforma, CUENTAS.plataforma);
  await plataforma.goto("/plataforma/reclamos");
  await plataforma.getByRole("row", { name: new RegExp(codigoPedido(s.pedido)) }).getByRole("button", { name: "Resolver" }).click();
  const modal = plataforma.getByRole("dialog");
  await expect(modal).toContainText(`Transportista: ${RESPUESTA}`);
  await expect(modal).toContainText("Faltó una caja en el almacén");
  await modal.getByLabel("Nota para el cliente").fill(NOTA);
  await modal.getByRole("button", { name: "Marcar resuelto" }).click();
  await expect(plataforma.getByText("Reclamo resuelto")).toBeVisible();

  await plataforma.getByRole("button", { name: "Cerrar sesión" }).click();
  await entrar(plataforma, CLIENTE);
  await plataforma.goto(`/empresa/pedidos/${s.pedido}`);
  const reclamo = plataforma.getByRole("region", { name: "Reclamo" });
  await expect(reclamo).toContainText("RESUELTO");
  await expect(reclamo).toContainText(NOTA);
  await expect(plataforma.getByText(RESPUESTA)).toHaveCount(0); // el cliente no la ve
  await plataforma.context().close();
});

test("E2E-52 el cliente edita el pedido con la ruta abierta; cerrada, solo quién recibe, y el enlace anterior deja de servir", async ({ page }) => {
  const { pedido } = await crearPedidoApi(CLIENTE, { destino: "zonaFranca", pesoKg: 300, volumenM3: 1.5, fecha: FECHA_EDICION });
  const editar = async () => {
    await page.goto(`/empresa/pedidos/${pedido.id}`);
    await page.getByRole("link", { name: "Editar" }).click();
  };
  const guardar = async () => {
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page).toHaveURL(new RegExp(`/empresa/pedidos/${pedido.id}$`));
  };
  const enlaceDe = async (para: string) => /(http\S+\/seguimiento\/\S+)/.exec(await correo(para, `te envía el pedido ${codigoPedido(pedido.id)}`))?.[1] ?? "";
  await entrar(page, CLIENTE);
  await editar();
  await page.getByLabel("Peso (kg)").fill("650");
  await page.getByLabel("Bultos").fill("5");
  await page.getByLabel("Correo de quien recibe (opcional)").fill("primero.e2e@destino.do");
  await page.getByRole("button", { name: "Ver precio nuevo" }).click();
  await expect(page.getByText("Precio estimado")).toBeVisible();
  await guardar();
  await expect(page.getByText("650 kg", { exact: true })).toBeVisible();
  expect(await apiGet<PedidoApi & { bultos: number }>(CLIENTE, `/pedidos/${pedido.id}`)).toMatchObject({ estado: "ASIGNADO", bultos: 5, cargoCancelacion: { monto: 0 } });

  await cerrarRutasDe(FECHA_EDICION);
  const anterior = await enlaceDe("primero.e2e@destino.do");
  await editar();
  await expect(page.getByText("La ruta ya cerró: solo puedes cambiar quién recibe y la descripción.")).toBeVisible();
  await expect(page.getByLabel("Peso (kg)")).toHaveCount(0);
  await page.getByLabel("Nombre de quien recibe").fill("Segunda Persona");
  await page.getByLabel("Correo de quien recibe (opcional)").fill("segundo.e2e@destino.do");
  await guardar();
  await page.goto(await enlaceDe("segundo.e2e@destino.do"));
  await expect(page.getByRole("heading", { name: `Pedido ${codigoPedido(pedido.id)}` })).toBeVisible();
  await page.goto(anterior);
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText(codigoPedido(pedido.id))).toHaveCount(0);
});
