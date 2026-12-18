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

/** Error que pasó en el navegador (http/erroresNavegador.ts). Sin alerta por correo: lo puede mandar cualquiera. */
export const registrarErrorNavegador = (datos: Record<string, unknown>) =>
  console.error(linea("error", "Error en el navegador", { origen: "navegador", ...datos }));

export const registrarInfo = (mensaje: string, datos: Record<string, unknown> = {}) => console.log(linea("info", mensaje, datos));

type EventoSeguridad = "login_fallido" | "cuenta_bloqueada" | "codigo_2fa_fallido" | "limite_superado" | "acceso_denegado" | "sesion_invalida";

/** Evento de seguridad (OWASP A09). Nunca lleva correos, claves ni códigos: la cuenta se identifica con `cuentaDe`. */
export const registrarSeguridad = (evento: EventoSeguridad, datos: Record<string, unknown> = {}) =>
  console.log(linea("aviso", "Seguridad", { evento, ...datos }));

type EventoNegocio =
  | "sesion_iniciada" | "sesion_cerrada" | "cuenta_registrada" | "clave_cambiada" | "sesiones_cerradas" | "clave_restablecida" | "dos_pasos_cambiado"
  | "cuenta_bancaria_cambiada" | "logo_cambiado" | "operador_creado" | "operador_cambiado" | "transportista_revisado" | "tarjeta_registrada"
  | "tarjeta_eliminada" | "pedido_creado" | "pedido_cancelado" | "recogida_confirmada" | "entrega_confirmada" | "entrega_fallida" | "devolucion_confirmada" | "ruta_rechazada" | "ruta_iniciada" | "ruta_cerrada"
  | "incidencia_reportada" | "camion_reasignado" | "factura_cobrada" | "liquidaciones_pagadas" | "empresa_cambiada" | "usuario_cambiado" | "transportista_suspendido"
  | "reclamo_abierto" | "reclamo_resuelto";

/** Acción de valor que salió bien (OWASP A09: también se registran los éxitos). Mismas reglas: sin correos, claves ni datos de tarjeta. */
export const registrarEvento = (evento: EventoNegocio, datos: Record<string, unknown> = {}) =>
  console.log(linea("info", "Evento", { evento, ...datos }));

/** Lo que se escapa de todo try/catch también queda en el log como error (y avisa). Tras una excepción no capturada el proceso
 *  queda en estado dudoso: se cierra y Docker lo reinicia; espera un poco para que salga la alerta. */
export function vigilarProceso(proceso: NodeJS.EventEmitter = process, salir: (codigo: number) => void = (codigo) => process.exit(codigo)): void {
  proceso.on("unhandledRejection", (e: unknown) => registrarError("Promesa rechazada sin manejar", e));
  proceso.on("uncaughtException", (e: Error) => {
    registrarError("Error no capturado: el backend se reinicia", e);
    setTimeout(() => salir(1), 2000).unref();
  });
}

export const cuentaDe = (u?: { tabla: string; id: number } | null) => (u ? `${u.tabla}:${u.id}` : undefined);
