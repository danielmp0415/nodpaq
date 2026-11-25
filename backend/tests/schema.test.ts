import { describe, expect, it } from "vitest";
import { rolDeTipo } from "../src/core/auth/roles.js";
import { prisma } from "../src/db.js";

async function crearSolicitud(): Promise<number> {
  const empresa = await prisma.empresa.create({ data: { nombre: "E", rnc: "101000001" } });
  const sucursal = await prisma.sucursal.create({
    data: { empresaId: empresa.id, nombre: "S", provincia: "Santo Domingo", direccion: "Calle 1", estado: "ACTIVA" },
  });
  const usuario = await prisma.usuarioCliente.create({
    data: {
      empresaId: empresa.id,
      tipoUsuarioId: 3,
      sucursalId: sucursal.id,
      nombre: "U",
      correo: "u@e.do",
      usuario: "u@e.do",
      clave: "x",
      estado: "ACTIVO",
    },
  });
  const pedido = await prisma.pedido.create({
    data: {
      creadoPorId: usuario.id,
      origenProvincia: "Santo Domingo",
      origenDireccion: "A",
      destinoProvincia: "Santiago",
      destinoDireccion: "B",
      fechaRecogida: new Date("2026-12-01"),
      fechaEntregaRequerida: new Date("2026-12-01"),
      pesoKg: 10,
      volumenM3: 1,
      bultos: 1,
      estado: "ASIGNADO",
    },
  });
  return pedido.id;
}

describe("esquema 3FN", () => {
  it("crea transportista con vehículo y rechaza placa duplicada", async () => {
    const t = await prisma.transportista.create({ data: { nombre: "T", rnc: "131000001", estado: "PENDIENTE" } });
    const camion = { placa: "L000001", transportistaId: t.id, capacidadPesoKg: 10000, capacidadVolumenM3: 30, costoPorKm: 50 };
    await prisma.camion.create({ data: camion });
    await expect(prisma.camion.create({ data: camion })).rejects.toThrow();
  });

  it("los catálogos tienen los 5 tipos de usuario y rolDeTipo los traduce", async () => {
    const tipos = await prisma.tipoUsuario.findMany({ orderBy: { id: "asc" } });
    expect(tipos.map((t) => rolDeTipo(t.nombre))).toEqual([
      "ADMIN_PLATAFORMA",
      "ADMIN_CLIENTE",
      "CLIENTE",
      "ADMIN_TRANSPORTISTA",
      "CONDUCTOR",
    ]);
    expect(await prisma.tipoIncidencia.count()).toBe(5);
    expect(() => rolDeTipo("Otro")).toThrow();
    expect(() => rolDeTipo("toString")).toThrow();
  });

  it("codigo_verificacion rechaza un código sin usuario o con dos (CHECK num_nonnulls)", async () => {
    const base = { proposito: "LOGIN_2FA", codigoHash: "h", correoDestino: "a@b.do", fechaExpiracion: new Date() };
    await expect(prisma.codigo.create({ data: base })).rejects.toThrow();
    const admin = await prisma.usuarioAdmin.create({
      data: { tipoUsuarioId: 1, nombre: "A", correo: "a@b.do", usuario: "a@b.do", clave: "x", estado: "ACTIVO" },
    });
    await expect(prisma.codigo.create({ data: { ...base, adminId: admin.id } })).resolves.toBeTruthy();
    const t = await prisma.transportista.create({ data: { nombre: "T", rnc: "131000002", estado: "APROBADO" } });
    const u = await prisma.usuarioTransportista.create({
      data: { transportistaId: t.id, tipoUsuarioId: 4, nombre: "U", correo: "t@b.do", usuario: "t@b.do", clave: "x", estado: "ACTIVO" },
    });
    await expect(
      prisma.codigo.create({ data: { ...base, adminId: admin.id, usuarioTransportistaId: u.id } }),
    ).rejects.toThrow();
  });

  it("parada acepta hora estimada vacía", async () => {
    const pedidoId = await crearSolicitud();
    const parada = await prisma.paradaRuta.create({ data: { pedidoId, tipo: "RECOGIDA", orden: 1 } });
    expect(parada.horaEstimada).toBeNull();
  });

  it("limpiarBD conserva los catálogos y vacía el resto", async () => {
    await prisma.transportista.create({ data: { nombre: "T", rnc: "131000003", estado: "PENDIENTE" } });
    const { limpiarBD } = await import("./setup.js");
    await limpiarBD();
    expect(await prisma.transportista.count()).toBe(0);
    expect(await prisma.tipoUsuario.count()).toBe(5);
    expect(await prisma.tipoIncidencia.count()).toBe(5);
  });
});
