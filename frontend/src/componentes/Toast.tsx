import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import estilos from "./Toast.module.css";

const Contexto = createContext<((mensaje: string) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [mensaje, setMensaje] = useState<{ texto: string; n: number } | null>(null);
  const mostrar = useCallback((texto: string) => setMensaje((a) => ({ texto, n: (a?.n ?? 0) + 1 })), []);

  useEffect(() => {
    if (mensaje === null) return;
    const t = setTimeout(() => setMensaje(null), 3000);
    return () => clearTimeout(t);
  }, [mensaje]);

  return (
    <Contexto.Provider value={mostrar}>
      {children}
      <div role="status">{mensaje && <div className={estilos.toast}>{mensaje.texto}</div>}</div>
    </Contexto.Provider>
  );
}

export function useToast(): (mensaje: string) => void {
  const f = useContext(Contexto);
  if (!f) throw new Error("useToast requiere ToastProvider");
  return f;
}
