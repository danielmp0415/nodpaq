import { createRequire } from "node:module";
import PDFDocument from "pdfkit";
import { fechaLocal, parsearFecha } from "../../lib/fechas.js";
import { TRAZOS_LOGO } from "../../lib/logo.js";
import { horaLocal, pad4 } from "../../notificaciones/notificaciones.service.js";
import type { FacturaDTO } from "./pedidos.factura.js";

// La factura que el cliente ve en la app (frontend/src/paginas/empresa/Factura.tsx), en PDF para adjuntarla al
// correo de entrega. Mismos textos, colores y medidas: las coordenadas van en px de CSS y se escalan a puntos.
// Solo pedidos entregados: no lleva la variante del cargo por cancelación.

const fuente = (archivo: string) => createRequire(import.meta.url).resolve(`@fontsource/${archivo}-normal.woff`);
const FUENTES = {
  normal: fuente("archivo/files/archivo-latin-400"), negrita: fuente("archivo/files/archivo-latin-700"),
  mono: fuente("jetbrains-mono/files/jetbrains-mono-latin-500"), monoNegrita: fuente("jetbrains-mono/files/jetbrains-mono-latin-700"),
};
// frontend/src/estilos/tokens.css
const ROJO = "#82031a", AMARILLO = "#f2c438", TINTA = "#15181e", GRIS = "#4d566a", GRIS_OSCURO = "#333947";
const LINEA = "#e1e4ea", FONDO_TABLA = "#f0f1f4", FONDO_TOTALES = "#f9fafb";

