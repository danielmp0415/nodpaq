import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { tokenDe } from "../entorno";

export const API = "http://localhost:3100";
const MAILPIT = "http://localhost:8025/api/v1";
export const CLAVE_DEMO = "demo1234";

// Cuentas de los datos semilla (db/init/02_plataforma_logistica_seed.sql), todas con clave demo1234 y sin 2FA.
export const CUENTAS = {
  plataforma: "andrea.cabrera@plataformalog.do",
  adminEmpresa: "maria.rodriguez@districaribe.do",
  cliente: "kelvin.sosa@districaribe.do",
  adminTransportista: "ramon.duarte@transduarte.do",
  conductor: "juan.perez@transduarte.do",
  sucursalEste: "joel.paulino@texeste.do", // otra empresa: sin los avisos con fecha simulada que acumula `cliente`
  adminEste: "carmen.baez@texeste.do",
} as const;

export async function entrar(page: Page, email: string, clave = CLAVE_DEMO): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).not.toHaveURL(/\/login$/);
  if (!page.url().includes("/login/codigo")) return;
  // Cuenta con 2FA (p. ej. Félix Rosario en los datos semilla): el código llega a Mailpit.
  const codigo = /(\d{6})/.exec(await correo(email, "Tu código de verificación"))?.[1] ?? "";
  await page.getByLabel("Dígito 1").click();
  await page.keyboard.type(codigo);
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** El conductor usa el teléfono (RNF-07): contexto aparte con viewport de Pixel 7. `extra`: p. ej. geolocalización. */
export async function paginaMovil(browser: Browser, extra: BrowserContextOptions = {}): Promise<Page> {
  const contexto = await browser.newContext({ ...devices["Pixel 7"], locale: "es-DO", timezoneId: "America/Santo_Domingo", ...extra });
  return contexto.newPage();
}

/** Fecha local YYYY-MM-DD dentro de `dias` días, saltando sábados y domingos. */
export function diaHabil(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Simula el reloj del servidor: cierra rutas vencidas y envía avisos como si fuera `ahora` (solo fuera de producción). */
export async function ejecutarJobs(ahora: string): Promise<{ rutasCerradas: number }> {
  const r = await fetch(`${API}/admin/jobs/ejecutar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ahora }) });
  expect(r.ok).toBe(true);
  return (await r.json()) as { rutasCerradas: number };
}

type Mensaje = { ID: string; Subject: string; To: { Address: string }[] };

/** Espera un correo para `para` cuyo asunto contenga `asunto` y devuelve su texto (Mailpit). */
export async function correo(para: string, asunto: string | RegExp): Promise<string> {
  let texto = "";
  await expect.poll(async () => {
    const r = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${para}"`)}`);
    const { messages } = (await r.json()) as { messages: Mensaje[] };
    const m = messages.find((x) => (typeof asunto === "string" ? x.Subject.includes(asunto) : asunto.test(x.Subject)));
    if (!m) return false;
    texto = ((await (await fetch(`${MAILPIT}/message/${m.ID}`)).json()) as { Text: string }).Text;
    return true;
  }, { timeout: 15_000, message: `correo a ${para} con asunto ${String(asunto)}` }).toBe(true);
  return texto;
}

/** Login por API (para preparar datos sin pasar por la interfaz). */
export async function token(correo: string, clave = CLAVE_DEMO): Promise<string> {
  const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: correo, password: clave }) });
  expect(r.status).toBe(200);
  return tokenDe(r);
}

/** GET a la API con el token de `correo`. */
export async function apiGet<T>(correo: string, ruta: string): Promise<T> {
  const r = await fetch(`${API}${ruta}`, { headers: { Authorization: `Bearer ${await token(correo)}` } });
  expect(r.status, `GET ${ruta}`).toBe(200);
  return (await r.json()) as T;
}

/** POST a la API con el token de `correo`; devuelve el estado y el cuerpo (null en un 204). */
export async function apiPost<T>(correo: string, ruta: string, cuerpo: unknown): Promise<{ status: number; body: T }> {
  const r = await fetch(`${API}${ruta}`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token(correo)}` }, body: JSON.stringify(cuerpo),
  });
  return { status: r.status, body: (r.status === 204 ? null : await r.json()) as T };
}

