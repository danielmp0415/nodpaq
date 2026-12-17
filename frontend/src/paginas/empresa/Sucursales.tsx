import { useState } from "react";
import { Info } from "lucide-react";
import { cambiarEstadoSucursal, crearSucursal, editarSucursal, listarSucursales, puntoDe } from "../../api/sucursales";
import type { Punto, Sucursal } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { CampoDireccion } from "../../componentes/CampoDireccion";
import { MapaPuntos } from "../../componentes/MapaPuntos";
import cabecera from "../../componentes/Encabezado.module.css";
import { Modal } from "../../componentes/Modal";
import { Confirmar } from "../../componentes/Confirmar";
import { Insignia, estadoSucursal } from "../../componentes/Insignia";
import { useToast } from "../../componentes/Toast";
import { mensajeDeError } from "../../api/cliente";
import { CampoEncargado } from "./CampoEncargado";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import { useEnvio } from "../../lib/useEnvio";
import tablas from "./Pedidos.module.css";
import estilos from "./Sucursales.module.css";
import { Cargando } from "../../componentes/Cargando";

type Errores = { nombre?: string; punto?: string };

function validar(nombre: string, punto: Punto | null): Errores {
  return {
    ...(!nombre.trim() && { nombre: "Escribe el nombre de la sucursal" }),
    ...(!punto && { punto: "Elige la dirección de recogida" }),
  };
}

// `sucursal` null = nueva. Sin teléfono: el backend no lo guarda.
type PropsModal = { sucursal: Sucursal | null; alGuardar: (s: Sucursal) => void; alCerrar: () => void };

// Estado del formulario y su envío: al editar también va el encargado.
function useFormulario({ sucursal, alGuardar }: Omit<PropsModal, "alCerrar">) {
  const [nombre, setNombre] = useState(sucursal?.nombre ?? "");
  const [punto, setPunto] = useState(puntoDe(sucursal));
  const [encargadoId, setEncargadoId] = useState(sucursal?.encargado?.id ?? null);
  const [errores, setErrores] = useState<Errores>({});
  const envio = useEnvio(async () => {
    const nuevos = validar(nombre, punto);
    setErrores(nuevos);
    if (!punto || nuevos.nombre) return;
    const datos = { ...punto, nombre: nombre.trim() };
    alGuardar(await (sucursal ? editarSucursal(sucursal.id, { ...datos, encargadoId }) : crearSucursal(datos)));
  });
  return { nombre, setNombre, punto, setPunto, encargadoId, setEncargadoId, errores, ...envio };
}

function ModalSucursal({ sucursal, alGuardar, alCerrar }: PropsModal) {
  const { nombre, setNombre, punto, setPunto, encargadoId, setEncargadoId, errores, error, cargando, enviar } = useFormulario({ sucursal, alGuardar });
  return (
    <Modal titulo={sucursal ? "Editar sucursal" : "Agregar sucursal"} abierto alCerrar={alCerrar}>
      <form className={estilos.formulario} onSubmit={enviar} noValidate>
        <Campo etiqueta="Nombre" maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} error={errores.nombre} />
        <CampoDireccion etiqueta="Dirección de recogida" valor={punto} alCambiar={setPunto} error={errores.punto} />
        <MapaPuntos
          puntos={punto ? [{ texto: "A", punto, alMover: setPunto }] : []}
          ayuda={punto ? "Si el pin no está en el lugar exacto de recogida, arrástralo: es el origen de los pedidos de esta sucursal." : "Busca la dirección y aparecerá aquí el pin de recogida."}
        />
        {sucursal && <CampoEncargado sucursalId={sucursal.id} valor={encargadoId} alCambiar={setEncargadoId} />}
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Guardar</Boton>
        </div>
      </form>
    </Modal>
  );
}

type Acciones = { editar: (s: Sucursal) => void; alternar: (s: Sucursal) => void };

