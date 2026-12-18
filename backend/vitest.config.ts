import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, loadEnv } from "vite";
import { configDefaults } from "vitest/config";

// BD de pruebas: la de desarrollo con sufijo _test (en el contenedor viene DATABASE_URL; en el host se arma desde ../.env).
function urlPruebas(mode: string): string {
  const e = loadEnv(mode, "..", "");
  const nombre = `${e.POSTGRES_DB}_test`;
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = `/${nombre}`;
    return url.toString();
  }
  const cred = `${encodeURIComponent(e.POSTGRES_USER ?? "")}:${encodeURIComponent(e.POSTGRES_PASSWORD ?? "")}`;
  // 127.0.0.1 y no localhost: en Windows localhost prueba antes ::1, donde Docker no escucha, y cada conexión tardaba ~2 s.
  return `postgresql://${cred}@127.0.0.1:5432/${nombre}`;
}

// Hora de República Dominicana en las pruebas. Va aquí y no en el script de npm («TZ=… vitest» no corre en Windows);
// los workers heredan el entorno de este proceso.
process.env.TZ = "America/Santo_Domingo";

export default defineConfig(({ mode }) => {
  process.env.DATABASE_URL = urlPruebas(mode); // lo lee también globalSetup, que corre fuera de test.env
  return { test: {
    fileParallelism: false, // BD compartida
    exclude: [...configDefaults.exclude, ".stryker-tmp/**"], // copias de Stryker (npm run mutacion)
    globalSetup: "tests/global-setup.ts",
    setupFiles: ["tests/setup.ts"],
    onConsoleLog: (log) => !/"mensaje":"(Petición|Seguridad)"/.test(log), // una línea por petición taparía los fallos
    env: {
      JWT_SECRET: "test-secret",
      CODIGO_ENTREGA_SECRET: "test-secreto-entrega",
      GOOGLE_MAPS_API_KEY: "",
      NODE_ENV: "test",
      UPLOADS_DIR: join(tmpdir(), "carga-compartida-uploads-test"), // tests/setup.ts lo vacía antes de cada prueba
    },
    coverage: {
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts"],
      reporter: ["text", "lcov"], // lcov lo lee SonarQube
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  } };
});
