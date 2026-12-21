import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Backend de pruebas de punta a punta, compartido por Playwright y Newman: puerto propio (3100) y la BD
// <POSTGRES_DB>_e2e que preparar-bd.ts recrea con los datos semilla. No toca la BD ni los puertos de desarrollo.
const raiz = resolve(import.meta.dirname, "..");
if (existsSync(join(raiz, ".env"))) process.loadEnvFile(join(raiz, ".env"));
const { POSTGRES_USER = "", POSTGRES_PASSWORD = "", POSTGRES_DB = "", POSTGRES_PORT = "5432" } = process.env;
const cred = `${encodeURIComponent(POSTGRES_USER)}:${encodeURIComponent(POSTGRES_PASSWORD)}`;
// 127.0.0.1 y no localhost: en Windows localhost prueba antes ::1, donde Docker no escucha, y cada conexión tardaba ~2 s.
process.env.E2E_DATABASE_URL = `postgresql://${cred}@127.0.0.1:${POSTGRES_PORT}/${POSTGRES_DB}_e2e`;

export const API = "http://localhost:3100";
export const WEB = "http://localhost:5174";
/** El JWT de un login: viene en la cookie `sesion_<puerto>`, no en el JSON. */
export function tokenDe(r: Response): string {
  const token = r.headers.getSetCookie().map((c) => /^sesion(?:_\d+)?=([^;]+)/.exec(c)?.[1]).find(Boolean);
  if (!token) throw new Error(`La respuesta (${r.status}) no trae la cookie de sesión`);
  return token;
}

export const DIR_BACKEND = join(raiz, "backend");

/** Recrea la BD e2e y levanta el backend (correr con cwd en backend/). */
export const COMANDO_BACKEND = "npx tsx ../e2e/preparar-bd.ts && npx tsx src/index.ts";

/** Levanta un servidor en segundo plano; se cierra con `apagar`. */
export function lanzar(comando: string, cwd: string, env: Record<string, string>): ChildProcess {
  return spawn(comando, { cwd, shell: true, detached: true, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, ...env } });
}

/** Cierra el servidor con todos sus hijos (npx → tsx → node), no solo el shell. */
export function apagar({ pid }: ChildProcess): void {
  if (!pid) return;
  // Windows no tiene grupos de procesos: kill(-pid) falla siempre y el servidor quedaba abierto, con el comando colgado.
  if (process.platform === "win32") {
    // Ruta absoluta: por nombre, Windows ejecutaría el primer taskkill que encuentre en el PATH (Sonar S4036).
    const taskkill = join(process.env.SystemRoot ?? String.raw`C:\Windows`, "System32", "taskkill.exe");
    const r = spawnSync(taskkill, ["/PID", String(pid), "/T", "/F"], { encoding: "utf8" });
    if (r.status !== 0) console.error(`No se pudo cerrar el servidor (PID ${pid}):`, r.error ?? r.stderr);
    return;
  }
  try { process.kill(-pid, "SIGTERM"); } catch { /* ya terminó */ }
}

export const entornoBackend = (): Record<string, string> => ({
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? "",
  PORT: "3100",
  FRONTEND_URL: WEB,
  NODE_ENV: "development", // monta /admin/jobs/ejecutar para simular el paso del tiempo
  // Sin el job de cada minuto: con el reloj real cerraba rutas semilla a mitad de E2E-40 y le asignaba una al conductor que
  // el caso estaba por desactivar (409), lo que tumbaba también E2E-10, 13 y 45. Los casos corren los jobs a mano.
  JOBS_AUTOMATICOS: "no",
  JWT_SECRET: "e2e-secret",
  CODIGO_ENTREGA_SECRET: "e2e-secreto-entrega",
  GOOGLE_MAPS_API_KEY: "", // distancias por línea recta: resultados deterministas
  SMTP_HOST: "localhost",
  SMTP_PORT: "1025", // Mailpit
  SMTP_USER: "",
  UPLOADS_DIR: join(tmpdir(), "carga-compartida-uploads-e2e"),
  TZ: "America/Santo_Domingo",
});
