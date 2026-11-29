import { devices, expect, type Browser, type Page } from "@playwright/test";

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
} as const;

export async function entrar(page: Page, correo: string, clave = CLAVE_DEMO): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(correo);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page).not.toHaveURL(/\/login$/);
}

/** El conductor usa el teléfono (RNF-07): contexto aparte con viewport de Pixel 7. */
export async function paginaMovil(browser: Browser): Promise<Page> {
  const contexto = await browser.newContext({ ...devices["Pixel 7"], locale: "es-DO", timezoneId: "America/Santo_Domingo" });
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
  return ((await r.json()) as { token: string }).token;
}
