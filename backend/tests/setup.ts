import { rm } from "node:fs/promises";
import { beforeEach } from "vitest";
import { config } from "../src/config.js";
import { prisma } from "../src/db.js";

const CATALOGOS = ["tipo_usuario", "tipo_incidencia"];

export async function limpiarBD(): Promise<void> {
  const tablas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\_prisma%'`;
  const lista = tablas
    .filter((t) => !CATALOGOS.includes(t.tablename))
    .map((t) => `"${t.tablename}"`)
    .join(", ");
  if (lista) await prisma.$executeRawUnsafe(`TRUNCATE ${lista} RESTART IDENTITY CASCADE`);
  // La secuencia de NCF es configuración, no datos: cada prueba parte del B0100000001.
  await prisma.$executeRaw`INSERT INTO secuencia_ncf (tipo, siguiente, hasta, vence) VALUES ('B01', 1, 99999999, '2027-12-31')`;
}

beforeEach(async () => {
  await limpiarBD();
  await rm(config.uploadsDir, { recursive: true, force: true });
});
