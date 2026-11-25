import { beforeEach } from "vitest";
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
}

beforeEach(limpiarBD);
