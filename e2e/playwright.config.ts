import { defineConfig, devices } from "@playwright/test";
import { API, COMANDO_BACKEND, entornoBackend, WEB } from "./entorno";

// Pruebas de punta a punta (WBS 1.6.3): backend y frontend reales en puertos propios (ver entorno.ts).
export { API };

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
      command: COMANDO_BACKEND,
      cwd: "../backend",
      url: `${API}/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: entornoBackend(),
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
