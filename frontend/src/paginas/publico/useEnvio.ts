import { useState, type FormEvent } from "react";
import { mensajeDeError } from "../../api/cliente";

// Envío de formulario: `accion` puede lanzar (validación o API) y el mensaje queda en `error`.
export function useEnvio(accion: () => Promise<void>, alFallar?: () => void) {
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setCargando(true);
    accion()
      .catch((err: unknown) => {
        setError(mensajeDeError(err));
        alFallar?.();
      })
      .finally(() => setCargando(false));
  };
  return { error, cargando, enviar };
}
