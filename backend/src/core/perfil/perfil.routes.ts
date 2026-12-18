import { Router } from "express";
import multer from "multer";
import { MAX_BYTES_FOTO } from "../../lib/archivos.js";
import { z } from "zod";
import { texto, digitos } from "../../http/validacion.js";
import { cambiarDosPasos } from "../auth/dos-pasos.service.js";
import { actividadDe, registrarActividad } from "../auth/actividad.js";
import { requireAuth } from "../../http/autenticacion.js";
import { ponerCookie } from "../../http/cookies.js";
import { AppError } from "../../http/errores.js";
import { cuentaDe, registrarEvento } from "../../lib/registro.js";
import { logoDe, quitarLogo, subirLogo } from "./logo.js";
import { actualizarPerfil, cambiarPassword, cerrarOtrasSesiones, guardarCuentaBancaria, obtenerPerfil } from "./perfil.service.js";
import { documentar } from "../../http/docs.js";

export const perfilRouter = Router();
perfilRouter.use(requireAuth());

const conClave = z.object({ password: z.string().min(1).max(72) }).strict();
const dosPasos = z.object({ activo: z.boolean(), password: z.string().min(1).max(72) });
const password = z.object({ actual: z.string().min(1).max(72), nueva: z.string().min(8).max(72) }).strict();
const usuario = { nombre: texto(100).optional(), telefono: texto(15).optional() };
const orgCliente = z.object({ contacto: texto(100), correo: z.email().max(120) }).partial().strict();
const orgTransportista = z.object({ contacto: texto(100), correo: z.email().max(120), provincia: texto(80), direccion: texto(200) }).partial().strict();

const cuentaBancaria = z.object({
  banco: texto(60),
  tipo: z.enum(["AHORROS", "CORRIENTE"]),
  numero: digitos(/^\d{6,20}$/, "Número de cuenta inválido"),
  titular: texto(100),
  password: z.string().min(1).max(72),
}).strict();

const cuerpoPerfil = (rol: string) => {
  const organizacion = rol === "ADMIN_CLIENTE" ? orgCliente : orgTransportista;
  return z.object({ ...usuario, organizacion: organizacion.optional() }).strict();
};

perfilRouter.get("/", async (req, res) => {
  res.json(await obtenerPerfil(req.usuario));
});

perfilRouter.patch("/", async (req, res) => {
  const { rol } = req.usuario;
  const admin = rol === "ADMIN_CLIENTE" || rol === "ADMIN_TRANSPORTISTA";
  const enviaOrg = typeof req.body === "object" && req.body !== null && "organizacion" in req.body;
  if (!admin && enviaOrg) throw new AppError(403, "No autorizado");
  res.json(await actualizarPerfil(req.usuario, cuerpoPerfil(rol).parse(req.body)));
});

perfilRouter.patch("/password", async (req, res) => {
  ponerCookie(res, "sesion", await cambiarPassword(req.usuario, password.parse(req.body)));
  registrarEvento("clave_cambiada", { cuenta: cuentaDe(req.usuario) });
  await registrarActividad(req.usuario, "CLAVE_CAMBIADA", req.get("user-agent"));
  res.status(204).end();
});

perfilRouter.patch("/dos-pasos", async (req, res) => {
  const d = dosPasos.parse(req.body);
  await cambiarDosPasos(req.usuario, d);
  registrarEvento("dos_pasos_cambiado", { cuenta: cuentaDe(req.usuario), activo: d.activo });
  await registrarActividad(req.usuario, d.activo ? "DOS_PASOS_ACTIVADO" : "DOS_PASOS_DESACTIVADO", req.get("user-agent"));
  res.status(204).end();
});

perfilRouter.get("/actividad", async (req, res) => {
  res.json(await actividadDe(req.usuario));
});

// Los demás dispositivos quedan fuera (también los recordados para el 2FA); este sigue con la cookie renovada.
// Pide la contraseña, como los demás cambios de seguridad: con un token robado no se echa al dueño.
perfilRouter.post("/sesiones/cerrar-otras", async (req, res) => {
  ponerCookie(res, "sesion", await cerrarOtrasSesiones(req.usuario, conClave.parse(req.body).password));
  registrarEvento("sesiones_cerradas", { cuenta: cuentaDe(req.usuario) });
  await registrarActividad(req.usuario, "SESIONES_CERRADAS", req.get("user-agent"));
  res.status(204).end();
});

perfilRouter.put("/cuenta-bancaria", requireAuth("ADMIN_TRANSPORTISTA"), async (req, res) => {
  const perfil = await guardarCuentaBancaria(req.usuario, cuentaBancaria.parse(req.body));
  registrarEvento("cuenta_bancaria_cambiada", { cuenta: cuentaDe(req.usuario) });
  res.json(perfil);
});

// El tope de multer es el de las fotos (su error habla de 10 MB); el de 1 MB lo pone subirLogo, con su propio mensaje.
const subidaLogo = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES_FOTO, files: 1, fields: 0 } }).single("logo");
const empresaDe = (u: { clienteId: number | null }) => u.clienteId ?? -1;

perfilRouter.put("/logo", requireAuth("ADMIN_CLIENTE"), subidaLogo, async (req, res) => {
  await subirLogo(empresaDe(req.usuario), req.file?.buffer);
  registrarEvento("logo_cambiado", { cuenta: cuentaDe(req.usuario) });
  res.status(204).end();
});

perfilRouter.delete("/logo", requireAuth("ADMIN_CLIENTE"), async (req, res) => {
  await quitarLogo(empresaDe(req.usuario));
  res.status(204).end();
});

perfilRouter.get("/logo", requireAuth("ADMIN_CLIENTE", "CLIENTE"), async (req, res, next) => {
  const logo = await logoDe(empresaDe(req.usuario));
  // Sin logo es lo normal, no un error: 204 para que el navegador no lo marque en la consola en cada pantalla.
  if (!logo) return void res.status(204).end();
  res.sendFile(logo.ruta, { headers: { "Content-Type": logo.tipo, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache" } }, (e?: Error & { status?: number }) => {
    if (e) next(e.status === 404 ? new AppError(404, "La empresa no tiene logo") : e);
  });
});

documentar(perfilRouter, {
  "PATCH /": cuerpoPerfil("ADMIN_CLIENTE").or(cuerpoPerfil("ADMIN_TRANSPORTISTA")),
  "PATCH /password": password,
  "PATCH /dos-pasos": dosPasos,
  "POST /sesiones/cerrar-otras": conClave,
  "PUT /cuenta-bancaria": cuentaBancaria,
  "PUT /logo": { archivo: "logo" },
});
