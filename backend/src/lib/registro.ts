import { AsyncLocalStorage } from "node:async_hooks";
import { config } from "../config.js";
import { correosAdminsPlataforma } from "../core/auth/usuarios.js";
import { enviarCorreo } from "./correo.js";

/** Datos de la petición en curso: se agregan a cada línea que se escribe mientras se atiende. */
export const contexto = new AsyncLocalStorage<{ peticion: string; ip: string | undefined }>();

// Logs en JSON (una línea por evento) para que `docker compose logs` y Loki se puedan filtrar y procesar.
const linea = (nivel: string, mensaje: string, datos: Record<string, unknown>) =>
  JSON.stringify({ t: new Date().toISOString(), nivel, mensaje, ...datos, ...contexto.getStore() });

const detalle = (e: unknown) =>
  e === undefined ? {} : e instanceof Error ? { error: e.message, stack: e.stack } : { error: typeof e === "string" ? e : JSON.stringify(e) };

const HORA = 60 * 60_000;
// shortcut: el freno de alertas vive en memoria (por instancia; se reinicia con el despliegue), basta para no llenar el buzón.
const ultimas = new Map<string, number>();
export const reiniciarAlertas = () => ultimas.clear();

/** Una por hora por mensaje: un SMTP o un job caído no manda un correo por minuto. */
function tocaAlertar(mensaje: string, ahora: number): boolean {
  const ultima = ultimas.get(mensaje);
  if (ultima !== undefined && ahora - ultima < HORA) return false;
  if (ultimas.size > 500) ultimas.clear(); // tope de memoria ante mensajes con ids distintos
  ultimas.set(mensaje, ahora);
  return true;
}

async function alertar(mensaje: string, error?: string): Promise<void> {
  const texto = `${mensaje}\n\n${error ?? "(sin detalle)"}\n\nHora: ${new Date().toISOString()}. Más detalle en los logs del backend.`;
  for (const para of await correosAdminsPlataforma()) {
    await enviarCorreo({ para, asunto: `[Carga Compartida] Error: ${mensaje}`, texto });
  }
}

/** Error que alguien tiene que mirar: queda en el log y, en producción, avisa por correo a los admins de plataforma. */
export function registrarError(mensaje: string, error?: unknown): void {
  const datos = detalle(error);
  console.error(linea("error", mensaje, datos));
  if (!config.alertasCorreo || !tocaAlertar(mensaje, Date.now())) return;
  // Sin registrarError aquí: una alerta que falla no debe generar otra alerta.
  alertar(mensaje, datos.error).catch((e: unknown) => console.error(linea("error", "No se pudo enviar la alerta", detalle(e))));
}

export const registrarInfo = (mensaje: string, datos: Record<string, unknown> = {}) => console.log(linea("info", mensaje, datos));

type EventoSeguridad = "login_fallido" | "cuenta_bloqueada" | "codigo_2fa_fallido" | "limite_superado" | "acceso_denegado";

/** Evento de seguridad (OWASP A09). Nunca lleva correos, claves ni códigos: la cuenta se identifica con `cuentaDe`. */
export const registrarSeguridad = (evento: EventoSeguridad, datos: Record<string, unknown> = {}) =>
  console.log(linea("aviso", "Seguridad", { evento, ...datos }));

export const cuentaDe = (u?: { tabla: string; id: number } | null) => (u ? `${u.tabla}:${u.id}` : undefined);
