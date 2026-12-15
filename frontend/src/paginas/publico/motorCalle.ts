import {
  anchoCalle, bspline, costos, largoVisible, opacidadCamion, posePieza, puntosControl, trazadoCarril, type Caja, type Medidas, type Muestra,
} from "../../lib/calle";

// Mueve la calle de «Tres pasos» con el scroll. Toca el SVG directamente (atributos y estilos), sin pasar
// por React, para no volver a renderizar la landing en cada cuadro.

type Capas = {
  trazos: SVGPathElement[]; // borde, amarilla, asfalto y máscara: se recortan con el avance
  borde: SVGPathElement; amarilla: SVGPathElement; asfalto: SVGPathElement; rayas: SVGPathElement; mascara: SVGPathElement;
  fondo: SVGRectElement; degradado: SVGLinearGradientElement; sombra: SVGFEDropShadowElement;
  camion: SVGGElement; cabina: SVGGElement; remolque: SVGGElement;
};

const capa = <T extends Element>(svg: SVGSVGElement, nombre: string) => svg.querySelector<T>(`[data-capa="${nombre}"]`) as T;
const relativa = (r: DOMRect, base: DOMRect): Caja => ({ x1: r.left - base.left, x2: r.right - base.left, y1: r.top - base.top, y2: r.bottom - base.top });
const SUAVIDAD = 0.14; // fracción del camino restante que avanza la calle en cada cuadro
const CARRIL = 20.5; // centro del carril derecho, en unidades de una calle de 100 de ancho

/** jsdom y algunos navegadores viejos no miden trazos SVG: sin eso la calle queda quieta. */
export const puedeMedir = (svg: SVGSVGElement) => typeof capa<SVGPathElement>(svg, "asfalto")?.getTotalLength === "function";

export class MotorCalle {
  private readonly capas: Capas;
  private readonly quieto: boolean;
  private readonly observador: ResizeObserver;
  private largo = 0;
  private muestras: Muestra[] = [];
  private tramo = { desde: 0, hasta: 1 };
  private actual = 0;
  private animando = false;
  private escala = 1;
  private unaColumna = false;

  constructor(private readonly seccion: HTMLElement, svg: SVGSVGElement) {
    const [borde, amarilla, asfalto, rayas, mascara] = ["borde", "amarilla", "asfalto", "rayas", "mascara"].map((n) => capa<SVGPathElement>(svg, n));
    this.capas = {
      trazos: [borde, amarilla, asfalto, mascara], borde, amarilla, asfalto, rayas, mascara,
      fondo: capa(svg, "fondo"), degradado: capa(svg, "degradado"), sombra: capa(svg, "sombra"),
      camion: capa(svg, "camion"), cabina: capa(svg, "cabina"), remolque: capa(svg, "remolque"),
    };
    this.quieto = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.observador = new ResizeObserver(() => this.trazar());
    this.observador.observe(seccion);
    addEventListener("scroll", this.avanzar, { passive: true });
    this.trazar();
  }

  destruir() {
    this.observador.disconnect();
    removeEventListener("scroll", this.avanzar);
  }

  private medir(): Medidas {
    const base = this.seccion.getBoundingClientRect(), calle = anchoCalle(innerWidth);
    const titulo = this.seccion.querySelector("h2")?.getBoundingClientRect();
    const fotos = [...this.seccion.querySelectorAll("[data-calle-foto]")].map((e) => relativa(e.getBoundingClientRect(), base));
    const textos = [...this.seccion.querySelectorAll("[data-calle-texto]")].map((e) => relativa(e.getBoundingClientRect(), base));
    // Una columna: la foto queda debajo de su texto (pantallas angostas).
    this.unaColumna = fotos.length > 0 && fotos[0].y1 >= textos[0].y2 - 1;
    const inicio = (titulo ? titulo.bottom - base.top : 0) + 14;
    return { ancho: base.width, alto: base.height, inicio, fotos, textosAbajo: textos.map((t) => t.y2), calle };
  }

