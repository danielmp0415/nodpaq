import { useCallback, useEffect, useState } from "react";

// `ultimos`: el último resultado bueno, de cualquier clave; sobrevive a cambios de deps y a errores.
type Estado<T> = { clave: string; version: number; datos: T | null; error: string | null; ultimos: T | null };

export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[]) {
  const [estado, setEstado] = useState<Estado<T>>({ clave: "", version: 0, datos: null, error: null, ultimos: null });
  const [version, setVersion] = useState(0);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);
  // shortcut: deps se comparan serializadas (JSON), deben ser valores simples
  const clave = JSON.stringify(deps);

  useEffect(() => {
    let vigente = true;
    cargar().then(
      (datos) => vigente && setEstado({ clave, version, datos, error: null, ultimos: datos }),
      (e: unknown) => vigente && setEstado((s) => ({ clave, version, datos: null, error: e instanceof Error ? e.message : "Error inesperado", ultimos: s.ultimos })),
    );
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la clave resume las deps que define quien llama
  }, [clave, version]);

  // Otra clave (deps) es un resultado viejo: se oculta. Solo otra versión (recargar) conserva lo anterior.
  const mismaClave = estado.clave === clave;
  return {
    datos: mismaClave ? estado.datos : null,
    error: mismaClave ? estado.error : null,
    cargando: !mismaClave || estado.version !== version,
    /** Lo último que cargó bien, aunque sea de otras deps: para no vaciar la página mientras llega lo nuevo. */
    ultimos: estado.ultimos,
    recargar,
  };
}
