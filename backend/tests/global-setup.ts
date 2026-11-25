import { PrismaClient } from "@prisma/client";

// Crea la BD de pruebas si falta. La Tarea 2 la completa cargando el esquema desde db/init.
export default async function setup(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL ?? "");
  const nombre = url.pathname.slice(1);
  url.pathname = "/postgres";
  const admin = new PrismaClient({ datasourceUrl: url.toString() });
  try {
    const existe = await admin.$queryRaw<unknown[]>`SELECT 1 FROM pg_database WHERE datname = ${nombre}`;
    if (existe.length === 0) await admin.$executeRawUnsafe(`CREATE DATABASE "${nombre}"`);
  } finally {
    await admin.$disconnect();
  }
}