  /** Recalcula el trazado (al cargar y cada vez que cambia el tamaño de la sección). */
  trazar() {
    const m = this.medir();
    if (m.fotos.length === 0 || m.alto <= m.inicio) return;
    this.seccion.style.setProperty("--ancho-calle", `${m.calle}px`);
    const d = this.unaColumna ? trazadoCarril(m) : bspline(puntosControl(m));
    for (const t of [...this.capas.trazos, this.capas.rayas]) t.setAttribute("d", d);
    this.capas.fondo.setAttribute("width", String(m.ancho));
    this.capas.fondo.setAttribute("height", String(m.alto));
    this.capas.degradado.setAttribute("y1", String(m.inicio));
    this.capas.degradado.setAttribute("y2", String(m.alto));
    this.pintar(m.calle);
    this.largo = this.capas.asfalto.getTotalLength();
    this.tramo = { desde: m.inicio, hasta: m.alto };
    this.muestras = this.muestrear(m.fotos);
    this.actual = this.objetivo();
    this.dibujar(this.actual);
  }

  /** Grosores en proporción al ancho: margen negro 5 %, línea amarilla 4 %, trazos blancos 4.5 %. */
  private pintar(w: number) {
    const margen = Math.max(1.5, w * 0.05), linea = Math.max(1.5, w * 0.04), { capas } = this;
    capas.borde.setAttribute("stroke-width", String(w));
    capas.amarilla.setAttribute("stroke-width", String(w - 2 * margen));
    capas.asfalto.setAttribute("stroke-width", String(w - 2 * (margen + linea)));
    capas.rayas.setAttribute("stroke-width", String(Math.max(1.5, w * 0.045)));
    capas.rayas.setAttribute("stroke-dasharray", `${Math.round(w * 0.42)} ${Math.round(w * 0.34)}`);
    capas.mascara.setAttribute("stroke-width", String(w + 4));
    capas.sombra.setAttribute("dy", (w * 0.22).toFixed(1));
    capas.sombra.setAttribute("stdDeviation", (w * 0.26).toFixed(1));
    // En una columna la calle es angosta: el camión va 1.5 veces más grande y centrado.
    this.escala = (w / 100) * (this.unaColumna ? 1.5 : 1);
  }

  private muestrear(fotos: readonly Caja[]) {
    const n = 500, { asfalto } = this.capas;
    const puntos = Array.from({ length: n + 1 }, (_, i) => {
      const s = (this.largo * i) / n, q = asfalto.getPointAtLength(s);
      return { x: q.x, y: q.y, s };
    });
    return costos(puntos, this.unaColumna ? [] : fotos);
  }

  /** Hasta dónde debe llegar la calle: la lectura va al 65 % de la pantalla; al subir, retrocede. */
  private objetivo() {
    if (this.largo === 0) return 0;
    if (this.quieto) return this.largo;
    const ancla = innerHeight * 0.65 - this.seccion.getBoundingClientRect().top;
    return largoVisible(this.muestras, (ancla - this.tramo.desde) / (this.tramo.hasta - this.tramo.desde));
  }

  private dibujar(s: number) {
    const oculto = String(this.largo - s);
    for (const t of this.capas.trazos) {
      t.style.strokeDasharray = `${this.largo} ${this.largo}`;
      t.style.strokeDashoffset = oculto;
    }
    this.colocarCamion(s);
  }

  /** Camión articulado: cabina y remolque siguen cada uno la tangente de la calle en su propio punto. */
  private colocarCamion(s: number) {
    const { camion, cabina, remolque, asfalto } = this.capas, k = this.escala;
    const opacidad = this.quieto ? 0 : opacidadCamion({ s, largo: this.largo, escala: k });
    camion.style.display = opacidad > 0 ? "" : "none";
    camion.style.opacity = opacidad.toFixed(3);
    if (opacidad === 0) return;
    const carril = this.unaColumna ? 0 : CARRIL;
    const poner = (el: SVGGElement, en: number) => {
      const t = asfalto.getPointAtLength.bind(asfalto);
      el.setAttribute("transform", posePieza(t(Math.max(0, en - 2)), t(en + 2), { en: t(en), escala: k, carril }));
    };
    const cabinaEn = s - 48 * k; // un tramo de calle por delante: el camión va, no empuja el borde
    poner(cabina, cabinaEn);
    poner(remolque, cabinaEn - 82 * k);
  }

  /** La calle no salta con la rueda del mouse: se desliza hacia su objetivo, cuadro a cuadro. */
  private readonly seguir = () => {
    const meta = this.objetivo();
    this.actual = Math.abs(meta - this.actual) < 0.5 ? meta : this.actual + (meta - this.actual) * SUAVIDAD;
    this.dibujar(this.actual);
    this.animando = this.actual !== meta;
    if (this.animando) requestAnimationFrame(this.seguir);
  };

  readonly avanzar = () => {
    if (this.animando) return;
    this.animando = true;
    requestAnimationFrame(this.seguir);
  };
}
