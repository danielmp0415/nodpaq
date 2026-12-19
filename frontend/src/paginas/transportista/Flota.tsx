import { useState, type ChangeEvent } from "react";
import { crearCamion, editarCamion, listarCamiones } from "../../api/camiones";
import type { Apariencia, Camion } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { IlustracionCamion } from "../../componentes/IlustracionCamion";
import { Insignia } from "../../componentes/Insignia";
import cabecera from "../../componentes/Encabezado.module.css";
import { Modal } from "../../componentes/Modal";
import { Tarjeta } from "../../componentes/Tarjeta";
import { useToast } from "../../componentes/Toast";
import { erroresCamion, type ErroresCamion, type TextoCamion } from "../../lib/camion";
import { kg, m3, moneda } from "../../lib/formato";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import { useEnvio } from "../../lib/useEnvio";
import estilos from "./Flota.module.css";
import { COLORES, SelectorApariencia } from "./SelectorApariencia";
import { Cargando } from "../../componentes/Cargando";
import { Documento } from "./Documento";
import { useNoDisponible } from "./ModalNoDisponible";

type Texto = TextoCamion & { seguro: string };
type Errores = ErroresCamion & { seguro?: string };

// La fecha del seguro se exige al registrar; a un camión que aún no la tiene se le puede editar lo demás sin ella.
const validar = (t: Texto, camion: Camion | null): Errores => ({
  ...erroresCamion(t, !camion),
  ...(!t.seguro && (!camion || camion.vencimientoPoliza) && { seguro: "Indica cuándo vence el seguro" }),
});

const VACIO: Texto = { placa: "", peso: "", volumen: "", costo: "", seguro: "" };
const inicial = (c: Camion | null): Texto => (c ? {
  placa: c.placa, peso: String(c.capacidadPesoKg), volumen: String(c.capacidadVolumenM3), costo: String(c.costoPorKm), seguro: c.vencimientoPoliza ?? "",
} : VACIO);

type PropsCampos = { t: Texto; errores: Errores; cambiar: (t: Texto) => void; fijarPlaca: boolean };

function Campos({ t, errores, cambiar, fijarPlaca }: PropsCampos) {
  const campo = (k: keyof Texto) => ({
    value: t[k],
    error: errores[k],
    onChange: (e: ChangeEvent<HTMLInputElement>) => cambiar({ ...t, [k]: e.target.value }),
  });
  return (
    <>
      <Campo etiqueta="Placa" maxLength={10} placeholder="L-000000" disabled={fijarPlaca} {...campo("placa")} />
      <Campo etiqueta="Capacidad de peso (kg)" type="number" inputMode="decimal" {...campo("peso")} />
      <Campo etiqueta="Capacidad de volumen (m³)" type="number" inputMode="decimal" {...campo("volumen")} />
      <Campo etiqueta="Costo por km (RD$)" type="number" inputMode="decimal" {...campo("costo")} />
      <Campo etiqueta="El seguro vence el" type="date" {...campo("seguro")} />
    </>
  );
}

type PropsModal = { camion: Camion | null; alGuardar: (c: Camion) => void; alCerrar: () => void };

// `camion` null = nuevo. La placa solo se escribe al crear.
function ModalCamion({ camion, alGuardar, alCerrar }: PropsModal) {
  const [t, setT] = useState<Texto>(inicial(camion));
  const [errores, setErrores] = useState<Errores>({});
  const [apariencia, setApariencia] = useState<Apariencia>({ modelo: camion?.modelo ?? "carga", color: camion?.color ?? COLORES[0].hex });
  const { error, cargando, enviar } = useEnvio(async () => {
    const nuevos = validar(t, camion);
    setErrores(nuevos);
    if (Object.keys(nuevos).length) return;
    const datos = { capacidadPesoKg: Number(t.peso), capacidadVolumenM3: Number(t.volumen), costoPorKm: Number(t.costo), ...apariencia, ...(t.seguro && { vencimientoPoliza: t.seguro }) };
    alGuardar(await (camion ? editarCamion(camion.placa, datos) : crearCamion({ placa: t.placa.trim(), ...datos })));
  });
  return (
    <Modal titulo={camion ? `Editar camión ${camion.placa}` : "Registrar camión"} abierto alCerrar={alCerrar}>
      <form className={estilos.formulario} onSubmit={enviar} noValidate>
        <Campos t={t} errores={errores} cambiar={setT} fijarPlaca={!!camion} />
        <SelectorApariencia valor={apariencia} cambiar={setApariencia} />
        {camion && <p className={estilos.nota}>Los cambios de capacidad aplican a rutas nuevas. El costo por km solo se puede cambiar cuando el camión no tiene rutas pendientes.</p>}
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}>
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={cargando}>{camion ? "Guardar cambios" : "Registrar camión"}</Boton>
        </div>
      </form>
    </Modal>
  );
}

