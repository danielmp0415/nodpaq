import { useState } from "react";
import { Info } from "lucide-react";
import { mensajeDeError } from "../../api/cliente";
import { cambiarOperador, crearOperador, listarOperadores, type Operador } from "../../api/operadores";
import { listarSucursales } from "../../api/sucursales";
import type { Sucursal } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import campo from "../../componentes/Campo.module.css";
import { AVISO_INVITACION, CamposPersona } from "../../componentes/CamposPersona";
import cabecera from "../../componentes/Encabezado.module.css";
import { Insignia } from "../../componentes/Insignia";
import { Modal } from "../../componentes/Modal";
import { useToast } from "../../componentes/Toast";
import { useDatos } from "../../lib/useDatos";
import { useEnvio } from "../../lib/useEnvio";
import { useValores } from "../../lib/useValores";
import { ErrorAlCargar } from "../Errores";
import tablas from "./Pedidos.module.css";
import estilos from "./Sucursales.module.css";

// `operador` null = invitar uno nuevo; si existe, solo se cambia su sucursal.
type PropsModal = { operador: Operador | null; sucursales: Sucursal[]; alGuardar: (o: Operador) => void; alCerrar: () => void };

type Valores = { nombre: string; email: string; telefono: string; sucursalId: string };

function guardarOperador(operador: Operador | null, v: Valores): Promise<Operador> {
  const sucursalId = Number(v.sucursalId);
  if (operador) return cambiarOperador(operador.id, { sucursalId });
  const telefono = v.telefono.trim();
  return crearOperador({ nombre: v.nombre.trim(), email: v.email.trim(), sucursalId, ...(telefono && { telefono }) });
}

const textos = (o: Operador | null) => o
  ? { titulo: `Sucursal de ${o.nombre}`, aviso: "Al cambiarla, deberá volver a iniciar sesión.", boton: "Guardar" }
  : { titulo: "Invitar usuario", aviso: AVISO_INVITACION, boton: "Enviar invitación" };

function ModalOperador({ operador, sucursales, alGuardar, alCerrar }: PropsModal) {
  const t = textos(operador);
  const inicial = String(operador?.sucursal?.id ?? sucursales[0]?.id ?? "");
  const { valores: v, enlazar } = useValores<Valores>({ nombre: "", email: "", telefono: "", sucursalId: inicial });
  const { error, cargando, enviar } = useEnvio(async () => alGuardar(await guardarOperador(operador, v)));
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

type PropsFila = { o: Operador; editar: () => void; alternar: () => void };

function Fila({ o, editar, alternar }: PropsFila) {
  return (
    <tr>
      <td><strong>{o.nombre}</strong><span className={tablas.tenue}>{o.email}</span></td>
      <td>{o.sucursal?.nombre ?? "—"}</td>
      <td><Insignia {...(o.activo ? { tono: "exito", texto: "ACTIVO" } : { tono: "neutro", texto: "INACTIVO" })} /></td>
      <td className={tablas.derecha}>
        <button type="button" className={estilos.editar} onClick={editar}>Cambiar sucursal</button>
        {" · "}
        <button type="button" className={estilos.editar} onClick={alternar}>{o.activo ? "Desactivar" : "Activar"}</button>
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
        <thead><tr><th>Usuario</th><th>Sucursal</th><th>Estado</th><th><span hidden>Acciones</span></th></tr></thead>
        <tbody>{lista.map((o) => <Fila key={o.id} o={o} editar={() => editar(o)} alternar={() => alternar(o)} />)}</tbody>
      </table>
    </div>
  );
}

const reemplazar = (lista: Operador[], o: Operador) =>
  lista.some((x) => x.id === o.id) ? lista.map((x) => (x.id === o.id ? o : x)) : [...lista, o];

const cargar = () => Promise.all([listarOperadores(), listarSucursales()]);

function useOperadores() {
  const { datos, error, recargar } = useDatos(cargar, []);
  const [propios, setPropios] = useState<Operador[] | null>(null);
  const toast = useToast();
  const lista = propios ?? datos?.[0] ?? null;
  const guardar = (o: Operador) => setPropios(reemplazar(lista ?? [], o));
  const alternar = (o: Operador) => {
    cambiarOperador(o.id, { activo: !o.activo }).then((n) => {
      guardar(n);
      toast(n.activo ? `${n.nombre} puede volver a entrar` : `${n.nombre} ya no puede entrar`);
    }, (e: unknown) => toast(mensajeDeError(e)));
  };
  return { lista, sucursales: datos?.[1] ?? [], error, recargar, guardar, alternar };
}

// Solo ADMIN_CLIENTE: los usuarios operadores de su empresa, cada uno en una sucursal.
export function Usuarios() {
  const { lista, sucursales, error, recargar, guardar, alternar } = useOperadores();
  const [editando, setEditando] = useState<Operador | null | undefined>(undefined); // null = nuevo
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!lista) return <p>Cargando…</p>;
  const guardado = (o: Operador) => {
    guardar(o);
    setEditando(undefined);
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
      {editando !== undefined && <ModalOperador operador={editando} sucursales={sucursales} alGuardar={guardado} alCerrar={() => setEditando(undefined)} />}
    </div>
  );
}
