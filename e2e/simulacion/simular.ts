import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EstadoRuta, EstadoTransportista } from "../../backend/src/core/estados";
import { entornoBackend } from "../entorno";
import { CONJUNTOS, PEDIDOS } from "./pedidos";

// CP-11, simulación comparativa (informe, apartado 6.10.5): el mismo conjunto de pedidos con un vehículo dedicado por
// pedido y consolidado por el motor real. Se valida si el consolidado gana en costo, km y capacidad ociosa en los tres
// conjuntos. Usa la BD <POSTGRES_DB>_e2e recién sembrada y distancias en línea recta × 1,3 (sin Google, repetible).
Object.assign(process.env, entornoBackend());
// Después de fijar el entorno: preparar-bd.ts, config.ts y Prisma lo leen al importarse.
await import("../preparar-bd");
const { config } = await import("../../backend/src/config");
const { prisma } = await import("../../backend/src/db");
const { buscarPorEmail } = await import("../../backend/src/core/auth/auth.service");
const { crearPedido } = await import("../../backend/src/core/pedidos/pedidos.service");
const { cargarRuta, medir } = await import("../../backend/src/ruteo/consolidacion.service");
const { cerrarRutasVencidas } = await import("../../backend/src/ruteo/cierre.service");
const { aRuteo } = await import("../../backend/src/core/camiones/camiones.service");
const { formatearFecha } = await import("../../backend/src/lib/fechas");

const AHORA = new Date(2027, 0, 4, 8); // fijo: las fechas no dependen de cuándo se corre
const salida = join(import.meta.dirname, "reporte");

type Carga = { pesoKg: number; volumenM3: number };
type Capacidad = { capacidadPesoKg: number; capacidadVolumenM3: number };
type Tramo = { km: number; carga: Carga; camion: Capacidad };
type Escenario = { costo: number; km: number; ociosa: number };

const sumar = (xs: number[]) => xs.reduce((a, x) => a + x, 0);

/** % de la capacidad sin usar, promedio de peso y volumen, ponderado por los km de cada tramo. */
function capacidadOciosa(tramos: Tramo[]): number {
  const libre = tramos.map(({ km, carga, camion }) => km * (1 - (carga.pesoKg / camion.capacidadPesoKg + carga.volumenM3 / camion.capacidadVolumenM3) / 2));
  return (100 * sumar(libre)) / sumar(tramos.map((t) => t.km));
}
// Comprobación a mano: 10 km vacío y 30 km con la mitad del peso y todo el volumen → (10 × 100 % + 30 × 25 %) / 40.
const prueba = { capacidadPesoKg: 1000, capacidadVolumenM3: 10 };
assert.equal(capacidadOciosa([
  { km: 10, carga: { pesoKg: 0, volumenM3: 0 }, camion: prueba }, { km: 30, carga: { pesoKg: 500, volumenM3: 10 }, camion: prueba },
]), 43.75);

const escenario = (tramos: Tramo[], costo: number): Escenario => ({ costo, km: sumar(tramos.map((t) => t.km)), ociosa: capacidadOciosa(tramos) });

/** Crea los pedidos uno por uno, como llegarían de las empresas. Si el motor rechaza alguno, falla: los escenarios deben llevar lo mismo. */
async function consolidar(n: number, lunes: number) {
  const usuarios = await prisma.usuarioCliente.findMany({ distinct: ["empresaId"], orderBy: [{ empresaId: "asc" }, { id: "asc" }] });
  const sesiones = new Map(await Promise.all(usuarios.map(async (u) => [u.empresaId, (await buscarPorEmail(u.correo))!.sesion] as const)));
  const creados: { id: number; ms: number }[] = [];
  for (const { empresa, dia, ...pedido } of PEDIDOS.slice(0, n)) {
    const fechaRecogida = formatearFecha(new Date(Date.UTC(2027, 0, lunes + dia)));
    const t0 = performance.now();
    const { pedido: p } = await crearPedido(sesiones.get(empresa)!, { ...pedido, fechaRecogida }, AHORA);
    creados.push({ id: p.id, ms: performance.now() - t0 });
  }
  return creados;
}

/** Los tramos que recorre el camión y los directos de cada pedido, con las distancias que usa el motor. */
async function medirRuta(r: Parameters<typeof cargarRuta>[0]) {
  const { camion, secuencia, pedidos } = await cargarRuta(r);
  const { km } = await medir(pedidos);
  const carga = { pesoKg: 0, volumenM3: 0 };
  const tramos = secuencia.slice(0, -1).map((parada, i): Tramo => {
    const p = pedidos.find((x) => x.id === parada.pedidoId)!;
    const signo = parada.tipo === "RECOGIDA" ? 1 : -1;
    carga.pesoKg += signo * p.pesoKg;
    carga.volumenM3 += signo * p.volumenM3;
    return { km: km(parada, secuencia[i + 1]), carga: { ...carga }, camion };
  });
  const total = { pesoKg: sumar(pedidos.map((p) => p.pesoKg)), volumenM3: sumar(pedidos.map((p) => p.volumenM3)) };
  assert.ok(total.pesoKg <= camion.capacidadPesoKg && total.volumenM3 <= camion.capacidadVolumenM3, `ruta ${r.id}: camión sobrecargado`);
  assert.ok(Math.abs(sumar(tramos.map((t) => t.km)) - Number(r.distanciaTotalKm)) < 0.01, `ruta ${r.id}: los km no cuadran con los guardados`);
  const directos = pedidos.map((p) => ({
    id: p.id, carga: p, camion, km: km({ pedidoId: p.id, tipo: "RECOGIDA" }, { pedidoId: p.id, tipo: "ENTREGA" }),
  }));
  return { tramos, directos, costo: Number(r.costoTotal) };
}

