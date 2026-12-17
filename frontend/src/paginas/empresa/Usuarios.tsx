import { useState } from "react";
import { Info } from "lucide-react";
import { cambiarOperador, crearOperador, listarOperadores, reenviarInvitacion, type Operador } from "../../api/operadores";
import { listarSucursales } from "../../api/sucursales";
import type { Sucursal } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Confirmar } from "../../componentes/Confirmar";
import campo from "../../componentes/Campo.module.css";
import { AVISO_INVITACION, CamposPersona } from "../../componentes/CamposPersona";
import cabecera from "../../componentes/Encabezado.module.css";
import { Insignia, estadoUsuario } from "../../componentes/Insignia";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { useCambioConAviso } from "../../lib/useCambioConAviso";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { useValores } from "../../lib/useValores";
import { ErrorAlCargar } from "../Errores";
import tablas from "./Pedidos.module.css";
import estilos from "./Sucursales.module.css";
import { Cargando } from "../../componentes/Cargando";

// `operador` null = invitar uno nuevo; si existe, solo se cambia su sucursal.
type PropsModal = { operador: Operador | null; sucursales: Sucursal[]; alGuardar: () => void; alCerrar: () => void };

type Valores = { nombre: string; email: string; telefono: string; sucursalId: string };

function guardarOperador(operador: Operador | null, v: Valores): Promise<Operador> {
  const sucursalId = Number(v.sucursalId);
  return operador ? cambiarOperador(operador.id, { sucursalId }) : crearOperador({ ...v, sucursalId });
}

const textos = (o: Operador | null) => o
  ? { titulo: `Sucursal de ${o.nombre}`, aviso: "Al cambiarla, deberá volver a iniciar sesión.", boton: "Guardar" }
  : { titulo: "Invitar usuario", aviso: AVISO_INVITACION, boton: "Enviar invitación" };

function ModalOperador({ operador, sucursales, alGuardar, alCerrar }: PropsModal) {
  const t = textos(operador);
  const inicial = String(operador?.sucursal?.id ?? sucursales[0]?.id ?? "");
  const { valores: v, enlazar } = useValores<Valores>({ nombre: "", email: "", telefono: "", sucursalId: inicial });
  const { error, cargando, enviar } = useEnvio(async () => {
    await guardarOperador(operador, v);
    alGuardar();
  });
  return (
    <Modal titulo={t.titulo} abierto alCerrar={alCerrar}>
      <form className={estilos.formulario} onSubmit={enviar}>
        {!operador && <CamposPersona enlazar={enlazar} />}
        <div className={campo.campo}>
          <label htmlFor="sucursal-operador">Sucursal</label>
          <select id="sucursal-operador" required {...enlazar("sucursalId")}>
            {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        </div>
        <p className={tablas.tenue}>{t.aviso}</p>
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>{t.boton}</Boton>
        </div>
      </form>
    </Modal>
  );
}

const invitado = (o: Operador) => o.estado === "INVITADO";
// Un invitado no se activa a mano (el backend da 409): se le reenvía la invitación.
const textoAlternar = (o: Operador) => (invitado(o) ? "Reenviar invitación" : o.activo ? "Desactivar" : "Activar");

type PropsFila = { o: Operador; editar: () => void; alternar: () => void };

function Fila({ o, editar, alternar }: PropsFila) {
  return (
    <tr>
      <td><strong>{o.nombre}</strong><span className={tablas.tenue}>{o.email}</span></td>
      <td>{o.sucursal?.nombre ?? "—"}</td>
      <td><Insignia {...estadoUsuario(o.activo, o.estado)} /></td>
      <td className={tablas.derecha}>
        <button type="button" className={estilos.editar} onClick={editar}>Cambiar sucursal</button>
        {" · "}
        <button type="button" className={estilos.editar} onClick={alternar}>{textoAlternar(o)}</button>
      </td>
    </tr>
  );
}

type PropsTabla = { lista: Operador[]; editar: (o: Operador) => void; alternar: (o: Operador) => void };

function Tabla({ lista, editar, alternar }: PropsTabla) {
  if (lista.length === 0) return <p>Aún no has invitado a nadie. Cada usuario que invites hará pedidos desde su sucursal.</p>;
  return (
    <div className={tablas.tarjeta}>
      <table className={tablas.tabla}>
        <thead><tr><th>Usuario</th><th>Sucursal</th><th>Estado</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
        <tbody>{lista.map((o) => <Fila key={o.id} o={o} editar={() => editar(o)} alternar={() => alternar(o)} />)}</tbody>
      </table>
    </div>
  );
}

// Desactivar pide confirmación; activar no.
function useAlternar(recargar: () => void) {
  const aplicar = useCambioConAviso(recargar);
  const [desactivando, setDesactivando] = useState<Operador | null>(null);
  const cambiar = (o: Operador) => aplicar(cambiarOperador(o.id, { activo: !o.activo }), o.activo ? `${o.nombre} ya no puede entrar` : `${o.nombre} puede volver a entrar`);
  const alternar = (o: Operador) => {
    if (invitado(o)) aplicar(reenviarInvitacion(o.id), `Invitación reenviada a ${o.email}`);
    else if (o.activo) setDesactivando(o);
    else cambiar(o);
  };
  const confirmacion = desactivando && <Confirmar textos={{ titulo: "Desactivar usuario", texto: `${desactivando.nombre} no podrá entrar hasta que lo actives de nuevo. Sus pedidos se conservan.`, boton: "Desactivar" }} alConfirmar={() => cambiar(desactivando)} alCerrar={() => setDesactivando(null)} />;
  return { alternar, confirmacion };
}

const cargar = () => Promise.all([listarOperadores(), listarSucursales()]);

// Solo ADMIN_CLIENTE: los usuarios operadores de su empresa, cada uno en una sucursal.
export function Usuarios() {
  const { datos, error, recargar } = useDatos(cargar, []);
  const [editando, setEditando] = useState<Operador | null | undefined>(undefined); // null = nuevo
  const { alternar, confirmacion } = useAlternar(recargar);
  const toast = useToast();
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  const [lista, sucursales] = datos;
  const guardado = () => {
    toast(editando ? "Sucursal cambiada" : "Invitación enviada");
    setEditando(undefined);
    recargar();
  };
  return (
    <div className={tablas.pagina}>
      <header className={cabecera.encabezado}>
        <div><h1>Usuarios</h1><p>Quién de tu empresa crea pedidos y desde qué sucursal.</p></div>
        <Boton onClick={() => setEditando(null)}>+ Invitar usuario</Boton>
      </header>
      <Tabla lista={lista} editar={setEditando} alternar={alternar} />
      <p className={estilos.nota}>
        <Info size={16} aria-hidden="true" />
        Cada usuario solo ve los pedidos de su sucursal. Uno desactivado no puede entrar, pero sus pedidos se conservan.
      </p>
      {confirmacion}
      {editando !== undefined && <ModalOperador operador={editando} sucursales={sucursales} alGuardar={guardado} alCerrar={() => setEditando(undefined)} />}
    </div>
  );
}
