import { Router } from "express";
import { z } from "zod";
import { AppError } from "../../http/errores.js";
import { completarLogin, iniciarSesion, registrarEmpresa, registrarTransportista } from "./auth.service.js";
import { enviarCodigo, verificarCodigo } from "./dos-pasos.service.js";
import { recuperarClave, restablecerClave } from "./recuperacion.service.js";
import { refDeDesafio } from "./sesion.js";

const usuario = {
  nombreUsuario: z.string().min(1).max(100),
  telefono: z.string().max(15).optional(),
  email: z.email().max(50).transform((e) => e.toLowerCase()), // columna usuario_* es VarChar(50)
  password: z.string().min(8).max(72), // bcrypt ignora lo que pase de 72 bytes
};
const organizacion = {
  razonSocial: z.string().min(1).max(150),
  rnc: z.string().min(1).max(11),
  contacto: z.string().min(1).max(100),
  correoEmpresa: z.email().max(120),
  aceptaTerminos: z.literal(true), // sin aceptar los términos no se crea la cuenta
};
const empresa = z.object({
  ...organizacion,
  ...usuario,
  nombreComercial: z.string().max(150).optional(),
  sucursal: z.object({
    nombre: z.string().min(1).max(100),
    provincia: z.string().min(1).max(80),
    municipio: z.string().max(80).optional(),
    direccion: z.string().min(1).max(200),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  }),
});
const transportista = z.object({
  ...organizacion,
  ...usuario,
  provincia: z.string().min(1).max(80),
  direccion: z.string().min(1).max(200),
});
const login = z.object({ email: z.string().min(1).max(50).transform((e) => e.toLowerCase()), password: z.string().min(1).max(72), dispositivo: z.string().max(128).optional() });

export const authRouter = Router();

authRouter.post("/registro/empresa", async (req, res) => {
  res.status(201).json(await registrarEmpresa(empresa.parse(req.body)));
});
authRouter.post("/registro/transportista", async (req, res) => {
  res.status(201).json(await registrarTransportista(transportista.parse(req.body)));
});
authRouter.post("/login", async (req, res) => {
  const { email, password, dispositivo } = login.parse(req.body);
  res.json(await iniciarSesion(email, password, dispositivo));
});

const desafio = z.string().min(1).max(1000).transform((d) => {
  const ref = refDeDesafio(d);
  if (!ref) throw new AppError(401, "Código inválido o vencido");
  return ref;
});
const verificacion = z.object({ desafio, codigo: z.string().regex(/^\d{6}$/), recordar: z.boolean().optional() });

authRouter.post("/verificar-codigo", async (req, res) => {
  const { desafio: ref, codigo, recordar } = verificacion.parse(req.body);
  if (!(await verificarCodigo(ref, codigo))) throw new AppError(401, "Código inválido o vencido");
  res.json(await completarLogin(ref, recordar ?? false));
});
authRouter.post("/reenviar-codigo", async (req, res) => {
  await enviarCodigo(z.object({ desafio }).parse(req.body).desafio);
  res.status(204).end();
});
authRouter.post("/recuperar", async (req, res) => {
  await recuperarClave(z.object({ email: usuario.email }).parse(req.body).email);
  res.status(204).end();
});
authRouter.post("/restablecer", async (req, res) => {
  await restablecerClave(z.object({ token: z.string().min(1).max(200), password: usuario.password }).parse(req.body));
  res.status(204).end();
});
