import { Router } from "express";
import { z } from "zod";
import { iniciarSesion, registrarEmpresa, registrarTransportista } from "./auth.service.js";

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
const login = z.object({ email: z.string().min(1).transform((e) => e.toLowerCase()), password: z.string().min(1).max(72) });

export const authRouter = Router();

authRouter.post("/registro/empresa", async (req, res) => {
  res.status(201).json(await registrarEmpresa(empresa.parse(req.body)));
});
authRouter.post("/registro/transportista", async (req, res) => {
  res.status(201).json(await registrarTransportista(transportista.parse(req.body)));
});
authRouter.post("/login", async (req, res) => {
  const { email, password } = login.parse(req.body);
  res.json(await iniciarSesion(email, password));
});
