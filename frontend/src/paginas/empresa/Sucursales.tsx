import { useState } from "react";
import { Info } from "lucide-react";
import { crearSucursal, editarSucursal, listarSucursales, puntoDe } from "../../api/sucursales";
import type { Punto, Sucursal } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { CampoDireccion } from "../../componentes/CampoDireccion";
import { MapaPuntos } from "../../componentes/MapaPuntos";
import cabecera from "../../componentes/Encabezado.module.css";
import { Modal } from "../../componentes/Modal";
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

function ModalSucursal({ sucursal, alGuardar, alCerrar }: PropsModal) {
  const [nombre, setNombre] = useState(sucursal?.nombre ?? "");
  const [punto, setPunto] = useState(puntoDe(sucursal));
  const [errores, setErrores] = useState<Errores>({});
  const { error, cargando, enviar } = useEnvio(async () => {
    const nuevos = validar(nombre, punto);
    setErrores(nuevos);
    if (!punto || nuevos.nombre) return;
    const datos = { ...punto, nombre: nombre.trim() };
    alGuardar(await (sucursal ? editarSucursal(sucursal.id, datos) : crearSucursal(datos)));
  });
  return (
    <Modal titulo={sucursal ? "Editar sucursal" : "Agregar sucursal"} abierto alCerrar={alCerrar}>
      <form className={estilos.formulario} onSubmit={enviar} noValidate>
        <Campo etiqueta="Nombre" maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} error={errores.nombre} />
        <CampoDireccion etiqueta="Dirección de recogida" valor={punto} alCambiar={setPunto} error={errores.punto} />
        <MapaPuntos
          puntos={punto ? [{ texto: "A", punto, alMover: setPunto }] : []}
          ayuda={punto ? "Si el pin no está en el lugar exacto de recogida, arrástralo: es el origen de los pedidos de esta sucursal." : "Busca la dirección y aparecerá aquí el pin de recogida."}
        />
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>Guardar</Boton>
        </div>
      </form>
    </Modal>
  );
}

function Tabla({ sucursales, editar }: { sucursales: Sucursal[]; editar: (s: Sucursal) => void }) {
  return (
    <div className={tablas.tarjeta}>
      <table className={tablas.tabla}>
        <thead><tr><th>Sucursal</th><th>Usuarios</th><th>Pedidos del mes</th><th><span className="solo-lector">Acciones</span></th></tr></thead>
        <tbody>
          {sucursales.map((s) => (
            <tr key={s.id}>
              <td><strong>{s.esPrincipal ? `${s.nombre} · principal` : s.nombre}</strong><span className={tablas.tenue}>{`Recoge en ${s.direccion}`}</span></td>
              <td className={tablas.mono}>{s.usuarios}</td>
              <td className={tablas.mono}>{s.pedidosMes}</td>
              <td className={tablas.derecha}><button type="button" className={estilos.editar} onClick={() => editar(s)}>Editar</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const reemplazar = (lista: Sucursal[], s: Sucursal) =>
  lista.some((x) => x.id === s.id) ? lista.map((x) => (x.id === s.id ? s : x)) : [...lista, s];

// CA3 (solo ADMIN_CLIENTE). Lo guardado se aplica a la lista local, sin volver a pedirla.
export function Sucursales() {
  const { datos, error, recargar } = useDatos(listarSucursales, []);
  const [propias, setPropias] = useState<Sucursal[] | null>(null);
  const [editando, setEditando] = useState<Sucursal | null | undefined>(undefined); // null = nueva
  const lista = propias ?? datos;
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
      <Tabla sucursales={lista} editar={setEditando} />
      <p className={estilos.nota}>
        <Info size={16} aria-hidden="true" />
        Cada usuario pertenece a una sucursal y solo ve los pedidos de esa sucursal. Los administradores ven todas.
      </p>
      {editando !== undefined && <ModalSucursal sucursal={editando} alGuardar={guardada} alCerrar={() => setEditando(undefined)} />}
    </div>
  );
}
