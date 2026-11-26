import { useCallback, useEffect, useState } from "react";

type Estado<T> = { datos: T | null; error: string | null; cargando: boolean };

export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[]) {
  const [estado, setEstado] = useState<Estado<T>>({ datos: null, error: null, cargando: true });
  const [version, setVersion] = useState(0);
  const recargar = useCallback(() => {
    setEstado((e) => ({ ...e, cargando: true }));
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    let vigente = true;
    cargar().then(
      (datos) => vigente && setEstado({ datos, error: null, cargando: false }),
      (e: unknown) => vigente && setEstado({ datos: null, error: e instanceof Error ? e.message : "Error inesperado", cargando: false }),
    );
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- las deps las define quien llama
  }, [...deps, version]);

  return { ...estado, recargar };
}
