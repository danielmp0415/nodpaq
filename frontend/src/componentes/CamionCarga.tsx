import type { Ocupacion } from "../api/tipos";
import { kg, m3 } from "../lib/formato";
import estilos from "./CamionCarga.module.css";

type Segmento = { etiqueta: string; valor: number; clase: string };
type Fila = { titulo: string; capacidad: number; valores: number[]; formato: (n: number) => string };

const AJENAS = [estilos.b, estilos.c];

function segmentos({ ocupacion, valores, capacidad }: { ocupacion: Ocupacion; valores: number[]; capacidad: number }): Segmento[] {
  let ajenas = 0;
  const cargas = ocupacion.cargas.map((c, i) => ({
    etiqueta: c.etiqueta, valor: valores[i] ?? 0, clase: c.etiqueta === "TÚ" ? estilos.tu : AJENAS[ajenas++ % AJENAS.length],
  }));
  const libre = capacidad - cargas.reduce((s, c) => s + c.valor, 0);
  return libre > 0 ? [...cargas, { etiqueta: "LIBRE", valor: libre, clase: estilos.libre }] : cargas;
}

// El camión de Figma (07b): una barra por kg y otra por m³, un segmento por carga y el espacio libre.
export function CamionCarga({ ocupacion }: { ocupacion: Ocupacion }) {
  const filas: Fila[] = [
    { titulo: "KG", capacidad: ocupacion.capacidadPesoKg, valores: ocupacion.cargas.map((c) => c.pesoKg), formato: kg },
    { titulo: "M³", capacidad: ocupacion.capacidadVolumenM3, valores: ocupacion.cargas.map((c) => c.volumenM3), formato: m3 },
  ];
  return (
    <div className={estilos.caja}>
      {filas.map(({ titulo, capacidad, valores, formato }) => (
        <div key={titulo} className={estilos.fila}>
          <span className={estilos.titulo}>{titulo}</span>
          {segmentos({ ocupacion, valores, capacidad }).map((s, i) => (
            <div key={i} className={`${estilos.segmento} ${s.clase}`} style={{ flexGrow: s.valor }}>
              <span className={estilos.etiqueta}>{`${s.etiqueta} ${formato(s.valor)}`}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