// Zonas de demo del frontend (frontend/src/datos/zonas-demo.ts): origen y destinos de los pedidos creados por API.
export const ZONAS = {
  herrera: { direccion: "Zona Industrial de Herrera, Santo Domingo Oeste", provincia: "Santo Domingo", lat: 18.479, lng: -69.964 },
  villaMella: { direccion: "Villa Mella, Santo Domingo Norte", provincia: "Santo Domingo", lat: 18.553, lng: -69.905 },
  zonaFranca: { direccion: "Zona Franca Las Américas, Santo Domingo Este", provincia: "Santo Domingo", lat: 18.445, lng: -69.68 },
} as const;

export type PedidoApi = {
  id: number; estado: string; rutaId: number | null; precioCotizado: number; precioIndividual: number;
  horaRecogidaEstimada: string | null; ventanaRecogida: { inicio: string; fin: string } | null;
  cargoCancelacion: { porcentaje: number; monto: number } | null; sucursal: { id: number } | null;
};
type Evaluacion = { rutaNueva: boolean; candidatas: { resultado: string; motivo?: string }[] };

/** Crea un pedido por API desde Herrera (sin pasar por la interfaz). */
export async function crearPedidoApi(
  correo: string, c: { destino: keyof typeof ZONAS; pesoKg: number; volumenM3: number; fecha: string },
): Promise<{ pedido: PedidoApi; evaluacion: Evaluacion }> {
  const { status, body } = await apiPost<{ pedido: PedidoApi; evaluacion: Evaluacion }>(correo, "/pedidos", {
    origen: ZONAS.herrera, destino: ZONAS[c.destino], pesoKg: c.pesoKg, volumenM3: c.volumenM3, bultos: 2, fechaRecogida: c.fecha,
    destinatario: { nombre: "Recepción", telefono: "8095550101" },
  });
  expect(status, JSON.stringify(body)).toBe(201);
  return body;
}

