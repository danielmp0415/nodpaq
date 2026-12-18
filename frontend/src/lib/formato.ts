import type { MotivoNoEntrega } from "../api/tipos";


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
/** "AAAA-MM" del mes actual en Santo Domingo. */
export const mesActual = () => diaLocal(new Date().toISOString()).slice(0, 7);
// Día 15 a mediodía: ni la zona del navegador ni la de Santo Domingo lo corren de mes.
const medioMes = (aaaaMm: string) => new Date(`${aaaaMm}-15T12:00:00`);
/** "noviembre": de una fecha (por defecto, el mes actual en Santo Domingo) o de "AAAA-MM". */
export const nombreMes = (d: Date | string = new Date()) =>
  new Intl.DateTimeFormat("es", { month: "long", timeZone: ZONA }).format(typeof d === "string" ? medioMes(d) : d);
/** "2026-10" → "oct". */
export const mesCorto = (aaaaMm: string) => new Intl.DateTimeFormat("es", { month: "short", timeZone: ZONA }).format(medioMes(aaaaMm));
/** Los `n` meses "AAAA-MM" que terminan en `hasta` (incluido), del más viejo al más nuevo. */
export function ultimosMeses(n: number, hasta = mesActual()): string[] {
  const [a = 0, m = 1] = hasta.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const f = new Date(a, m - n + i, 1);
    return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}`;
  });
}

/** Por qué no se pudo entregar (RF-07.6), como lo elige el conductor y lo lee el cliente. */
export const MOTIVOS_NO_ENTREGA: Record<MotivoNoEntrega, string> = {
  AUSENTE: "No estaba el destinatario", RECHAZADO: "Rechazó la carga", DIRECCION: "La dirección es incorrecta", OTRO: "Otro motivo",
};

/** "Distribuidora Caribe SRL" → "DC": la inicial de las dos primeras palabras con mayúscula (el logo de quien no subió uno). */
export const iniciales = (nombre: string) => nombre.split(/\s+/).filter((p) => /^\p{Lu}/u.test(p)).slice(0, 2).map((p) => p[0]).join("");
