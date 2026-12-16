import { useState } from "react";
import { Boton } from "../../componentes/Boton";
import { Confirmar } from "../../componentes/Confirmar";
import { estadoUsuario, Insignia } from "../../componentes/Insignia";
import { useCambioConAviso } from "../../lib/useCambioConAviso";
import comun from "../empresa/Pedidos.module.css";

type Usuario = { nombre: string; email: string; activo: boolean; bloqueado: boolean };
/** `dueno`: "empresa" o "transportista", para los textos. */
type Accion = { dueno: string; cambiar: (activo: boolean) => Promise<unknown>; recargar: () => void };

// Bloquear y desbloquear piden confirmación; activar a uno que solo desactivó su organización, no.
const textosConfirmar = (u: Usuario, dueno: string) => (u.activo
  ? { titulo: "Bloquear usuario", texto: `${u.nombre} no podrá entrar y su ${dueno} no podrá reactivarlo; solo tú puedes desbloquearlo.`, boton: "Bloquear" }
  : { titulo: "Desbloquear usuario", texto: `${u.nombre} está bloqueado. Si lo activas podrá volver a entrar y su ${dueno} podrá gestionarlo de nuevo.`, boton: "Activar" });

/** Fila de un usuario de empresa o de transportista que la plataforma puede bloquear o activar. */
export function FilaUsuario({ u, rol, accion }: { u: Usuario; rol: string; accion: Accion }) {
  const [confirmar, setConfirmar] = useState(false);
  const aplicar = useCambioConAviso(accion.recargar);
  const estado = u.bloqueado ? { tono: "peligro" as const, texto: "BLOQUEADO" } : estadoUsuario(u.activo);
  const cambiar = () => aplicar(accion.cambiar(!u.activo), u.activo ? `${u.nombre} quedó bloqueado; su ${accion.dueno} no puede reactivarlo` : `${u.nombre} puede volver a entrar`);
  return (
    <tr>
      <td><strong>{u.nombre}</strong></td>
      <td>{u.email}</td>
      <td>{rol}</td>
      <td><Insignia tono={estado.tono} texto={estado.texto} /></td>
      <td className={comun.derecha}>
        <Boton type="button" variante="secundario" onClick={u.activo || u.bloqueado ? () => setConfirmar(true) : cambiar}>{u.activo ? "Bloquear" : "Activar"}</Boton>
        {confirmar && <Confirmar textos={textosConfirmar(u, accion.dueno)} alConfirmar={cambiar} alCerrar={() => setConfirmar(false)} />}
      </td>
    </tr>
  );
}
