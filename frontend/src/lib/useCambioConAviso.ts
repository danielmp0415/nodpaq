import { mensajeDeError } from "../api/cliente";
import { useToast } from "../componentes/Toast";

/** Aplica un cambio rápido de una fila (p. ej. activar): avisa el resultado y recarga; si falla, avisa el motivo. */
export function useCambioConAviso(recargar: () => void) {
  const toast = useToast();
  return (cambio: Promise<unknown>, mensaje: string) => {
    cambio.then(() => {
      toast(mensaje);
      recargar();
    }, (e: unknown) => toast(mensajeDeError(e)));
  };
}
