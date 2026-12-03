import { useEffect, useMemo, useState } from "react";
import type { ZxcvbnFactory } from "@zxcvbn-ts/core";

type Fuerza = { puntaje: 0 | 1 | 2 | 3 | 4; aviso: string | null; sugerencia: string | null };

let motor: Promise<ZxcvbnFactory> | null = null;

// zxcvbn y sus diccionarios pesan ~1 MB: se descargan aparte la primera vez que alguien escribe una clave.
function cargar(): Promise<ZxcvbnFactory> {
  motor ??= Promise.all([import("@zxcvbn-ts/core"), import("@zxcvbn-ts/language-common"), import("@zxcvbn-ts/language-es-es")]).then(
    ([core, comun, es]) =>
      new core.ZxcvbnFactory({
        translations: es.translations,
        graphs: comun.adjacencyGraphs,
        dictionary: { ...comun.dictionary, ...es.dictionary },
      }),
  );
  return motor;
}

/**
 * Fuerza de la clave mientras se escribe; null si está vacía o el motor aún no cargó.
 * `datos` (nombre, correo, empresa) cuentan como palabras fáciles de adivinar.
 */
export function useFuerzaClave(clave: string, datos: (string | undefined)[]): Fuerza | null {
  const [zxcvbn, setZxcvbn] = useState<ZxcvbnFactory | null>(null);
  const hayClave = clave !== "";
  useEffect(() => {
    if (hayClave) cargar().then(setZxcvbn, () => {}); // sin medidor si no cargó; la clave se valida igual
  }, [hayClave]);
  const palabras = datos.filter((d): d is string => Boolean(d));
  const clavePalabras = palabras.join("\n");
  return useMemo(() => {
    if (!zxcvbn || !clave) return null;
    const r = zxcvbn.check(clave, clavePalabras.split("\n"));
    return { puntaje: r.score, aviso: r.feedback.warning, sugerencia: r.feedback.suggestions[0] ?? null };
  }, [zxcvbn, clave, clavePalabras]);
}
