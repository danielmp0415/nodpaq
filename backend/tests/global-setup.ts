import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";

function aplicarSql(archivo: string, url: string): void {
  execFileSync("npx", ["prisma", "db", "execute", "--file", archivo, "--url", url], { stdio: "pipe" });
}

// Recrea la BD de pruebas desde db/init (esquema 3FN) y carga los catálogos.
export default async function setup(): Promise<void> {
  const urlPruebas = process.env.DATABASE_URL ?? "";
  const url = new URL(urlPruebas);
  const nombre = url.pathname.slice(1);
  url.pathname = "/postgres";
  const admin = new PrismaClient({ datasourceUrl: url.toString() });
  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${nombre}" WITH (FORCE)`);
    await admin.$executeRawUnsafe(`CREATE DATABASE "${nombre}"`);
  } finally {
    await admin.$disconnect();
  }
  const initDir = resolve(process.env.DB_INIT_DIR ?? "../db/init");
  aplicarSql(resolve(initDir, "01_plataforma_logistica_3FN.sql"), urlPruebas);
  aplicarSql(resolve("tests/catalogos.sql"), urlPruebas);
}
