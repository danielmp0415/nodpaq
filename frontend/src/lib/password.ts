// Lanza el mensaje de validación para que `useEnvio` lo muestre sin llamar a la API.
export function validarPassword(password: string, confirmar: string) {
  if (password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres");
  if (password.length > 72) throw new Error("La contraseña no puede superar los 72 caracteres");
  if (password !== confirmar) throw new Error("Las contraseñas no coinciden");
}
