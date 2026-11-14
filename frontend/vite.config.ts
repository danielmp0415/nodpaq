import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0", // necesario para acceder desde fuera del contenedor
    port: 5173,
  },
});
