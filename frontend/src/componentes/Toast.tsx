import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import estilos from "./Toast.module.css";

export type Tono = "exito" | "error" | "info";
type Mostrar = (mensaje: string, tono?: Tono) => void;
type Mensaje = { texto: string; tono: Tono; n: number; saliendo: boolean };

const Contexto = createContext<Mostrar | null>(null);

export const DURACION_MS = 4000;
const SALIDA_MS = 250;
const ICONOS = { exito: CircleCheck, error: CircleAlert, info: Info } as const;

// El aviso sube desde abajo, se queda unos segundos y se va bajando; uno nuevo reemplaza al anterior.
function useMensaje() {
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const mostrar = useCallback<Mostrar>((texto, tono = "exito") => setMensaje((a) => ({ texto, tono, n: (a?.n ?? 0) + 1, saliendo: false })), []);
  const n = mensaje?.n;
  useEffect(() => {
    if (n === undefined) return;
    const irse = setTimeout(() => setMensaje((m) => m && { ...m, saliendo: true }), DURACION_MS - SALIDA_MS);
    const quitar = setTimeout(() => setMensaje(null), DURACION_MS);
    return () => { clearTimeout(irse); clearTimeout(quitar); };
  }, [n]);
  return { mensaje, mostrar };
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { mensaje, mostrar } = useMensaje();
  const Icono = mensaje && ICONOS[mensaje.tono];
  return (
    <Contexto.Provider value={mostrar}>
      {children}
      <div role="status">
        {mensaje && Icono && (
          <div key={mensaje.n} className={`${estilos.toast} ${estilos[mensaje.tono]} ${mensaje.saliendo ? estilos.saliendo : ""}`}>
            <Icono className={estilos.icono} size={20} strokeWidth={2} aria-hidden="true" />
            <span>{mensaje.texto}</span>
          </div>
        )}
      </div>
    </Contexto.Provider>
  );
}

export function useToast(): Mostrar {
  const f = useContext(Contexto);
  if (!f) throw new Error("useToast requiere ToastProvider");
  return f;
}
