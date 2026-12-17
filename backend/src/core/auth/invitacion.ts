import { randomBytes } from "node:crypto";
import { AppError } from "../../http/errores.js";
import { EstadoUsuario } from "../estados.js";
import { baseUsuario, mapearUnico, verificarEmailLibre } from "./auth.service.js";
import { invitarUsuario } from "./recuperacion.service.js";
import type { UsuarioRef } from "./usuarios.js";

export type Persona = { nombre: string; email: string; telefono?: string | undefined };
export type DatosInvitado = Awaited<ReturnType<typeof baseUsuario>>;
type Creado<T> = { ref: UsuarioRef; organizacion: string; valor: T };

/**
 * Alta hecha por un administrador: comprueba el correo, crea la fila con `crear` (clave aleatoria
 * que nadie conoce) y envía la invitación para que la persona elija su contraseña.
 */
export async function crearInvitado<T>(d: Persona, crear: (datos: DatosInvitado) => Promise<Creado<T>>): Promise<T> {
  await verificarEmailLibre(d.email);
  const datos = await baseUsuario({ nombreUsuario: d.nombre, email: d.email, telefono: d.telefono, password: randomBytes(32).toString("hex") });
  const creado = await crear({ ...datos, estado: EstadoUsuario.INVITADO }).catch(mapearUnico);
  await invitarUsuario(creado.ref, { correo: d.email, organizacion: creado.organizacion });
  return creado.valor;
}

export const yaInvitado = (): AppError => new AppError(409, "Todavía no acepta la invitación: reenvíasela si no le llegó");
