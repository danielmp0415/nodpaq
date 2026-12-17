import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { cerrarRuta } from "../src/ruteo/cierre.service.js";
import { auth, crearCamion, crearEmpresa, crearTransportista, fechaEnDias, nuevoPedido } from "./helpers.js";

vi.mock("../src/lib/correo.js", () => ({ enviarCorreo: vi.fn().mockResolvedValue(undefined) }));

const app = createApp();
type Pedido = {
  id: number; rutaId: number; estado: string; pesoKg: number; precioCotizado: number; precioIndividual: number; descripcion?: string;
  destinatario: { nombre: string; telefono: string } | null; ventanaEntrega: { inicio: string; fin: string } | null; fechaRecogida: string;
};
const cercano = {
  origen: { direccion: "Calle A", provincia: "Santo Domingo", lat: 18.49, lng: -69.955 },
  destino: { direccion: "Calle B", provincia: "Santo Domingo", lat: 18.545, lng: -69.91 },
};

let cliente: Awaited<ReturnType<typeof crearEmpresa>>;
let cedula = 0;
beforeEach(async () => {
  cliente = await crearEmpresa(app);
  const t = await crearTransportista(app);
  for (let i = 0; i < 2; i++) {
    await crearCamion(app, t.token);
    await prisma.conductor.create({ data: { transportistaId: t.transportistaId, nombre: "C", cedula: `ED${++cedula}`, licencia: "L" } });
  }
});

async function crear(extra: Record<string, unknown> = {}): Promise<Pedido> {
  const r = await request(app).post("/pedidos").set(auth(cliente.token)).send(nuevoPedido(extra));
  if (r.status !== 201) throw new Error(`POST falló (${r.status}): ${JSON.stringify(r.body)}`);
  return (r.body as { pedido: Pedido }).pedido;
}
const editar = (id: number, cambios: Record<string, unknown>, token = cliente.token) =>
  request(app).patch(`/pedidos/${id}`).set(auth(token)).send(cambios);
const cotizarEdicion = (id: number, cambios: Record<string, unknown>) =>
  request(app).post(`/pedidos/${id}/cotizacion-edicion`).set(auth(cliente.token)).send(cambios);
const fila = (id: number) => prisma.pedido.findUniqueOrThrow({ where: { id } });
const ruta = (id: number) => prisma.ruta.findUniqueOrThrow({ where: { id } });

