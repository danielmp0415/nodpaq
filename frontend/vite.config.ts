/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // "hidden": genera los .map sin enlazarlos desde el JS; el Dockerfile los saca de lo que sirve nginx (scripts/stack-navegador.mjs).
  build: { sourcemap: "hidden" },
  html: { cspNonce: "NONCE_CSP" }, // nginx lo cambia por uno distinto en cada respuesta (nginx.conf)
  server: {
    host: "0.0.0.0", // necesario para acceder desde fuera del contenedor
    port: 5173,
  },
  test: {
    environment: "jsdom",
    pool: "vmThreads", // un jsdom por worker y no por archivo: la suite tarda menos y falla menos con la máquina cargada
    env: { TZ: "America/Santo_Domingo", NODE_ENV: "test" }, // TZ: fechas; NODE_ENV: React no carga su build de producción
    testTimeout: 15000,
    setupFiles: ["src/test/setup.ts"],
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/main.tsx", "src/test/**", "src/**/*.test.{ts,tsx}", "src/**/*.d.ts"],
      reporter: ["text", "lcov"], // lcov lo lee SonarQube
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
