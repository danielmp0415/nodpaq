const LARGO = "La contraseña debe tener al menos 8 caracteres";

/** Errores de la contraseña por campo (vacío si está bien). */
export function erroresClave(password: string, confirmar: string): { password?: string; confirmar?: string } {
  if (password.length < 8) return { password: LARGO };
  if (password.length > 72) return { password: "La contraseña no puede superar los 72 caracteres" };
  return password === confirmar ? {} : { confirmar: "Las contraseñas no coinciden" };
}

// Lanza el mensaje de validación para que `useEnvio` lo muestre sin llamar a la API.
export function validarPassword(password: string, confirmar: string) {
  const e = erroresClave(password, confirmar);
  const mensaje = e.password ?? e.confirmar;
  if (mensaje) throw new Error(mensaje);
}
