// Geometría de la calle que recorre los «Tres pasos» de la landing. Funciones puras: el componente
// CallePasos mide el DOM y usa esto para trazar la calle, decidir hasta dónde se ve y mover el camión.

export type Punto = { x: number; y: number };
export type Caja = { x1: number; x2: number; y1: number; y2: number };
export type Medidas = {
  ancho: number; // de la sección
  alto: number;
  inicio: number; // y donde sale la calle, bajo el título
  fotos: readonly Caja[];
  textosAbajo: readonly number[]; // borde inferior del texto de cada paso
  calle: number; // ancho de la calle
};
export type Muestra = { s: number; c: number };

/** Ancho de la calle según la pantalla: ~3.2 % en escritorio (36–60 px) y ~7 % en teléfono (24–34 px). */
export function anchoCalle(pantalla: number): number {
  return pantalla < 768 ? Math.round(Math.min(34, Math.max(24, pantalla * 0.07))) : Math.round(Math.min(60, Math.max(36, pantalla * 0.032)));
}

const centro = (f: Caja) => (f.x1 + f.x2) / 2;
const redondeo = (n: number) => Math.round(n * 10) / 10;

/** Una columna (texto sobre foto): la calle baja recta por el borde izquierdo. */
export function trazadoCarril(m: Pick<Medidas, "alto" | "inicio" | "calle">): string {
  const x = m.calle / 2 + 8;
  return `M${x} ${m.inicio} L${x} ${m.alto}`;
}

/** Punto de la foto más cercano al centro de la página: por ahí entra y sale la calle de la sección. */
const ladoCercano = (f: Caja, ancho: number) => (centro(f) > ancho / 2 ? f.x1 + (f.x2 - f.x1) * 0.22 : f.x2 - (f.x2 - f.x1) * 0.22);

/** Puntos de control del cruce entre la foto i y la siguiente: gancho hacia el espacio libre bajo el texto. */
function cruce(f: Caja, g: Caja, opc: { i: number; cima: number }): Punto[] {
  const lado = opc.i % 2 === 0 ? -1 : 1, ancho = g.x2 - g.x1;
  const enG = (fr: number) => (lado < 0 ? g.x1 + fr * ancho : g.x2 - fr * ancho);
  const hueco = g.y1 - f.y2, medio = (f.y2 + g.y1) / 2;
  return [
    { x: centro(f), y: f.y2 + 10 }, // sale por debajo de la foto
    { x: (centro(f) + enG(0.42)) / 2, y: medio + hueco * 0.42 }, // se mece en el hueco
    { x: enG(0.4), y: f.y2 + opc.cima - 40 }, // sube al espacio libre bajo el texto
    { x: enG(0.02), y: f.y2 + opc.cima - 10 }, // abre la vuelta por fuera
    { x: enG(0.12), y: medio + hueco * 0.45 }, // baja hacia la foto siguiente
    { x: enG(0.24), y: g.y1 + 130 }, // entra por su costado
    { x: centro(g), y: g.y1 + 320 },
  ];
}

/** Polígono de control de todo el recorrido. Las dos curvas quedan en espejo: misma cima relativa. */
export function puntosControl(m: Medidas): Punto[] {
  const { ancho, alto, inicio, fotos } = m;
  const cima = Math.max(-40, ...fotos.slice(0, -1).map((f, i) => m.textosAbajo[i] + m.calle / 2 + 34 - f.y2));
  const primera = fotos[0], ultima = fotos[fotos.length - 1], arriba = { x: ancho / 2, y: inicio }, abajo = { x: ancho / 2, y: alto };
  const pts: Punto[] = [arriba, arriba, arriba];
  pts.push({ x: ancho / 2 + (ladoCercano(primera, ancho) - ancho / 2) * 0.3, y: (inicio + primera.y1) / 2 }, { x: ladoCercano(primera, ancho), y: primera.y1 + 70 });
  fotos.forEach((f, i) => {
    pts.push({ x: centro(f), y: f.y2 - 200 });
    if (i < fotos.length - 1) pts.push(...cruce(f, fotos[i + 1], { i, cima }));
  });
  pts.push({ x: ladoCercano(ultima, ancho), y: ultima.y2 - 70 }, { x: ancho / 2 + (ladoCercano(ultima, ancho) - ancho / 2) * 0.3, y: (ultima.y2 + alto) / 2 });
  pts.push(abajo, abajo, abajo);
  return pts;
}

/** B-spline cúbica uniforme como curvas Bézier: la curvatura cambia de forma continua, sin quiebres. */
export function bspline(pts: readonly Punto[]): string {
  let d = `M${redondeo(pts[0].x)} ${redondeo(pts[0].y)}`;
  for (let i = 0; i + 3 < pts.length; i++) {
    const [, p1, p2, p3] = pts.slice(i, i + 4); // el inicio del tramo es el final del anterior
    const c1 = [(4 * p1.x + 2 * p2.x) / 6, (4 * p1.y + 2 * p2.y) / 6];
    const c2 = [(2 * p1.x + 4 * p2.x) / 6, (2 * p1.y + 4 * p2.y) / 6];
    const fin = [(p1.x + 4 * p2.x + p3.x) / 6, (p1.y + 4 * p2.y + p3.y) / 6];
    d += ` C${[...c1, ...c2, ...fin].map(redondeo).join(" ")}`;
  }
  return d;
}

/**
 * Costo de scroll acumulado a lo largo de la calle: lo horizontal también gasta scroll (35 %) y lo que va
 * escondido detrás de una foto gasta menos (35 %), para no bajar un rato sin ver cambios.
 */
export function costos(puntos: readonly (Punto & { s: number })[], fotos: readonly Caja[]): Muestra[] {
  let c = 0;
  return puntos.map((q, i) => {
    const prev = puntos[Math.max(0, i - 1)];
    const tapado = fotos.some((f) => q.x > f.x1 && q.x < f.x2 && q.y > f.y1 && q.y < f.y2);
    c += (Math.abs(q.y - prev.y) + 0.35 * Math.abs(q.x - prev.x)) * (tapado ? 0.35 : 1);
    return { s: q.s, c };
  });
}

/** Largo de calle visible para un avance p (0–1) de la lectura. */
export function largoVisible(muestras: readonly Muestra[], p: number): number {
  const meta = Math.min(1, Math.max(0, p)) * muestras[muestras.length - 1].c;
  let lo = 0, hi = muestras.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (muestras[m].c < meta) lo = m + 1;
    else hi = m;
  }
  return muestras[lo].s;
}

/** Opacidad del camión según dónde va la calle (no según el sentido del scroll): entra y sale desvaneciéndose. */
export function opacidadCamion(opc: { s: number; largo: number; escala: number }): number {
  const { s, largo, escala } = opc;
  const sube = (s - 176 * escala) / (640 * escala), baja = (largo - 10 * escala - s) / (440 * escala);
  return Math.min(1, Math.max(0, Math.min(sube, baja)));
}

/** Transform SVG de una pieza del camión (cabina o remolque) apoyada en la calle, en su carril. */
export function posePieza(a: Punto, b: Punto, opc: { en: Punto; escala: number; carril: number }): string {
  const ang = Math.atan2(b.y - a.y, b.x - a.x), off = opc.carril * opc.escala;
  const x = redondeo(opc.en.x - Math.sin(ang) * off), y = redondeo(opc.en.y + Math.cos(ang) * off);
  return `translate(${x} ${y}) rotate(${redondeo((ang * 180) / Math.PI)}) scale(${opc.escala.toFixed(3)})`;
}
