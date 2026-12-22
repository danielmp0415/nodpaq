import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Mutation testing de la lógica de dinero: pagos y cancelación de pedidos. Se corre a mano (npm run mutacion);
// no va en la CI porque tarda. Los tests corren en una copia (.stryker-tmp/sandbox-*), así que las rutas relativas
// al repo se pasan absolutas; los procesos de prueba heredan este entorno.
const raiz = resolve(import.meta.dirname, "..");
if (existsSync(resolve(raiz, ".env"))) process.loadEnvFile(resolve(raiz, ".env"));
process.env.DB_INIT_DIR = resolve(raiz, "db/init");
// BD propia (<POSTGRES_DB>_mutacion_test): así no choca con un npm test que corra a la vez.
process.env.POSTGRES_DB = `${process.env.POSTGRES_DB ?? ""}_mutacion`;

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
  testRunner: "vitest",
  vitest: { configFile: "vitest.config.ts" },
  mutate: ["src/pagos/**/*.ts", "src/core/pedidos/cancelacion*.ts"],
  coverageAnalysis: "perTest",
  concurrency: 1, // los tests comparten una BD: en paralelo se pisarían
  dryRunTimeoutMinutes: 20, // la suite completa ya pasa de los 5 min por defecto
  reporters: ["clear-text", "progress", "html"],
  htmlReporter: { fileName: "reports/mutation/index.html" },
  thresholds: { high: 90, low: 80, break: 90 }, // 81,7 % la primera corrida; 93,7 % tras los tests de mutantes (2026-12-09); 94,6 % (2026-12-21)
  incremental: true, // solo vuelve a probar los mutantes del código o los tests que cambiaron
  incrementalFile: "reports/stryker-incremental.json",
  tempDirName: ".stryker-tmp",
};
