import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const backend = resolve(import.meta.dirname, "../backend");
// El CLI instalado en el backend, con el mismo node: npx buscaría en el PATH y node_modules/.bin no corre sin shell en Windows.
const cli = resolve(backend, "node_modules/prisma/build/index.js");
const prisma = (args: string[]) => [cli, ...args];
const sql = (archivo: string, url: string) =>
  execFileSync(process.execPath, prisma(["db", "execute", "--file", resolve(import.meta.dirname, "../db/init", archivo), "--url", url]), { cwd: backend, stdio: "pipe" });

// Lo ejecuta el webServer del backend antes de arrancarlo: BD y Mailpit arriba, BD _e2e recreada con esquema 3FN +
// datos semilla, bandeja vacía. (Playwright levanta los webServer antes del globalSetup, por eso no va allí.)
{
  execFileSync("docker", ["compose", "--profile", "e2e", "up", "-d", "--wait", "db", "mailpit"], { cwd: resolve(import.meta.dirname, ".."), stdio: "ignore" });
  const url = process.env.DATABASE_URL ?? "";
  const nombre = new URL(url).pathname.slice(1);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  // prisma db execute usa una transacción, y DROP/CREATE DATABASE no admiten ir juntas en una
  for (const orden of [`DROP DATABASE IF EXISTS "${nombre}" WITH (FORCE)`, `CREATE DATABASE "${nombre}"`]) {
    execFileSync(process.execPath, prisma(["db", "execute", "--stdin", "--url", admin.toString()]), { cwd: backend, input: orden, stdio: ["pipe", "pipe", "pipe"] });
  }
  sql("01_plataforma_logistica_3FN.sql", url);
  sql("02_plataforma_logistica_seed.sql", url);
  await fetch("http://localhost:8025/api/v1/messages", { method: "DELETE" });
}
