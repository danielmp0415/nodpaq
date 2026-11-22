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
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/main.tsx", "src/**/*.test.tsx", "src/**/*.d.ts"],
      reporter: ["text", "lcov"], // lcov lo lee SonarQube
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