function Fila({ s, editar, alternar }: Acciones & { s: Sucursal }) {
  return (
    <tr>
      <td><strong>{s.esPrincipal ? `${s.nombre} · principal` : s.nombre}</strong><span className={tablas.tenue}>{`Recoge en ${s.direccion}`}</span></td>
      <td>{s.encargado?.nombre ?? "—"}</td>
      <td className={tablas.mono}>{s.usuarios}</td>
      <td className={tablas.mono}>{s.pedidosMes}</td>
      <td><Insignia {...estadoSucursal(s.estado)} /></td>
      <td className={tablas.derecha}>
        <button type="button" className={estilos.editar} onClick={() => editar(s)}>Editar</button>
        {!s.esPrincipal && <>{" · "}<button type="button" className={estilos.editar} onClick={() => alternar(s)}>{s.estado === "INACTIVA" ? "Activar" : "Desactivar"}</button></>}
      </td>
    </tr>
  );
}

function Tabla({ sucursales, ...acciones }: Acciones & { sucursales: Sucursal[] }) {
  return (
    <div className={tablas.tarjeta}>
      <table className={tablas.tabla}>
        <thead><tr><th>Sucursal</th><th>Encargado</th><th>Usuarios</th><th>Pedidos del mes</th><th>Estado</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
        <tbody>{sucursales.map((s) => <Fila key={s.id} s={s} {...acciones} />)}</tbody>
      </table>
    </div>
  );
}

// Desactivar pide confirmación; un 409 dice qué falta (usuarios activos o invitados, pedidos en curso).
function useAlternar(guardada: (s: Sucursal) => void) {
  const toast = useToast();
  const [desactivando, setDesactivando] = useState<Sucursal | null>(null);
  const cambiar = (s: Sucursal, activa: boolean) => {
    setDesactivando(null);
    cambiarEstadoSucursal(s.id, activa).then(guardada, (e: unknown) => toast(mensajeDeError(e)));
  };
  const alternar = (s: Sucursal) => (s.estado === "INACTIVA" ? cambiar(s, true) : setDesactivando(s));
  const confirmacion = desactivando && (
    <Confirmar textos={{ titulo: "Desactivar sucursal", texto: `${desactivando.nombre} no podrá recibir usuarios hasta que la actives de nuevo. Sus pedidos se conservan.`, boton: "Desactivar" }}
      alConfirmar={() => cambiar(desactivando, false)} alCerrar={() => setDesactivando(null)} />
  );
  return { alternar, confirmacion };
}

const reemplazar = (lista: Sucursal[], s: Sucursal) =>
  lista.some((x) => x.id === s.id) ? lista.map((x) => (x.id === s.id ? s : x)) : [...lista, s];

// CA3 (solo ADMIN_CLIENTE). Lo guardado se aplica a la lista local, sin volver a pedirla.
export function Sucursales() {
  const { datos, error, recargar } = useDatos(listarSucursales, []);
  const [propias, setPropias] = useState<Sucursal[] | null>(null);
  const [editando, setEditando] = useState<Sucursal | null | undefined>(undefined); // null = nueva
  const lista = propias ?? datos;
  const { alternar, confirmacion } = useAlternar((s) => setPropias((p) => reemplazar(p ?? datos ?? [], s)));
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!lista) return <Cargando />;
  const guardada = (s: Sucursal) => {
    setPropias(reemplazar(lista, s));
    setEditando(undefined);
  };
  return (
    <div className={tablas.pagina}>
      <header className={cabecera.encabezado}>
        <div><h1>Sucursales</h1><p>Cada sucursal tiene sus usuarios y su dirección de recogida.</p></div>
        <Boton onClick={() => setEditando(null)}>+ Agregar sucursal</Boton>
      </header>
      <Tabla sucursales={lista} editar={setEditando} alternar={alternar} />
      <p className={estilos.nota}>
        <Info size={16} aria-hidden="true" />
        Cada usuario pertenece a una sucursal y solo ve los pedidos de esa sucursal. Los administradores ven todas.
      </p>
      {confirmacion}
      {editando !== undefined && <ModalSucursal sucursal={editando} alGuardar={guardada} alCerrar={() => setEditando(undefined)} />}
    </div>
  );
}