async function simular(n: number, lunes: number) {
  const creados = await consolidar(n, lunes);
  const ids = creados.map((c) => c.id);
  await cerrarRutasVencidas(new Date(2027, 0, lunes + 7)); // al cerrar, cada ruta pasa al camión más barato donde cabe su carga
  const rutas = await prisma.ruta.findMany({ where: { pedidos: { some: { id: { in: ids } } } }, orderBy: { id: "asc" } });
  assert.ok(rutas.every((r) => r.estado === EstadoRuta.PROGRAMADA), "quedaron rutas sin cerrar");
  const medidas = await Promise.all(rutas.map(medirRuta));
  const directos = medidas.flatMap((m) => m.directos);
  assert.equal(directos.length, n);
  const flota = (await prisma.camion.findMany({ where: { transportista: { estado: EstadoTransportista.APROBADO } }, orderBy: { capacidadPesoKg: "asc" } })).map(aRuteo);
  const menor = directos.map((d) => ({ ...d, camion: flota.find((c) => c.capacidadPesoKg >= d.carga.pesoKg && c.capacidadVolumenM3 >= d.carga.volumenM3)! }));
  const costear = (ds: typeof directos) => escenario(ds, sumar(ds.map((d) => d.km * d.camion.costoPorKm)));
  return {
    n, ids, rutas: rutas.length, maxMs: Math.max(...creados.map((c) => c.ms)),
    individual: costear(directos), // mismo camión y mismo costo por km que en el consolidado
    individualMenor: costear(menor), // comparación más exigente: el camión más pequeño donde cabe cada pedido
    consolidado: escenario(medidas.flatMap((m) => m.tramos), sumar(medidas.map((m) => m.costo))),
  };
}
type Resultado = Awaited<ReturnType<typeof simular>>;

const mejora = (a: Escenario, b: Escenario) => b.costo < a.costo && b.km < a.km && b.ociosa < a.ociosa;
const num = (x: number) => x.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fila = (n: number, nombre: string, e: Escenario) => `| ${n} | ${nombre} | ${num(e.costo)} | ${num(e.km)} | ${num(e.ociosa)} % |`;

function resumen(rs: Resultado[]): string {
  const filas = rs.flatMap((r) => [
    fila(r.n, "Individual (mismo camión)", r.individual), fila(r.n, "Individual (camión más pequeño)", r.individualMenor),
    fila(r.n, `Consolidado (${r.rutas} rutas)`, r.consolidado),
  ]);
  const notas = rs.map((r) => `- ${r.n} pedidos: ${mejora(r.individual, r.consolidado) ? "CUMPLE" : "NO CUMPLE"} · contra el camión más pequeño: ` +
    `${mejora(r.individualMenor, r.consolidado) ? "cumple" : "no cumple"} · crear un pedido tardó ${num(r.maxMs)} ms como máximo`);
  return ["# CP-11: simulación comparativa", "", "| Pedidos | Escenario | Costo (RD$) | Km | Capacidad ociosa |", "|---|---|---|---|---|", ...filas, "", ...notas, "",
    `Parámetros del motor (cambian el resultado): ${JSON.stringify(config.ruteo)}`, ""].join("\n");
}

async function csv(rs: Resultado[]): Promise<string> {
  const lineas = await Promise.all(rs.map(async ({ n, ids }) => {
    const filas = await prisma.pedido.findMany({ where: { id: { in: ids } }, include: { ruta: true, creadoPor: true }, orderBy: { id: "asc" } });
    return filas.map((p, i) => [
      n, i + 1, p.creadoPor.empresaId, formatearFecha(p.fechaRecogida), `"${p.origenDireccion}"`, p.origenLat, p.origenLng,
      `"${p.destinoDireccion}"`, p.destinoLat, p.destinoLng, p.pesoKg, p.volumenM3, p.rutaId, p.ruta?.camionPlaca, p.precioIndividual, p.precioCotizado,
    ].join(","));
  }));
  return ["conjunto,pedido,empresa,fecha,origen,origen_lat,origen_lng,destino,destino_lat,destino_lng,peso_kg,volumen_m3,ruta,camion,costo_individual,monto_consolidado",
    ...lineas.flat(), ""].join("\n");
}

try {
  const resultados: Resultado[] = [];
  // Cada conjunto va en su propia semana: la flota empieza libre sin recrear la BD.
  for (const [i, n] of CONJUNTOS.entries()) resultados.push(await simular(n, 11 + 7 * i));
  mkdirSync(salida, { recursive: true });
  writeFileSync(join(salida, "pedidos.csv"), await csv(resultados));
  writeFileSync(join(salida, "resumen.md"), resumen(resultados));
  console.log(resumen(resultados));
  if (!resultados.every((r) => mejora(r.individual, r.consolidado))) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
