/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";


export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0", // necesario para acceder desde fuera del contenedor
    port: 5173,
  },
  test: {
    environment: "jsdom",
    env: { TZ: "America/Santo_Domingo" }, // las pruebas de fechas dependen de la zona horaria
    setupFiles: ["src/test/setup.ts"],
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/main.tsx", "src/test/**", "src/**/*.test.{ts,tsx}", "src/**/*.d.ts"],
      reporter: ["text", "lcov"], // lcov lo lee SonarQube
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