export function diaAnterior(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Cierra las rutas de `fecha` corriendo los jobs como si fueran las 18:30 del día anterior (corte de las 18:00). */
export const cerrarRutasDe = (fecha: string) => ejecutarJobs(`${diaAnterior(fecha)}T18:30:00-04:00`);

type Carga = { destino: string; pesoKg: number; volumenM3: number; bultos: number; fecha: string };

/** Llena Nuevo pedido (origen = dirección de la sucursal) y espera la evaluación de rutas. Devuelve el id del pedido. */
export async function crearPedido(page: Page, c: Carga): Promise<number> {
  await page.goto("/empresa/pedidos/nuevo");
  await expect(page.getByLabel("Origen (recogida)")).not.toHaveValue(""); // la sucursal llega asíncrona; sin esto, «Elige el origen»
  await page.getByLabel("Destino (entrega)").selectOption({ label: c.destino });
  await page.getByLabel("Peso (kg)").fill(String(c.pesoKg));
  await page.getByLabel("Volumen (m³)").fill(String(c.volumenM3));
  await page.getByLabel("Bultos").fill(String(c.bultos));
  await page.getByLabel("Fecha de recogida").fill(c.fecha);
  await page.getByLabel("Nombre de quien recibe").fill("Recepción");
  await page.getByLabel("Teléfono de quien recibe").fill("8095550101");
  await page.getByRole("button", { name: "Crear pedido" }).click();
  // El botón se vuelve camión, sale y deja la confirmación ~4.5 s antes de pasar a la evaluación.
  await expect(page).toHaveURL(/\/empresa\/pedidos\/\d+\/evaluacion/, { timeout: 15_000 });
  return Number(/pedidos\/(\d+)/.exec(page.url())?.[1]);
}

// Conductores con usuario en los datos semilla (nombre → correo).
const CONDUCTORES: Record<string, string> = {
  "Juan Pérez": "juan.perez@transduarte.do",
  "Carlos Guzmán": "carlos.guzman@transduarte.do",
  "Héctor Santana": "hector.santana@cargaexpress.do",
  "Félix Rosario": "felix.rosario@delnorte.do",
  "Wilson Batista": "wilson.batista@logoriental.do",
  "Rafael Núñez": "rafael.nunez@transvega.do",
  "Edwin Tavárez": "edwin.tavarez@transcibao.do",
};

/** Correo del conductor asignado a la ruta (lo consulta la plataforma). */
export async function conductorDeRuta(rutaId: number): Promise<string> {
  const rutas = await apiGet<{ id: number; conductor: { nombre: string } | null }[]>(CUENTAS.plataforma, "/rutas");
  const nombre = rutas.find((r) => r.id === rutaId)?.conductor?.nombre ?? "";
  expect(CONDUCTORES[nombre], `conductor de la ruta ${rutaId}: ${nombre}`).toBeTruthy();
  return CONDUCTORES[nombre];
}

export const codigoPedido = (id: number) => `PED-${String(id).padStart(4, "0")}`;

/** Cuenta los correos a `para` con ese asunto (Mailpit). */
export async function contarCorreos(para: string, asunto: string): Promise<number> {
  const r = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${para}"`)}`);
  const { messages } = (await r.json()) as { messages: Mensaje[] };
  return messages.filter((m) => m.Subject.includes(asunto)).length;
}

export const codigoRuta = (id: number) => `R-${String(id).padStart(4, "0")}`;

// Administrador de cada transportista de los datos semilla.
const ADMINS: Record<string, string> = {
  "Transportes Duarte SRL": "ramon.duarte@transduarte.do",
  "Carga Express del Sur SRL": "ana.castillo@cargaexpress.do",
  "Fletes del Norte SA": "luis.taveras@delnorte.do",
  "Logística Oriental EIRL": "rosa.mejia@logoriental.do",
  "TransVega SRL": "miguel.fernandez@transvega.do",
  "Transportes del Cibao SRL": "julio.almonte@transcibao.do",
};
export type RutaApi = { id: number; placa: string; estadoOperativo: string; horaSalida: string; conductor: { nombre: string } | null; transportista: { nombre: string } };

/** La ruta como la ve la plataforma y el correo del administrador de su transportista. */
export async function rutaYAdmin(rutaId: number | null): Promise<{ ruta: RutaApi; admin: string }> {
  const ruta = (await apiGet<RutaApi[]>(CUENTAS.plataforma, "/rutas")).find((r) => r.id === rutaId);
  if (!ruta) throw new Error(`La ruta ${rutaId} no existe`);
  const admin = ADMINS[ruta.transportista.nombre];
  expect(admin, `administrador de ${ruta.transportista.nombre}`).toBeTruthy();
  return { ruta, admin };
}

/** Como si la ruta debiera haber salido hace 2 horas: corre a la vez su salida, sus paradas y las ventanas de sus pedidos.
 *  «Atrasada» se mide con el reloj real del servidor, que ejecutarJobs no mueve. */
export function atrasarRuta(rutaId: number): void {
  const corrimiento = `(SELECT now() AT TIME ZONE 'UTC' - interval '2 hours' - fecha_salida_ruta FROM ruta WHERE id_ruta = ${rutaId})`;
  const pedidos = `(SELECT id_solicitud FROM solicitud WHERE id_ruta_solicitud = ${rutaId})`;
  const input = [
    `UPDATE parada SET hora_estimada_parada = hora_estimada_parada + ${corrimiento} WHERE id_solicitud_parada IN ${pedidos}`,
    `UPDATE solicitud SET ventana_inicio_solicitud = ventana_inicio_solicitud + ${corrimiento}, ventana_fin_solicitud = ventana_fin_solicitud + ${corrimiento} WHERE id_ruta_solicitud = ${rutaId}`,
    `UPDATE ruta SET fecha_llegada_estimada_ruta = fecha_llegada_estimada_ruta + ${corrimiento}, fecha_salida_ruta = fecha_salida_ruta + ${corrimiento} WHERE id_ruta = ${rutaId}`,
  ].join(";\n");
  const backend = resolve(import.meta.dirname, "../../backend");
  execFileSync(process.execPath, [resolve(backend, "node_modules/prisma/build/index.js"), "db", "execute", "--stdin", "--url", process.env.E2E_DATABASE_URL ?? ""], { cwd: backend, input, stdio: ["pipe", "pipe", "pipe"] });
}

/** Falla (sin cortar) por cada regla de WCAG 2.1 A y AA que viole la pantalla tal como está, con los elementos afectados. */
export async function auditar(page: Page, pantalla: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const resumen = violations.map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect.soft(resumen, `violaciones de accesibilidad en ${pantalla}`).toEqual([]);
}
