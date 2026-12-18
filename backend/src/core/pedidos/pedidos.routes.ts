import { Router, type Request, type RequestHandler } from "express";
import multer from "multer";
import { config } from "../../config.js";
import { enviarImagen } from "../../http/foto.js";
import { z } from "zod";
import { requireAuth } from "../../http/autenticacion.js";
import { limitar } from "../../http/limite.js";
import { MAX_BYTES_FOTO } from "../../lib/archivos.js";
import { confirmarEntrega, esquemaEntrega, fotoDeEntrega, horaConfirmacion } from "./operacion.service.js";
import { confirmarRecogida, esquemaRecogida, fotoDeRecogida } from "./recogida.service.js";
import { cancelarPedido } from "./cancelacion.service.js";
import { confirmarDevolucion, esquemaDevolucion, esquemaNoEntrega, fotoDeIntento, registrarNoEntrega } from "./devolucion.service.js";
import { cotizarEdicion, editarPedido, esquemaEdicion } from "./edicion.service.js";
import { calificarPedido, esquemaCalificacion } from "../calificaciones/calificaciones.service.js";
import { abrirReclamo, esquemaReclamo } from "../reclamos/reclamos.service.js";
import { facturaDelPedido, pagarFactura, pdfDelPedido } from "./pedidos.factura.js";
import { planDelPedido } from "./pedidos.plan.js";
import { posicionDelPedido } from "../../ruteo/seguimiento.js";
import { cuentaDe, registrarEvento } from "../../lib/registro.js";
import { cotizarPedido, crearPedido, esquemaCotizacion, esquemaNuevoPedido, listarPedidos, obtenerPedidoVisible } from "./pedidos.service.js";
import { documentar } from "../../http/docs.js";

export const pedidosRouter = Router();

const entero = z.coerce.number().int().positive();
const consulta = z.object({ sucursalId: entero.optional() });
const parametros = z.object({ id: entero });
const lectores = requireAuth("ADMIN_CLIENTE", "CLIENTE", "ADMIN_PLATAFORMA");
const conductor = requireAuth("CONDUCTOR");

pedidosRouter.post("/", requireAuth("ADMIN_CLIENTE", "CLIENTE"), async (req, res) => {
  const r = await crearPedido(req.usuario, esquemaNuevoPedido.parse(req.body));
  registrarEvento("pedido_creado", { cuenta: cuentaDe(req.usuario), pedido: r.pedido.id, ruta: r.pedido.rutaId });
  res.status(201).json(r);
});

// Cada cotización pide distancias a Google (de pago): tope por empresa para que nadie gaste la cuota de todos.
const cotizaciones = limitar({ nombre: "cotizar", max: 30, ventanaMs: 15 * 60_000, mensaje: "Demasiadas cotizaciones; espera unos minutos", clave: (req) => `empresa:${req.usuario.clienteId ?? -1}` });

pedidosRouter.post("/cotizacion", requireAuth("ADMIN_CLIENTE", "CLIENTE"), cotizaciones, async (req, res) => {
  res.json(await cotizarPedido(req.usuario, esquemaCotizacion.parse(req.body)));
});

pedidosRouter.get("/", lectores, async (req, res) => {
  res.json(await listarPedidos(req.usuario, consulta.parse(req.query).sucursalId));
});

pedidosRouter.get("/:id", lectores, async (req, res) => {
  res.json(await obtenerPedidoVisible(req.usuario, parametros.parse(req.params).id));
});

pedidosRouter.get("/:id/ruta", lectores, async (req, res) => {
  res.json(await planDelPedido(req.usuario, parametros.parse(req.params).id));
});

pedidosRouter.get("/:id/posicion", lectores, async (req, res) => {
  res.json(await posicionDelPedido(req.usuario, parametros.parse(req.params).id));
});

pedidosRouter.get("/:id/factura", lectores, async (req, res) => {
  res.json(await facturaDelPedido(req.usuario, parametros.parse(req.params).id));
});

pedidosRouter.get("/:id/factura.pdf", lectores, async (req, res) => {
  const { nombre, contenido } = await pdfDelPedido(req.usuario, parametros.parse(req.params).id);
  res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${nombre}"`, "X-Content-Type-Options": "nosniff" }).send(contenido);
});

const clientes = requireAuth("ADMIN_CLIENTE", "CLIENTE");

