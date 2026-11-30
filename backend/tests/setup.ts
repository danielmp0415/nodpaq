import { rm } from "node:fs/promises";
import { beforeEach } from "vitest";
import { config } from "../src/config.js";
import { reiniciarFallosLogin } from "../src/core/auth/fallosLogin.js";
import { prisma } from "../src/db.js";
import { reiniciarLimites } from "../src/http/limite.js";

const CATALOGOS = ["tipo_usuario", "tipo_incidencia"];

export async function limpiarBD(): Promise<void> {
  const tablas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\_prisma%'`;
  const lista = tablas
    .filter((t) => !CATALOGOS.includes(t.tablename))
    .map((t) => `"${t.tablename}"`)
    .join(", ");
  if (lista) await prisma.$executeRawUnsafe(`TRUNCATE ${lista} RESTART IDENTITY CASCADE`);
}

beforeEach(async () => {
  await limpiarBD();
  reiniciarFallosLogin();
  reiniciarLimites();
  await rm(config.uploadsDir, { recursive: true, force: true });
});
