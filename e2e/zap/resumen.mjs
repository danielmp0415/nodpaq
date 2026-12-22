// Resumen del escaneo: alertas por riesgo, y las respuestas del backend, que dicen cuánto se probó de verdad.
import { readFileSync } from "node:fs";

const [, , carpeta, commit, minutos] = process.argv;
const { site, "@generated": fecha } = JSON.parse(readFileSync(`${carpeta}/reporte-zap.json`, "utf8"));
console.log(`OWASP ZAP · ${fecha} · commit ${commit} · ${minutos} min\n`);
const alertas = new Map();
for (const s of [site].flat()) for (const a of s.alerts) {
  const fila = alertas.get(a.pluginid + a.riskdesc) ?? { riesgo: a.riskdesc, orden: a.riskcode, alerta: a.name, casos: 0, sitios: new Set() };
  fila.casos += Number(a.count); fila.sitios.add(s["@host"]); alertas.set(a.pluginid + a.riskdesc, fila);
}
for (const a of [...alertas.values()].sort((x, y) => y.orden - x.orden)) console.log(`${a.riesgo} · ${a.alerta} · ${a.casos} casos · ${[...a.sitios].join(", ")}`);

const estados = {};
const errores = new Map();
for (const linea of readFileSync(`${carpeta}/backend.log`, "utf8").split("\n")) {
  if (!linea.startsWith("{")) continue;
  const l = JSON.parse(linea);
  if (l.mensaje !== "Petición") continue;
  estados[l.codigo] = (estados[l.codigo] ?? 0) + 1;
  if (l.codigo >= 500) { const k = `${l.metodo} ${l.ruta} → ${l.codigo}`; errores.set(k, (errores.get(k) ?? 0) + 1); }
}
console.log(`\nRespuestas del backend: ${Object.entries(estados).map(([e, n]) => `${e}: ${n}`).join(" · ")}`);
console.log(errores.size ? "Errores 5xx (cada uno es un defecto por revisar):" : "Ningún error 5xx.");
for (const [k, n] of errores) console.log(`  ${k} · ${n}`);