pedidosRouter.post("/:id/cancelar", clientes, async (req, res) => {
  const r = await cancelarPedido(req.usuario, parametros.parse(req.params).id);
  registrarEvento("pedido_cancelado", { cuenta: cuentaDe(req.usuario), pedido: r.pedido.id, cargo: r.cargo.monto });
  res.json(r);
});
pedidosRouter.post("/:id/cotizacion-edicion", clientes, cotizaciones, async (req, res) => {
  res.json(await cotizarEdicion(req.usuario, { id: parametros.parse(req.params).id, cambios: esquemaEdicion.parse(req.body) }));
});
pedidosRouter.patch("/:id", clientes, cotizaciones, async (req, res) => {
  const pedido = await editarPedido(req.usuario, { id: parametros.parse(req.params).id, cambios: esquemaEdicion.parse(req.body) });
  res.json({ pedido });
});
pedidosRouter.post("/:id/calificacion", clientes, async (req, res) => {
  res.json(await calificarPedido(req.usuario, parametros.parse(req.params).id, esquemaCalificacion.parse(req.body)));
});
pedidosRouter.post("/:id/reclamo", clientes, async (req, res) => {
  const pedidoId = parametros.parse(req.params).id;
  const reclamo = await abrirReclamo(req.usuario, { pedidoId, ...esquemaReclamo.parse(req.body) });
  registrarEvento("reclamo_abierto", { cuenta: cuentaDe(req.usuario), pedido: pedidoId, tipo: reclamo.tipo });
  res.status(201).json({ reclamo });
});

const pago = z.object({ simularFallo: z.boolean().default(false) });

pedidosRouter.post("/:id/factura/pagar", clientes, async (req, res) => {
  res.json(await pagarFactura(req.usuario, parametros.parse(req.params).id, pago.parse(req.body).simularFallo && config.simulaciones));
});

type BuscarFoto = (u: Request["usuario"], pedidoId: number) => Promise<{ ruta: string; tipo: string }>;
const enviarFoto = (buscar: BuscarFoto, sinFoto: string): RequestHandler => async (req, res, next) => {
  enviarImagen(res, next, { ...(await buscar(req.usuario, parametros.parse(req.params).id)), sinFoto });
};
pedidosRouter.get("/:id/foto-entrega", lectores, enviarFoto(fotoDeEntrega, "El pedido no tiene foto de entrega"));
pedidosRouter.get("/:id/foto-recogida", lectores, enviarFoto(fotoDeRecogida, "El pedido no tiene foto de la recogida"));
pedidosRouter.get("/:id/foto-intento", lectores, enviarFoto(fotoDeIntento, "El pedido no tiene foto del intento"));

// La foto llega como archivo (multipart), en memoria y con tope; se lee solo después de autenticar.
const subida = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES_FOTO, files: 1, fields: 10 } }).single("foto");
pedidosRouter.post("/:id/recogida", conductor, subida, async (req, res) => {
  const { id } = parametros.parse(req.params);
  const { hechaEn, ...datos } = esquemaRecogida.parse(req.body) ?? {};
  await confirmarRecogida(req.usuario, { ...datos, foto: req.file?.buffer, pedidoId: id }, horaConfirmacion(hechaEn));
  registrarEvento("recogida_confirmada", { cuenta: cuentaDe(req.usuario), pedido: id, foto: req.file !== undefined });
  res.status(204).end();
});
pedidosRouter.post("/:id/entrega", conductor, subida, async (req, res) => {
  const { id } = parametros.parse(req.params);
  const { hechaEn, ...datos } = esquemaEntrega.parse(req.body);
  await confirmarEntrega(req.usuario, { ...datos, foto: req.file?.buffer, pedidoId: id }, horaConfirmacion(hechaEn));
  registrarEvento("entrega_confirmada", { cuenta: cuentaDe(req.usuario), pedido: id, foto: req.file !== undefined });
  res.status(204).end();
});

pedidosRouter.post("/:id/no-entrega", conductor, subida, async (req, res) => {
  const { id } = parametros.parse(req.params);
  const { hechaEn, ...datos } = esquemaNoEntrega.parse(req.body);
  await registrarNoEntrega(req.usuario, { ...datos, foto: req.file?.buffer, pedidoId: id }, horaConfirmacion(hechaEn));
  registrarEvento("entrega_fallida", { cuenta: cuentaDe(req.usuario), pedido: id, motivo: datos.motivo });
  res.status(204).end();
});

pedidosRouter.post("/:id/devolucion", conductor, async (req, res) => {
  const { id } = parametros.parse(req.params);
  const { hechaEn, recibidoPor } = esquemaDevolucion.parse(req.body);
  await confirmarDevolucion(req.usuario, { pedidoId: id, recibidoPor }, horaConfirmacion(hechaEn));
  registrarEvento("devolucion_confirmada", { cuenta: cuentaDe(req.usuario), pedido: id });
  res.status(204).end();
});

documentar(pedidosRouter, {
  "POST /": esquemaNuevoPedido,
  "POST /cotizacion": esquemaCotizacion,
  "POST /:id/cotizacion-edicion": esquemaEdicion,
  "PATCH /:id": esquemaEdicion,
  "POST /:id/calificacion": esquemaCalificacion,
  "POST /:id/reclamo": esquemaReclamo,
  "POST /:id/factura/pagar": pago,
  "POST /:id/recogida": { esquema: esquemaRecogida, archivo: "foto" },
  "POST /:id/entrega": { esquema: esquemaEntrega, archivo: "foto" },
  "POST /:id/no-entrega": { esquema: esquemaNoEntrega, archivo: "foto" },
  "POST /:id/devolucion": esquemaDevolucion,
});
