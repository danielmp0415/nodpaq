import { join } from "node:path";
import newman, { type NewmanRunSummary } from "newman";
import { apagar, API, COMANDO_BACKEND, DIR_BACKEND, entornoBackend, lanzar } from "../entorno";

// Pruebas de API de caja negra (WBS 1.6.3): levanta el backend e2e con la BD recién sembrada, corre la colección
// de Postman con Newman y deja el reporte HTML en postman/reporte/ como evidencia. Sale con 1 si falla alguna aserción.
const aqui = import.meta.dirname;

async function esperarSalud(limiteMs = 180_000): Promise<void> {
  const fin = Date.now() + limiteMs;
  while (Date.now() < fin) {
    const ok = await fetch(`${API}/health`).then((r) => r.ok, () => false);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`El backend no respondió en ${API}/health`);
}

const correrColeccion = (): Promise<NewmanRunSummary> =>
  new Promise((ok, mal) => {
    newman.run({
      collection: join(aqui, "carga-compartida.postman_collection.json"),
      environment: join(aqui, "e2e.postman_environment.json"),
      reporters: ["cli", "htmlextra"],
      reporter: { htmlextra: { export: join(aqui, "reporte", "index.html"), title: "Carga compartida: API (Newman)", browserTitle: "Newman" } },
    }, (err, resumen) => (err ? mal(err) : ok(resumen)));
  });

const backend = lanzar(COMANDO_BACKEND, DIR_BACKEND, entornoBackend());
try {
  await esperarSalud();
  const { run } = await correrColeccion();
  console.log(`Reporte: ${join(aqui, "reporte", "index.html")}`);
  process.exitCode = run.failures.length > 0 ? 1 : 0;
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  apagar(backend);
}
