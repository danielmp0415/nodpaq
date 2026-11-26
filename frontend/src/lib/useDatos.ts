import { useCallback, useEffect, useState } from "react";

type Estado<T> = { clave: string; datos: T | null; error: string | null };

export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[]) {
  const [estado, setEstado] = useState<Estado<T>>({ clave: "", datos: null, error: null });
  const [version, setVersion] = useState(0);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);
  // shortcut: deps se comparan serializadas (JSON), deben ser valores simples
  const clave = JSON.stringify([...deps, version]);

  useEffect(() => {
    let vigente = true;
    cargar().then(
      (datos) => vigente && setEstado({ clave, datos, error: null }),
      (e: unknown) => vigente && setEstado({ clave, datos: null, error: e instanceof Error ? e.message : "Error inesperado" }),
    );
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la clave resume las deps que define quien llama
  }, [clave]);

  // Un resultado de otra clave es viejo: se oculta y se muestra "cargando".
  const vigente = estado.clave === clave;
  return { datos: vigente ? estado.datos : null, error: vigente ? estado.error : null, cargando: !vigente, recargar };
}
