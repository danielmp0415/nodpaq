import { describe, expect, it } from "vitest";
import { anchoCalle, bspline, costos, largoVisible, opacidadCamion, posePieza, puntosControl, trazadoCarril, type Medidas } from "./calle";

// Landing de 1440 px: fotos alternadas derecha, izquierda, derecha (en espejo respecto al centro).
const MEDIDAS: Medidas = {
  ancho: 1440, alto: 2120, inicio: 170, calle: 46,
  fotos: [
    { x1: 649, x2: 1368, y1: 302, y2: 782 },
    { x1: 72, x2: 791, y1: 902, y2: 1382 },
    { x1: 649, x2: 1368, y1: 1502, y2: 1982 },
  ],
  textosAbajo: [610, 1240, 1810],
};

describe("anchoCalle", () => {
  it("crece con la pantalla y se queda en sus topes", () => {
    expect(anchoCalle(1440)).toBe(46);
    expect(anchoCalle(3000)).toBe(60);
    expect(anchoCalle(800)).toBe(36);
    expect(anchoCalle(390)).toBe(27);
    expect(anchoCalle(300)).toBe(24);
    expect(anchoCalle(700)).toBe(34);
  });
});

describe("trazado", () => {
  it("en una columna baja recto por el borde izquierdo", () => {
    expect(trazadoCarril({ alto: 900, inicio: 100, calle: 26 })).toBe("M21 100 L21 900");
  });

  it("los dos cruces entre fotos son espejo uno del otro", () => {
    const pts = puntosControl(MEDIDAS);
    const primero = pts.slice(6, 13), segundo = pts.slice(14, 21), dy = 600;
    segundo.forEach((q, i) => {
      expect(q.x).toBeCloseTo(MEDIDAS.ancho - primero[i].x, 6);
      expect(q.y).toBeCloseTo(primero[i].y + dy, 6);
    });
  });

  it("la cima de cada gancho queda bajo el texto, nunca encima", () => {
    const pts = puntosControl(MEDIDAS);
    expect(pts[8].y).toBeGreaterThan(MEDIDAS.textosAbajo[0] + MEDIDAS.calle / 2);
    expect(pts[16].y).toBeGreaterThan(MEDIDAS.textosAbajo[1] + MEDIDAS.calle / 2);
  });

  it("empieza bajo el título, al centro, y termina al centro del borde inferior", () => {
    const pts = puntosControl(MEDIDAS);
    expect(pts[0]).toEqual({ x: 720, y: 170 });
    expect(pts.at(-1)).toEqual({ x: 720, y: 2120 });
  });

  it("convierte la B-spline en un tramo Bézier por cada grupo de cuatro puntos", () => {
    const d = bspline([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 60, y: 60 }, { x: 60, y: 60 }, { x: 60, y: 60 }]);
    expect(d.startsWith("M0 0")).toBe(true);
    expect(d.match(/C/g)).toHaveLength(3);
    expect(d.endsWith("60 60")).toBe(true);
  });
});

describe("avance con el scroll", () => {
  const recta = [0, 1, 2, 3, 4].map((i) => ({ x: 0, y: i * 100, s: i * 100 }));

  it("el costo crece con lo recorrido y lo escondido detrás de una foto cuesta menos", () => {
    const libre = costos(recta, []), tapado = costos(recta, [{ x1: -10, x2: 10, y1: 150, y2: 450 }]);
    expect(libre.map((m) => m.c)).toEqual([0, 100, 200, 300, 400]);
    expect(tapado.at(-1)!.c).toBeCloseTo(100 + 0.35 * 300, 6);
  });

  it("lo horizontal también gasta scroll, pero menos", () => {
    const lado = costos([{ x: 0, y: 0, s: 0 }, { x: 100, y: 0, s: 100 }], []);
    expect(lado[1].c).toBeCloseTo(35, 6);
  });

  it("el largo visible sigue al avance y no se sale de la calle", () => {
    const muestras = costos(recta, []);
    expect(largoVisible(muestras, 0)).toBe(0);
    expect(largoVisible(muestras, 0.5)).toBe(200);
    expect(largoVisible(muestras, 2)).toBe(400);
    expect(largoVisible(muestras, -1)).toBe(0);
  });
});

describe("camión", () => {
  it("entra y sale desvaneciéndose, igual en los dos extremos", () => {
    const largo = 3000;
    expect(opacidadCamion({ s: 100, largo, escala: 1 })).toBe(0);
    expect(opacidadCamion({ s: 176 + 320, largo, escala: 1 })).toBeCloseTo(0.5, 6);
    expect(opacidadCamion({ s: 1500, largo, escala: 1 })).toBe(1);
    expect(opacidadCamion({ s: largo - 10 - 220, largo, escala: 1 })).toBeCloseTo(0.5, 6);
    expect(opacidadCamion({ s: largo, largo, escala: 1 })).toBe(0);
  });

  it("va en el carril derecho, orientado como la calle", () => {
    // Calle hacia la derecha: el carril derecho queda abajo (y crece hacia abajo en pantalla).
    expect(posePieza({ x: 0, y: 0 }, { x: 10, y: 0 }, { en: { x: 5, y: 0 }, escala: 0.5, carril: 20 })).toBe("translate(5 10) rotate(0) scale(0.500)");
    // Calle hacia abajo: el carril derecho queda a la izquierda.
    expect(posePieza({ x: 0, y: 0 }, { x: 0, y: 10 }, { en: { x: 0, y: 5 }, escala: 1, carril: 20 })).toBe("translate(-20 5) rotate(90) scale(1.000)");
  });
});