const PX = 0.75; // puntos por px
const X = 48, ANCHO = 720, FIN = X + ANCHO; // carta = 816 px de ancho
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const num = new Intl.NumberFormat("en-US");
const dinero = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const moneda = (n: number) => `${Math.round(n * 100) < 0 ? "-" : ""}RD$ ${dinero.format(Math.abs(n))}`;
function fechaLarga(dia: string): string {
  const d = parsearFecha(dia);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
const nombreCorto = (direccion: string) => direccion.split(",")[0].trim();

type Doc = PDFKit.PDFDocument;
type Texto = { x: number; y: number; ancho: number; tam?: number; letra?: keyof typeof FUENTES; color?: string; derecha?: boolean };

/** Escribe un texto (con saltos si no cabe en el ancho) y devuelve la y donde termina. */
function escribir(doc: Doc, texto: string, { x, y, ancho, tam = 13, letra = "normal", color = TINTA, derecha = false }: Texto): number {
  doc.font(FUENTES[letra]).fontSize(tam).fillColor(color).text(texto, x, y, { width: ancho, align: derecha ? "right" : "left", lineGap: tam * 0.2 });
  return doc.y;
}

type Caja = { x: number; y: number; ancho: number };

/** Rótulo a la izquierda y valor a la derecha, uno por renglón. */
function datos(doc: Doc, filas: [string, string][], { x, y, ancho }: Caja): number {
  for (const [rotulo, valor] of filas) {
    escribir(doc, rotulo, { x, y, ancho, color: GRIS });
    y = escribir(doc, valor, { x, y: y - 2, ancho, letra: "mono", derecha: true }) + 4; // -2: misma línea base que el rótulo
  }
  return y;
}

function encabezado(doc: Doc, f: FacturaDTO): number {
  const y = 48;
  doc.roundedRect(X, y, 40, 40, 10).fill(ROJO);
  doc.save().translate(X + 5, y + 8.91).scale(0.08065);
  for (const d of TRAZOS_LOGO) doc.path(d).fill("#ffffff");
  doc.restore();
  const emisor = { x: X + 52, ancho: 390 };
  let fin = escribir(doc, "FullRoad", { ...emisor, y, tam: 16, letra: "negrita" });
  fin = escribir(doc, "Plataforma digital de optimización logística y carga compartida", { ...emisor, y: fin, tam: 12, color: GRIS });
  fin = escribir(doc, "Santo Domingo, República Dominicana", { ...emisor, y: fin, tam: 12, color: GRIS });
  const documento = { x: FIN - 260, ancho: 260, derecha: true };
  let y2 = escribir(doc, "FACTURA", { ...documento, y, tam: 28 });
  y2 = escribir(doc, f.numero, { ...documento, y: y2, tam: 18, letra: "monoNegrita", color: ROJO });
  y2 = escribir(doc, "Comprobante de prueba · sin valor fiscal", { ...documento, y: y2, tam: 12, color: GRIS });
  const linea = Math.max(fin, y2) + 16;
  doc.rect(X, linea, ANCHO, 3).fill(ROJO);
  return linea + 27;
}

function partes(doc: Doc, f: FacturaDTO, y: number): number {
  const p = f.pedido;
  const cliente = { x: X, ancho: 348 };
  let fin = escribir(doc, "FACTURAR A", { ...cliente, y, tam: 11, letra: "monoNegrita", color: GRIS }) + 4;
  fin = escribir(doc, f.empresa.nombre, { ...cliente, y: fin, tam: 15, letra: "negrita" });
  for (const t of [`RNC ${f.empresa.rnc}${f.ncf ? ` · NCF ${f.ncf}` : ""}`, ...(p.sucursal ? [`Sucursal ${p.sucursal.nombre}`] : []), `Solicitado por ${p.creadoPor.nombre}`]) {
    fin = escribir(doc, t, { ...cliente, y: fin, color: GRIS_OSCURO });
  }
  const emitida = new Date(f.emitidaEn);
  const fin2 = datos(doc, [
    ["Fecha", `${fechaLarga(fechaLocal(emitida))} · ${horaLocal(emitida)}`],
    ["Pedido", `PED-${pad4(p.id)}`],
    ["Ruta", f.ruta ? `R-${pad4(f.ruta.id)} · ${f.ruta.placa}` : "—"],
    ["Término", f.tarjeta ? `Tarjeta ${f.tarjeta.marca} •••• ${f.tarjeta.ultimos4}` : "Tarjeta de la empresa"],
  ], { x: X + 372, y, ancho: 348 });
  return Math.max(fin, fin2) + 24;
}

const COLUMNAS = [["CANT.", 60], ["UNIDAD", 60], ["PRECIO", 104], ["ITBIS", 110], ["NETO", 134]] as const;
const DESCRIPCION = { x: X + 8, ancho: 228 };

/** Celdas a la derecha de la descripción, alineadas a la derecha. */
function celdas(doc: Doc, valores: readonly string[], estilo: Pick<Texto, "y" | "tam" | "letra" | "color">): void {
  let x = X + 244;
  valores.forEach((v, i) => {
    const ancho = COLUMNAS[i][1];
    escribir(doc, v, { ...estilo, x, ancho, derecha: true });
    x += ancho;
  });
}

function lineas(doc: Doc, f: FacturaDTO, y: number): number {
  const { pedido: p, desglose: d } = f;
  doc.rect(X, y, ANCHO, 32).fill(FONDO_TABLA);
  const titulo = { y: y + 9, tam: 11, letra: "monoNegrita", color: GRIS_OSCURO } as const;
  escribir(doc, "DESCRIPCIÓN", { ...DESCRIPCION, ...titulo });
  celdas(doc, COLUMNAS.map(([t]) => t), titulo);
  const fila = y + 44;
  let fin = escribir(doc, `Transporte compartido · PED-${pad4(p.id)}`, { ...DESCRIPCION, y: fila, letra: "negrita" });
  const recogida = fechaLarga(f.ruta?.fechaRecogida ?? p.fechaRecogida);
  fin = escribir(doc, `${nombreCorto(p.origen.direccion)} – ${nombreCorto(p.destino.direccion)} · recogida ${recogida}`, { ...DESCRIPCION, y: fin, color: GRIS });
  fin = escribir(doc, `${num.format(p.pesoKg)} kg · ${num.format(p.volumenM3)} m³ · ${p.bultos} bultos`, { ...DESCRIPCION, y: fin, color: GRIS }) + 12;
  const precio = d.tonKm > 0 ? d.precio / d.tonKm : d.precio;
  celdas(doc, [d.tonKm.toFixed(1), "ton-km", moneda(precio), moneda(d.itbis), moneda(d.precio)], { y: fila, tam: 12, letra: "mono" });
  doc.rect(X, fin, ANCHO, 1).fill(LINEA);
  return fin + 25;
}

function reparto(doc: Doc, d: FacturaDTO["desglose"], y: number): number {
  const caja = { x: X, ancho: 396 };
  const titulo = escribir(doc, "CÓMO SE CALCULÓ", { ...caja, y, tam: 11, letra: "monoNegrita", color: GRIS }) + 4;
  const fin = datos(doc, [
    ["Distancia de tu pedido", `${num.format(d.distanciaPedidoKm)} km`], ["Costo total de la ruta", moneda(d.costoRuta)],
    ["Tu ton-km", d.tonKm.toFixed(1)], ["Participación", `${(d.participacion * 100).toFixed(2)} %`],
  ], { ...caja, y: titulo }) + 8;
  const ahorro = `Ahorro vs. envío individual: ${moneda(d.ahorro)}`;
  const ancho = doc.font(FUENTES.negrita).fontSize(13).widthOfString(ahorro);
  doc.roundedRect(X, fin, ancho + 16, 26, 4).fill(AMARILLO);
  escribir(doc, ahorro, { x: X + 8, y: fin + 6, ancho: ancho + 2, letra: "negrita" });
  return fin + 26;
}

function totales(doc: Doc, d: FacturaDTO["desglose"], y: number): number {
  const caja = { x: FIN - 284, ancho: 268 };
  doc.roundedRect(FIN - 300, y, 300, 124, 8).fill(FONDO_TOTALES);
  const fin = datos(doc, [["Subtotal", moneda(d.precio)], ["ITBIS", moneda(d.itbis)]], { ...caja, y: y + 16 }) + 4;
  doc.rect(caja.x, fin, caja.ancho, 1).fill("#c4c9d4");
  escribir(doc, "TOTAL", { ...caja, y: fin + 17, tam: 14, letra: "negrita" });
  escribir(doc, moneda(d.total), { ...caja, y: fin + 10, tam: 22, letra: "monoNegrita", derecha: true });
  return y + 124;
}

function pie(doc: Doc, y: number): void {
  doc.moveTo(X, y).lineTo(FIN, y).lineWidth(1).dash(4, { space: 3 }).strokeColor("#8a93a8").stroke().undash();
  escribir(doc, "Prototipo académico. No procesa pagos reales.", { x: X, y: y + 12, ancho: ANCHO, tam: 11, color: GRIS });
}

export async function pdfDeFactura(f: FacturaDTO): Promise<Buffer> {
  // Las posiciones son propias. pdfkit salta de página al pasar 792 (alto en puntos) aunque el dibujo vaya en px:
  // el margen inferior negativo corre ese límite a los 1056 px de la hoja.
  const margins = { top: 0, left: 0, right: 0, bottom: 792 - 792 / PX };
  const doc = new PDFDocument({ size: "LETTER", margins, font: FUENTES.normal, lang: "es-DO", info: { Title: `Factura ${f.numero}`, Author: "FullRoad" } });
  const partesPdf: Buffer[] = [];
  const listo = new Promise<void>((ok, fallo) => {
    doc.on("data", (b: Buffer) => partesPdf.push(b)).on("end", ok).on("error", fallo);
  });
  doc.scale(PX);
  const cierre = lineas(doc, f, partes(doc, f, encabezado(doc, f)));
  pie(doc, Math.max(reparto(doc, f.desglose, cierre), totales(doc, f.desglose, cierre)) + 24);
  doc.end();
  await listo;
  return Buffer.concat(partesPdf);
}
