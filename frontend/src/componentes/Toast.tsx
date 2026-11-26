import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import estilos from "./Toast.module.css";

const Contexto = createContext<((mensaje: string) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [mensaje, setMensaje] = useState<string | null>(null);
  const mostrar = useCallback((m: string) => setMensaje(m), []);

  useEffect(() => {
    if (mensaje === null) return;
    const t = setTimeout(() => setMensaje(null), 3000);
    return () => clearTimeout(t);
  }, [mensaje]);

  return (
    <Contexto.Provider value={mostrar}>
      {children}
      {mensaje !== null && <div role="status" className={estilos.toast}>{mensaje}</div>}
    </Contexto.Provider>
  );
}

export function useToast(): (mensaje: string) => void {
  const f = useContext(Contexto);
  if (!f) throw new Error("useToast requiere ToastProvider");
  return f;
}