type Acciones = { editar: () => void; noDisponible: () => void; fueraHoy: boolean };

/** Sin `acciones` es solo lectura (la plataforma la usa en el detalle del transportista). */
export function TarjetaCamion({ camion, acciones }: { camion: Camion; acciones?: Acciones }) {
  return (
    <Tarjeta className={estilos.camion}>
      <IlustracionCamion modelo={camion.modelo} color={camion.color} />
      <h2 className={estilos.placa}>{camion.placa}</h2>
      {acciones?.fueraHoy && <Insignia tono="neutro" texto="NO DISPONIBLE" />}
      <dl>
        <div className={estilos.dato}><dt>Capacidad de peso</dt><dd>{kg(camion.capacidadPesoKg)}</dd></div>
        <div className={estilos.dato}><dt>Capacidad de volumen</dt><dd>{m3(camion.capacidadVolumenM3)}</dd></div>
        <div className={estilos.dato}><dt>Costo por km</dt><dd>{`${moneda(camion.costoPorKm)}/km`}</dd></div>
        <div className={estilos.dato}><dt>Seguro vence</dt><dd><Documento vence={camion.vencimientoPoliza} estado={camion.estadoPoliza} /></dd></div>
      </dl>
      {acciones && (
        <div className={estilos.botones}>
          <Boton variante="secundario" aria-label={`Editar ${camion.placa}`} onClick={acciones.editar}>Editar</Boton>
          <Boton variante="secundario" aria-label={`Días no disponibles de ${camion.placa}`} onClick={acciones.noDisponible}>Días no disponibles</Boton>
        </div>
      )}
    </Tarjeta>
  );
}

const reemplazar = (lista: Camion[], c: Camion) =>
  lista.some((x) => x.placa === c.placa) ? lista.map((x) => (x.placa === c.placa ? c : x)) : [...lista, c];

// RF-01.2. Lo guardado se aplica a la lista local, sin volver a pedirla.
export function Flota() {
  const { datos, error, recargar } = useDatos(listarCamiones, []);
  const noDisponible = useNoDisponible();
  const [propios, setPropios] = useState<Camion[] | null>(null);
  const [editando, setEditando] = useState<Camion | null | undefined>(undefined); // null = nuevo
  const toast = useToast();
  const lista = propios ?? datos;
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!lista) return <Cargando />;
  const acciones = (c: Camion) => ({ editar: () => setEditando(c), noDisponible: () => noDisponible.marcar({ placa: c.placa, nombre: c.placa }), fueraHoy: noDisponible.fueraHoy(c) });
  const guardado = (c: Camion) => {
    setPropios(reemplazar(lista, c));
    toast(editando ? "Camión actualizado" : "Camión registrado");
    setEditando(undefined);
  };
  return (
    <div className={estilos.pagina}>
      <header className={cabecera.encabezado}>
        <div><h1>Flota</h1><p>Camiones de la empresa y sus capacidades.</p></div>
        <Boton onClick={() => setEditando(null)}>Registrar camión</Boton>
      </header>
      <div className={estilos.rejilla}>
        {lista.map((c) => <TarjetaCamion key={c.placa} camion={c} acciones={acciones(c)} />)}
      </div>
      {noDisponible.modal}
      {editando !== undefined && <ModalCamion camion={editando} alGuardar={guardado} alCerrar={() => setEditando(undefined)} />}
    </div>
  );
}
