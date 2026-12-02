import { email, telefono, texto } from "../../http/validacion.js";

/** Datos de la persona que un administrador invita. */
export const invitado = { nombre: texto(100), email, telefono };
