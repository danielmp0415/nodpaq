#!/usr/bin/env node
// Traduce un stack del navegador (panel «Errores» de Grafana, origen=navegador) al código fuente, con los source maps del build.
//   docker cp carga-prod-frontend-1:/mapas /tmp/mapas      # los del build que está corriendo
//   pbpaste | node scripts/stack-navegador.mjs /tmp/mapas
// Sin dependencias: usa el lector de source maps de Node (node:module).
import { readFileSync } from "node:fs";
import { SourceMap } from "node:module";
import { join } from "node:path";

const [carpeta] = process.argv.slice(2);
if (!carpeta) {
  console.error("Uso: node scripts/stack-navegador.mjs <carpeta-con-los-.map> < stack.txt");
  process.exit(2);
}

const mapas = new Map();
function mapaDe(archivo) {
  if (!mapas.has(archivo)) {
    try {
      mapas.set(archivo, new SourceMap(JSON.parse(readFileSync(join(carpeta, `${archivo}.map`), "utf8"))));
    } catch {
      mapas.set(archivo, null); // sin su .map (otro build o un archivo de fuera): la línea queda como está
    }
  }
  return mapas.get(archivo);
}

// «…/assets/index-a1b2.js:1:2345» → «src/paginas/x.tsx:12:5 (Nombre)»
const traducir = (linea) =>
  linea.replace(/(?:https?:\/\/[^\s)]*)?\/assets\/([\w.-]+\.js):(\d+):(\d+)/g, (todo, archivo, l, c) => {
    const o = mapaDe(archivo)?.findOrigin(Number(l), Number(c));
    if (!o || !o.fileName) return todo;
    return `${o.fileName.replace(/^(\.\.\/)+/, "")}:${o.lineNumber}:${o.columnNumber}${o.name ? ` (${o.name})` : ""}`;
  });

process.stdout.write(readFileSync(0, "utf8").split("\n").map(traducir).join("\n"));
