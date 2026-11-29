import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Pruebas de punta a punta (WBS 1.6.3): backend y frontend reales en puertos propios (3100 y 5174) contra una BD
// <POSTGRES_DB>_e2e que preparar-bd.ts recrea con los datos semilla. No tocan la BD ni los puertos de desarrollo.
if (existsSync("../.env")) process.loadEnvFile("../.env");
const { POSTGRES_USER = "", POSTGRES_PASSWORD = "", POSTGRES_DB = "" } = process.env;
const cred = `${encodeURIComponent(POSTGRES_USER)}:${encodeURIComponent(POSTGRES_PASSWORD)}`;
process.env.E2E_DATABASE_URL = `postgresql://${cred}@localhost:5432/${POSTGRES_DB}_e2e`;

export const API = "http://localhost:3100";
const WEB = "http://localhost:5174";

export default defineConfig({
  testDir: "tests",
  fullyParallel: false,
  workers: 1, // una sola BD: los casos se ejecutan en orden y comparten datos
  retries: 0,
  timeout: 60_000,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: WEB, trace: "retain-on-failure", screenshot: "on", locale: "es-DO", timezoneId: "America/Santo_Domingo" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }], // el conductor abre su propio contexto móvil (helpers.ts)
  webServer: [
    {
      command: "npx tsx ../e2e/preparar-bd.ts && npx tsx src/index.ts",
      cwd: "../backend",
      url: `${API}/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        DATABASE_URL: process.env.E2E_DATABASE_URL,
        PORT: "3100",
        FRONTEND_URL: WEB,
        NODE_ENV: "development", // monta /admin/jobs/ejecutar para simular el paso del tiempo
        JWT_SECRET: "e2e-secret",
        CODIGO_ENTREGA_SECRET: "e2e-secreto-entrega",
        GOOGLE_MAPS_API_KEY: "", // distancias por línea recta: resultados deterministas
        SMTP_HOST: "localhost",
        SMTP_PORT: "1025", // Mailpit
        SMTP_USER: "",
        UPLOADS_DIR: join(tmpdir(), "carga-compartida-uploads-e2e"),
        TZ: "America/Santo_Domingo",
      },
    },
    {
      command: "npx vite --port 5174 --strictPort",
      cwd: "../frontend",
      url: WEB,
      reuseExistingServer: false,
      env: { VITE_API_URL: API, VITE_GOOGLE_MAPS_API_KEY: "" }, // sin Google: selector de zonas de demo
    },
  ],
});
