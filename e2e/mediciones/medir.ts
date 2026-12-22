import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type BrowserContext } from "@playwright/test";
import lighthouse, { type Flags } from "lighthouse";
import escritorio from "lighthouse/core/config/desktop-config.js";
import { apagar, API, COMANDO_BACKEND, DIR_BACKEND, entornoBackend, lanzar, tokenDe, WEB } from "../entorno";

// Mediciones no funcionales (plan de pruebas, sección 7): tiempos de login (RNF-01), de creación de pedido (RNF-02)
// y de inserción en rutas de 5 o más paradas (RNF-03), y Lighthouse en las pantallas del plan.
// Backend aislado (3100, BD e2e recién sembrada) y frontend compilado para producción (vite preview en el puerto e2e, que es el que el backend acepta por CORS).
// Con --google el backend usa la clave GOOGLE_MAPS_API_KEY del .env (distancias reales; consume cuota de Google).
const aqui = import.meta.dirname;
const salida = join(aqui, "reporte");
const PUERTO_CDP = 9333;
const conGoogle = process.argv.includes("--google");
const CLAVE = "demo1234";
const CUENTAS = {
  empresa: "maria.rodriguez@districaribe.do", transportista: "ramon.duarte@transduarte.do",
  conductor: "juan.perez@transduarte.do", plataforma: "andrea.cabrera@plataformalog.do",
};

type Stats = { n: number; promedioMs: number; maximoMs: number; minimoMs: number };
const stats = (ms: number[]): Stats => ({
  n: ms.length, promedioMs: Math.round(ms.reduce((a, b) => a + b, 0) / ms.length), maximoMs: Math.round(Math.max(...ms)), minimoMs: Math.round(Math.min(...ms)),
});