describe("PATCH /pedidos/:id con la ruta abierta", () => {
  it("más peso del que cabe lo mueve a otra ruta y la vieja se recotiza sin él", async () => {
    const a = await crear();
    const b = await crear(cercano);
    expect(b.rutaId).toBe(a.rutaId);
    const r = await editar(b.id, { pesoKg: 9500 });
    expect(r.status).toBe(200);
    const editado = (r.body as { pedido: Pedido }).pedido;
    expect(editado.pesoKg).toBe(9500);
    expect(editado.rutaId).not.toBe(a.rutaId);
    expect((await ruta(a.rutaId)).pesoOcupadoKg.toNumber()).toBe(1000);
    const filaA = await fila(a.id);
    expect(filaA.precioCotizado?.toNumber()).toBe(filaA.precioIndividual?.toNumber()); // vuelve a ir solo
    expect(await prisma.paradaRuta.count({ where: { pedidoId: b.id } })).toBe(2);
  });

  it("otra fecha: la ruta que queda vacía se cancela y el camión sirve para la nueva", async () => {
    const a = await crear();
    const r = await editar(a.id, { fechaRecogida: fechaEnDias(3) });
    expect(r.status).toBe(200);
    const editado = (r.body as { pedido: Pedido }).pedido;
    expect(editado.fechaRecogida).toBe(fechaEnDias(3));
    expect(editado.rutaId).not.toBe(a.rutaId);
    expect((await ruta(a.rutaId)).estado).toBe("CANCELADA");
  });

  it("si ningún camión carga el peso nuevo → 409 y no cambia nada", async () => {
    const a = await crear();
    const r = await editar(a.id, { pesoKg: 10500 });
    expect(r.status).toBe(409); // ningún camión de la flota (10 000 kg) lo carga
    expect((await ruta(a.rutaId)).estado).toBe("ABIERTA");
    expect((await fila(a.id)).pesoKg.toNumber()).toBe(1000);
  });

  it("dentro de la misma ruta: conserva lo que no cambia y aplica el horario nuevo", async () => {
    const a = await crear({ descripcion: "Cajas" });
    const r = await editar(a.id, { horario: { entregaHasta: "18:00" } });
    expect(r.status).toBe(200);
    const editado = (r.body as { pedido: Pedido }).pedido;
    expect(editado.rutaId).toBe(a.rutaId);
    expect(editado.ventanaEntrega).not.toBeNull();
    expect(await fila(a.id)).toMatchObject({ descripcionCarga: "Cajas", bultos: 10, destinatarioNombre: "Ana Pérez" });
    expect((await editar(a.id, { horario: { recogidaDesde: "11:00", entregaHasta: "10:00" } })).status).toBe(400);
  });

  it("la cotización de la edición no guarda nada", async () => {
    const a = await crear();
    const c = await cotizarEdicion(a.id, { pesoKg: 2000 });
    expect(c.status).toBe(200);
    expect(c.body).toMatchObject({ rutaNueva: true }); // va solo: sigue en su ruta, al precio individual
    expect((c.body as { precio: number }).precio).toBeGreaterThan(0);
    expect((await fila(a.id)).pesoKg.toNumber()).toBe(1000);
    expect((await ruta(a.rutaId)).pesoOcupadoKg.toNumber()).toBe(1000);
  });
});

describe("PATCH /pedidos/:id con la ruta cerrada", () => {
  it("si la ruta cierra entre la cotización y la confirmación: medidas → 409, quién recibe → 200", async () => {
    const a = await crear();
    expect((await cotizarEdicion(a.id, { pesoKg: 2000 })).status).toBe(200);
    await cerrarRuta(a.rutaId, new Date());
    const medidas = await editar(a.id, { pesoKg: 2000 });
    expect(medidas.status).toBe(409);
    expect((medidas.body as { error: string }).error).toBe("La ruta ya cerró: solo se pueden cambiar quién recibe y la descripción");
    expect((await cotizarEdicion(a.id, { pesoKg: 2000 })).status).toBe(409);
    const r = await editar(a.id, { destinatario: { nombre: "Luis Gómez", telefono: "809-555-0199" }, descripcion: "Frágil" });
    expect(r.status).toBe(200);
    expect(await fila(a.id)).toMatchObject({ estado: "PROGRAMADO", destinatarioNombre: "Luis Gómez", descripcionCarga: "Frágil" });
    expect((await fila(a.id)).pesoKg.toNumber()).toBe(1000);
  });
});

describe("PATCH /pedidos/:id permisos y estados", () => {
  it("cancelado → 409; ajeno → 404; transportista → 403; datos inválidos → 400", async () => {
    const a = await crear();
    const otra = await crearEmpresa(app);
    expect((await editar(a.id, { bultos: 2 }, otra.token)).status).toBe(404);
    const t = await crearTransportista(app);
    expect((await editar(a.id, { bultos: 2 }, t.token)).status).toBe(403);
    expect((await editar(a.id, { pesoKg: -1 })).status).toBe(400);
    expect((await request(app).post(`/pedidos/${a.id}/cancelar`).set(auth(cliente.token))).status).toBe(200);
    const cancelado = await editar(a.id, { destinatario: { nombre: "X", telefono: "809-555-0199" } });
    expect(cancelado.status).toBe(409);
    expect((cancelado.body as { error: string }).error).toBe("El pedido ya no se puede editar");
  });
});
