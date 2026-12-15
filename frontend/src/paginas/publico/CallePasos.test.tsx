import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { useRef } from "react";
import { CallePasos } from "./CallePasos";

// jsdom no mide ni dibuja: se simulan las cajas de la página y un trazo SVG recto de 2000 unidades,
// para que el motor de la calle corra igual que en el navegador.
const CAJAS: Record<string, [number, number, number, number]> = {
  seccion: [0, 1440, 0, 2120], titulo: [400, 1040, 100, 156],
  "foto-0": [649, 1368, 302, 782], "foto-1": [72, 791, 902, 1382], "foto-2": [649, 1368, 1502, 1982],
  "texto-0": [72, 600, 420, 610], "texto-1": [840, 1368, 1040, 1240], "texto-2": [72, 600, 1620, 1810],
};

function simularGeometria(desplazamiento: { y: number }) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [x1, x2, y1, y2] = CAJAS[this.getAttribute("data-prueba") ?? ""] ?? [0, 0, 0, 0];
    return { left: x1, right: x2, top: y1 - desplazamiento.y, bottom: y2 - desplazamiento.y, width: x2 - x1, height: y2 - y1, x: x1, y: y1 } as DOMRect;
  });
  Object.assign(SVGElement.prototype, {
    getTotalLength: () => 2000,
    getPointAtLength: (s: number) => ({ x: 720, y: Math.min(2000, Math.max(0, s)) }),
  });
}

function Pagina({ ancho = 1440 }: { ancho?: number }) {
  const seccion = useRef<HTMLElement>(null);
  const fotoBajoTexto = ancho < 1100; // una columna: la foto queda debajo del texto
  return (
    <section ref={seccion} data-prueba="seccion">
      <CallePasos seccion={seccion} />
      <h2 data-prueba="titulo">Tres pasos</h2>
      {[0, 1, 2].map((i) => (
        <div key={i}>
          <div data-calle-texto data-prueba={fotoBajoTexto ? "texto-0" : `texto-${i}`} />
          <img data-calle-foto data-prueba={fotoBajoTexto ? "foto-1" : `foto-${i}`} alt="" />
        </div>
      ))}
    </section>
  );
}

const capa = (c: HTMLElement, n: string) => c.querySelector<SVGElement>(`[data-capa="${n}"]`)!;

describe("CallePasos", () => {
  const desplazamiento = { y: 0 };
  let observado = 0, desconectado = 0;
  beforeEach(() => {
    desplazamiento.y = 0; observado = 0; desconectado = 0;
    simularGeometria(desplazamiento);
    vi.stubGlobal("ResizeObserver", class { observe() { observado += 1; } disconnect() { desconectado += 1; } });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { cb(0); return 0; });
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("innerHeight", 900);
  });
  afterEach(() => {
    vi.restoreAllMocks(); vi.unstubAllGlobals();
    delete (SVGElement.prototype as unknown as Record<string, unknown>).getTotalLength;
    delete (SVGElement.prototype as unknown as Record<string, unknown>).getPointAtLength;
  });

  it("es decorativa y traza la calle con sus capas proporcionales al ancho", () => {
    const { container } = render(<Pagina />);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    const d = capa(container, "asfalto").getAttribute("d")!;
    expect(d.startsWith("M720 170")).toBe(true);
    expect(capa(container, "rayas").getAttribute("d")).toBe(d);
    expect(capa(container, "borde").getAttribute("stroke-width")).toBe("46");
    expect(Number(capa(container, "asfalto").getAttribute("stroke-width"))).toBeLessThan(Number(capa(container, "amarilla").getAttribute("stroke-width")));
    expect(observado).toBe(1);
  });

  it("avanza al bajar, retrocede al subir y deja de escuchar al desmontarse", () => {
    desplazamiento.y = -1000; // la sección todavía está más abajo de la pantalla
    const { container, unmount } = render(<Pagina />);
    const oculto = () => Number(capa(container, "asfalto").style.strokeDashoffset);
    expect(oculto()).toBe(2000); // antes de llegar a la sección no se ve nada
    desplazamiento.y = 900;
    window.dispatchEvent(new Event("scroll"));
    const tras = oculto();
    expect(tras).toBeLessThan(2000);
    expect(capa(container, "camion").style.display).toBe("");
    desplazamiento.y = -1000;
    window.dispatchEvent(new Event("scroll"));
    expect(oculto()).toBe(2000);
    expect(capa(container, "camion").style.display).toBe("none");
    unmount();
    expect(desconectado).toBe(1);
  });

  it("en una columna baja recta por el borde izquierdo y deja espacio para la calle", () => {
    vi.stubGlobal("innerWidth", 390);
    const { container } = render(<Pagina ancho={390} />);
    expect(capa(container, "asfalto").getAttribute("d")).toBe("M21.5 170 L21.5 2120");
    expect(container.querySelector("section")!.style.getPropertyValue("--ancho-calle")).toBe("27px");
  });

  it("con «reducir movimiento» la calle aparece completa y sin camión", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { container } = render(<Pagina />);
    expect(Number(capa(container, "asfalto").style.strokeDashoffset)).toBe(0);
    expect(capa(container, "camion").style.display).toBe("none");
  });

  it("sin medición de trazos SVG (jsdom puro) se queda quieta, sin errores", () => {
    delete (SVGElement.prototype as unknown as Record<string, unknown>).getTotalLength;
    const { container } = render(<Pagina />);
    expect(capa(container, "asfalto").getAttribute("d")).toBeNull();
    expect(observado).toBe(0);
  });
});
