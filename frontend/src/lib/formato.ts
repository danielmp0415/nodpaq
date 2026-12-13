const ZONA = "America/Santo_Domingo";
const num = new Intl.NumberFormat("en-US");
const dinero = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export const moneda = (n: number) => `${Math.round(n * 100) < 0 ? "-" : ""}RD$ ${dinero.format(Math.abs(n))}`;
export const kg = (n: number) => `${num.format(n)} kg`;
export const m3 = (n: number) => `${num.format(n)} m³`;
export const bultos = (n: number) => `${num.format(n)} ${n === 1 ? "bulto" : "bultos"}`;
export const km = (n: number) => `${num.format(n)} km`;
export const segundos = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
export const codigoPedido = (id: number) => `PED-${String(id).padStart(4, "0")}`;
export const codigoIncidencia = (id: number) => `INC-${String(id).padStart(4, "0")}`;
export const codigoRuta = (id: number) => `R-${String(id).padStart(4, "0")}`;

// "2026-11-20" se interpreta como día local (no UTC) para no correrse al día anterior.
export function aFechaLocal(yyyyMmDd: string): Date {
  const [a = 0, m = 1, d = 1] = yyyyMmDd.slice(0, 10).split("-").map(Number);
  return new Date(a, m - 1, d);
}

// Un timestamp completo se lee como su día en Santo Domingo; "YYYY-MM-DD" tal cual.
const aFecha = (iso: string) => aFechaLocal(iso.length > 10 ? diaLocal(iso) : iso);

export function fechaCorta(iso: string): string {
  const f = aFecha(iso);
  return `${DIAS[f.getDay()] ?? ""} ${f.getDate()} ${MESES[f.getMonth()] ?? ""}`;
}

export const fechaLarga = (iso: string) => `${fechaCorta(iso)} ${aFecha(iso).getFullYear()}`;

export const hora = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

export const ventana = (v: { inicio: string; fin: string }) => `${hora(v.inicio)}–${hora(v.fin)}`;

export const porcentaje = (fraccion: number) => `${Math.round(fraccion * 100)} %`;
export const porcentaje2 = (fraccion: number) => `${(fraccion * 100).toFixed(2)} %`;
export const decimal1 = (n: number) => n.toFixed(1);
/** Día local "YYYY-MM-DD" de un instante ISO. */
export const diaLocal = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(iso));
/** Si el instante cae en el mes actual (hora de Santo Domingo). */
export const esteMes = (iso: string | null) => iso !== null && diaLocal(iso).slice(0, 7) === diaLocal(new Date().toISOString()).slice(0, 7);
/** "noviembre" (mes actual en Santo Domingo). */
export const nombreMes = (d = new Date()) => new Intl.DateTimeFormat("es", { month: "long", timeZone: ZONA }).format(d);
