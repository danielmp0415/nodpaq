import { Router, type Response } from "express";
import { z } from "zod";
import { borrarCookie, leerCookie, ponerCookie } from "../../http/cookies.js";
import { registrarActividad } from "./actividad.js";
import { AppError } from "../../http/errores.js";
import { limitar } from "../../http/limite.js";
import { cuentaDe, registrarEvento, registrarSeguridad } from "../../lib/registro.js";
import { email, telefono } from "../../http/validacion.js";
import { completarLogin, iniciarSesion, registrarEmpresa, registrarTransportista, type Resultado } from "./auth.service.js";
import { enviarCodigo, verificarCodigo } from "./dos-pasos.service.js";
import { recuperarClave, restablecerClave } from "./recuperacion.service.js";
import { refDeDesafio, sesionDeToken } from "./sesion.js";
import { documentar } from "../../http/docs.js";

const usuario = {
  nombreUsuario: z.string().min(1).max(100),
  telefono,
  email,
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
// `email` admite también el nombre de usuario.
const login = z.object({ email: z.string().min(1).max(50).transform((e) => e.toLowerCase()), password: z.string().min(1).max(72) });

const recuperacion = z.object({ email: usuario.email });
const restablecimiento = z.object({ token: z.string().min(1).max(200), password: usuario.password });

export const authRouter = Router();

// Por IP, además de los topes por cuenta (5 claves erróneas por correo, 3 códigos 2FA por ventana):
// frena registros en masa, probar claves con muchos correos y usar «recuperar» para llenar buzones ajenos.
const MIN = 60_000;
const registros = limitar({ nombre: "registro", max: 10, ventanaMs: 60 * MIN, mensaje: "Demasiados registros desde tu red; intenta en una hora" });
const logins = limitar({ nombre: "login", max: 100, ventanaMs: 15 * MIN, mensaje: "Demasiados intentos de inicio de sesión; espera 15 minutos" });
const recuperaciones = limitar({ nombre: "recuperar", max: 5, ventanaMs: 15 * MIN, mensaje: "Demasiadas solicitudes; espera 15 minutos" });
// Misma normalización que el esquema: «A@x.do » y «a@x.do» son la misma cuenta y comparten el tope.
const correoDelCuerpo = (req: { body?: { email?: unknown } }) => email.safeParse(req.body?.email).data ?? "";
const recuperacionesPorCorreo = limitar({ nombre: "recuperar-correo", max: 3, ventanaMs: 15 * MIN, mensaje: "Ya te enviamos varios enlaces; revisa tu correo o espera 15 minutos", clave: correoDelCuerpo });

// La sesión va en la cookie; el JSON solo dice el rol.
function enviarSesion(res: Response, { token, rol }: Resultado): void {
  ponerCookie(res, "sesion", token);
  res.json({ rol });
}

authRouter.post("/registro/empresa", registros, async (req, res) => {
  enviarSesion(res.status(201), await registrarEmpresa(empresa.parse(req.body)));
});
authRouter.post("/registro/transportista", registros, async (req, res) => {
  enviarSesion(res.status(201), await registrarTransportista(transportista.parse(req.body)));
});
authRouter.post("/login", logins, async (req, res) => {
  const { email, password } = login.parse(req.body);
  const r = await iniciarSesion(email, password, { dispositivo: leerCookie(req, "dispositivo"), agente: req.get("user-agent") });
  if (!("token" in r)) return void res.json(r);
  await registrarActividad(sesionDeToken(r.token)!, "LOGIN", req.get("user-agent")); // recién firmado: siempre válido
  enviarSesion(res, r);
});
// Sin requireAuth: también borra la cookie de un token vencido. No toca versionSesion: los otros dispositivos siguen dentro.
authRouter.post("/logout", (req, res) => {
  const token = leerCookie(req, "sesion");
  registrarEvento("sesion_cerrada", { cuenta: cuentaDe(token ? sesionDeToken(token) : null) });
  borrarCookie(res, "sesion");
  res.status(204).end();
});

const desafio = z.string().min(1).max(1000).transform((d) => {
  const ref = refDeDesafio(d);
  if (!ref) throw new AppError(401, "Código inválido o vencido");
  return ref;
});
const reenvio = z.object({ desafio });
const verificacion = z.object({ desafio, codigo: z.string().regex(/^\d{6}$/), recordar: z.boolean().optional() });

authRouter.post("/verificar-codigo", async (req, res) => {
  const { desafio: ref, codigo, recordar } = verificacion.parse(req.body);
  if (!(await verificarCodigo(ref, codigo))) {
    registrarSeguridad("codigo_2fa_fallido", { cuenta: cuentaDe(ref) });
    await registrarActividad(ref, "LOGIN_FALLIDO", req.get("user-agent"));
    throw new AppError(401, "Código inválido o vencido");
  }
  const { dispositivo, ...sesion } = await completarLogin(ref, recordar ?? false);
  if (dispositivo) ponerCookie(res, "dispositivo", dispositivo);
  await registrarActividad(ref, "LOGIN", req.get("user-agent"));
  enviarSesion(res, sesion);
});
authRouter.post("/reenviar-codigo", async (req, res) => {
  await enviarCodigo(reenvio.parse(req.body).desafio);
  res.status(204).end();
});
authRouter.post("/recuperar", recuperaciones, recuperacionesPorCorreo, async (req, res) => {
  await recuperarClave(recuperacion.parse(req.body).email);
  res.status(204).end();
});
authRouter.post("/restablecer", async (req, res) => {
  const ref = await restablecerClave(restablecimiento.parse(req.body));
  await registrarActividad(ref, "CLAVE_CAMBIADA", req.get("user-agent"));
  res.status(204).end();
});

documentar(authRouter, {
  "POST /registro/empresa": empresa,
  "POST /registro/transportista": transportista,
  "POST /login": login,
  "POST /verificar-codigo": verificacion,
  "POST /reenviar-codigo": reenvio,
  "POST /recuperar": recuperacion,
  "POST /restablecer": restablecimiento,
});