async function esperar(url: string, limiteMs = 240_000): Promise<void> {
  const fin = Date.now() + limiteMs;
  while (Date.now() < fin) {
    if (await fetch(url).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`No respondió: ${url}`);
}

async function cronometrar<T>(fn: () => Promise<T>): Promise<{ ms: number; valor: T }> {
  const t0 = performance.now();
  const valor = await fn();
  return { ms: performance.now() - t0, valor };
}

const pedir = (metodo: string, ruta: string, token?: string, cuerpo?: unknown): Promise<Response> =>
  fetch(API + ruta, {
    method: metodo,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });

async function llamar<T>(metodo: string, ruta: string, token?: string, cuerpo?: unknown): Promise<{ status: number; body: T }> {
  const r = await pedir(metodo, ruta, token, cuerpo);
  return { status: r.status, body: (await r.json()) as T };
}

const login = async (correo: string) => tokenDe(await pedir("POST", "/auth/login", undefined, { email: correo, password: CLAVE }));

/** RNF-01: 10 logins; cada medición incluye la respuesta completa (lo que muestra DevTools → Network). */
async function medirLogin(): Promise<Stats> {
  const ms: number[] = [];
  for (let i = 0; i < 10; i++) {
    const { ms: t, valor } = await cronometrar(() => llamar("POST", "/auth/login", undefined, { email: CUENTAS.empresa, password: CLAVE }));
    if (valor.status !== 200) throw new Error(`login ${valor.status}`);
    ms.push(t);
  }
  return stats(ms);
}

function fechaHabil(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** RNF-02 y RNF-03: 10 pedidos del mismo día y zona; se consolidan en una ruta que crece (inserción). */
async function medirPedidos(token: string): Promise<{ creacion: Stats; insercion: Stats; paradasFinales: number }> {
  const fecha = fechaHabil(12);
  const todos: number[] = [];
  const enRutaGrande: number[] = [];
  let paradas = 0;
  for (let i = 0; i < 10; i++) {
    const pedido = {
      origen: { direccion: "Zona Industrial de Herrera, Santo Domingo Oeste", provincia: "Santo Domingo", lat: 18.479 + i * 0.002, lng: -69.964 },
      destino: { direccion: `Villa Mella, Santo Domingo Norte ${i + 1}`, provincia: "Santo Domingo", lat: 18.553 - i * 0.003, lng: -69.905 + i * 0.002 },
      pesoKg: 300, volumenM3: 1, bultos: 2, fechaRecogida: fecha, destinatario: { nombre: "Recepción", telefono: "8095550101" },
    };
    const { ms, valor } = await cronometrar(() => llamar<{ pedido: { id: number } }>("POST", "/pedidos", token, pedido));
    if (valor.status !== 201) throw new Error(`pedido ${valor.status}: ${JSON.stringify(valor.body)}`);
    todos.push(ms);
    if (paradas >= 5) enRutaGrande.push(ms); // la ruta ya tenía 5 o más paradas antes de insertar este pedido
    paradas = (await llamar<{ paradas: unknown[] }>("GET", `/pedidos/${valor.body.pedido.id}/ruta`, token)).body.paradas.length;
  }
  return { creacion: stats(todos), insercion: stats(enRutaGrande), paradasFinales: paradas };
}

type Pantalla = { nombre: string; ruta: string; cuenta?: keyof typeof CUENTAS; movil: boolean; sinIntro?: boolean };
const PANTALLAS: Pantalla[] = [
  // En una primera visita Lighthouse termina durante la intro; sin ella (con «reducir movimiento») revisa el contenido.
  { nombre: "landing-con-intro-escritorio", ruta: "/", movil: false },
  { nombre: "landing-con-intro-movil", ruta: "/", movil: true },
  { nombre: "landing-escritorio", ruta: "/", movil: false, sinIntro: true },
  { nombre: "landing-movil", ruta: "/", movil: true, sinIntro: true },
  { nombre: "login-escritorio", ruta: "/login", movil: false },
  { nombre: "login-movil", ruta: "/login", movil: true },
  { nombre: "panel-empresa-escritorio", ruta: "/empresa", cuenta: "empresa", movil: false },
  { nombre: "panel-transportista-escritorio", ruta: "/transportista", cuenta: "transportista", movil: false },
  { nombre: "panel-plataforma-escritorio", ruta: "/plataforma", cuenta: "plataforma", movil: false },
  { nombre: "panel-conductor-movil", ruta: "/conductor", cuenta: "conductor", movil: true },
  { nombre: "pedidos-escritorio", ruta: "/empresa/pedidos", cuenta: "empresa", movil: false },
  { nombre: "nuevo-pedido-escritorio", ruta: "/empresa/pedidos/nuevo", cuenta: "empresa", movil: false },
  { nombre: "rutas-conductor-movil", ruta: "/conductor/rutas", cuenta: "conductor", movil: true },
  { nombre: "detalle-ruta-conductor-movil", ruta: "/conductor/rutas/:primera", cuenta: "conductor", movil: true },
];
type Puntajes = Record<string, number>;

/** Entra por la API con las cookies del navegador y deja el rol guardado, como la app; Lighthouse no los borra. */
async function prepararSesion(ctx: BrowserContext, correo: string): Promise<void> {
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto(`${WEB}/login`);
  const r = await ctx.request.post(`${API}/auth/login`, { data: { email: correo, password: CLAVE } });
  const { rol } = (await r.json()) as { rol: string };
  await page.evaluate((x) => localStorage.setItem("rol", x), rol);
  await (await ctx.newCDPSession(page)).send("Network.clearBrowserCache"); // lo que cargó /login
}

async function auditar(p: Pantalla): Promise<Puntajes> {
  const flags: Flags = { port: PUERTO_CDP, output: "html", logLevel: "error", disableStorageReset: true, onlyCategories: ["performance", "accessibility", "best-practices", "seo"] };
  const r = await lighthouse(WEB + p.ruta, flags, p.movil ? undefined : escritorio);
  if (!r) throw new Error(`Lighthouse sin resultado: ${p.nombre}`);
  writeFileSync(join(salida, `lighthouse-${p.nombre}.html`), r.report as string);
  const final = new URL(r.lhr.finalDisplayedUrl).pathname;
  if (final !== p.ruta) throw new Error(`${p.nombre}: se esperaba ${p.ruta} y Lighthouse terminó en ${final} (¿sesión inválida?)`);
  return Object.fromEntries(Object.entries(r.lhr.categories).map(([k, c]) => [k, Math.round((c.score ?? 0) * 100)]));
}

async function medirLighthouse(): Promise<Record<string, Puntajes>> {
  const perfil = join(tmpdir(), "carga-medicion-perfil");
  const [primera] = (await llamar<{ id: number }[]>("GET", "/rutas", await login(CUENTAS.conductor))).body;
  const res: Record<string, Puntajes> = {};
  for (const p of PANTALLAS) {
    rmSync(perfil, { recursive: true, force: true }); // navegador nuevo por pantalla, como en una primera visita
    const ctx = await chromium.launchPersistentContext(perfil, {
      headless: true, args: [`--remote-debugging-port=${PUERTO_CDP}`], reducedMotion: p.sinIntro ? "reduce" : "no-preference",
    });
    try {
      if (p.cuenta) await prepararSesion(ctx, CUENTAS[p.cuenta]);
      res[p.nombre] = await auditar({ ...p, ruta: p.ruta.replace(":primera", String(primera.id)) });
      console.log(p.nombre, res[p.nombre]);
    } finally {
      await ctx.close();
    }
  }
  return res;
}

function resumen(r: { login: Stats; pedidos: Awaited<ReturnType<typeof medirPedidos>>; lighthouse: Record<string, Puntajes> }): string {
  const s = (x: Stats) => `${(x.promedioMs / 1000).toFixed(2)} s promedio · ${(x.maximoMs / 1000).toFixed(2)} s máximo (n = ${x.n})`;
  const filas = Object.entries(r.lighthouse).map(([n, p]) => `| ${n} | ${p.performance} | ${p.accessibility} | ${p["best-practices"]} | ${p.seo} |`);
  return [
    `# Mediciones no funcionales (${new Date().toLocaleDateString("sv")})`, "",
    `Backend aislado (BD e2e), frontend compilado para producción. Distancias: ${conGoogle ? "Google Maps (real)" : "línea recta (sin Google)"}.`, "",
    `- RNF-01 Login: ${s(r.login)} · meta < 2 s`,
    `- RNF-02 Crear pedido: ${s(r.pedidos.creacion)} · meta < 3 s`,
    `- RNF-03 Inserción en ruta de 5 o más paradas: ${s(r.pedidos.insercion)} · ruta final de ${r.pedidos.paradasFinales} paradas`, "",
    "| Pantalla | Rendimiento | Accesibilidad | Buenas prácticas | SEO |", "|---|---|---|---|---|", ...filas, "",
  ].join("\n");
}

mkdirSync(salida, { recursive: true });
const backend = lanzar(COMANDO_BACKEND, DIR_BACKEND, { ...entornoBackend(), ...(conGoogle ? { GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY ?? "" } : {}) });
const dist = join(tmpdir(), "carga-medicion-web");
const web = lanzar(`npx vite build --outDir ${dist} --emptyOutDir && npx vite preview --outDir ${dist} --port 5174 --strictPort`,
  join(DIR_BACKEND, "../frontend"), { VITE_API_URL: API, VITE_GOOGLE_MAPS_API_KEY: "" });
try {
  await Promise.all([esperar(`${API}/health`), esperar(`${WEB}/login`)]);
  const loginStats = await medirLogin();
  const pedidos = await medirPedidos(await login(CUENTAS.empresa));
  const lh = await medirLighthouse();
  const r = { login: loginStats, pedidos, lighthouse: lh, conGoogle };
  writeFileSync(join(salida, "resultados.json"), JSON.stringify(r, null, 2));
  writeFileSync(join(salida, "resumen.md"), resumen(r));
  console.log(resumen(r));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  apagar(backend);
  apagar(web);
}
