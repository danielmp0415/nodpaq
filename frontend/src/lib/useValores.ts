import { useState, type ChangeEvent } from "react";

// Estado de un formulario de texto: `enlazar("campo")` da value y onChange para un <input> o <select>.
export function useValores<T extends Record<string, string>>(inicial: T) {
  const [valores, setValores] = useState(inicial);
  const enlazar = (k: keyof T) => ({
    value: valores[k],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValores((v) => ({ ...v, [k]: e.target.value })),
  });
  return { valores, setValores, enlazar };
}
