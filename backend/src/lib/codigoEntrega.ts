import { createHmac } from "node:crypto";
import { config } from "../config.js";

// Se recalcula para mostrarlo al cliente y para validarlo al entregar.
// shortcut: el código no se puede cambiar por pedido; si hace falta, guardarlo en codigo_verificacion
export function codigoEntrega(pedidoId: number): string {
  const hmac = createHmac("sha256", config.codigoEntregaSecret).update(String(pedidoId)).digest();
  return String(hmac.readUInt32BE(0) % 1_000_000).padStart(6, "0");
}
