import { createHmac } from "node:crypto";
import { config } from "../config.js";

// Se recalcula para mostrarlo al cliente y para validarlo al entregar. `version` sube al cambiar quién recibe
// (el anterior conocía el código); la 0 da el código de siempre.
export function codigoEntrega(pedidoId: number, version = 0): string {
  const hmac = createHmac("sha256", config.codigoEntregaSecret).update(version ? `${pedidoId}:${version}` : String(pedidoId)).digest();
  return String(hmac.readUInt32BE(0) % 1_000_000).padStart(6, "0");
}
