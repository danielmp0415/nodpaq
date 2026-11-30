import { useState, type ChangeEvent } from "react";
import { Plus } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { registrarEmpresa, registrarTransportista } from "../../api/auth";
import { crearCamion } from "../../api/camiones";
import { mensajeDeError } from "../../api/cliente";
import type { NuevoCamion } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { validarPassword } from "../../lib/password";
import { useToast } from "../../componentes/Toast";
import { panelDeRol, useSesion } from "../../sesion/sesion";
import { MarcoTarjeta, useMostrarClave } from "./Marcos";
import estilos from "./Marcos.module.css";
import registro from "./Registro.module.css";
import { useEnvio } from "../../lib/useEnvio";

type Valores = Record<string, string>;
type Enlazar = (nombre: string) => { value: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void };

const opcional = (s = "") => s.trim() || undefined;

function useValores(): { valores: Valores; enlazar: Enlazar } {
  const [valores, setValores] = useState<Valores>({});
  const enlazar: Enlazar = (nombre) => ({
    value: valores[nombre] ?? "",
    onChange: (e) => setValores((v) => ({ ...v, [nombre]: e.target.value })),
  });
  return { valores, enlazar };
}

const aCamion = (c: Valores): NuevoCamion => ({
  placa: c.placa ?? "",
  capacidadPesoKg: Number(c.peso),
  capacidadVolumenM3: Number(c.volumen),
  costoPorKm: Number(c.costo),
});

function datosComunes(v: Valores) {
  return {
    razonSocial: v.razonSocial ?? "", rnc: v.rnc ?? "", contacto: v.contacto ?? "", correoEmpresa: v.correoEmpresa ?? "",
    nombreUsuario: v.nombreUsuario ?? "", telefono: opcional(v.telefono), email: v.email ?? "", password: v.password ?? "",
    aceptaTerminos: true as const,
  };
}

const aEmpresa = (v: Valores) => ({
  ...datosComunes(v),
  nombreComercial: opcional(v.nombreComercial),
  sucursal: { nombre: v.sucursal ?? "", provincia: v.provincia ?? "", municipio: opcional(v.municipio), direccion: v.direccion ?? "" },
});

const aTransportista = (v: Valores) => ({ ...datosComunes(v), provincia: v.provincia ?? "", direccion: v.direccion ?? "" });

// shortcut: dirección como texto; la Tarea 5 la cambia por CampoDireccion (Google Places)
function Organizacion({ enlazar, esEmpresa }: { enlazar: Enlazar; esEmpresa: boolean }) {
  return (
    <>
      <p className={registro.seccion}>Datos de la organización</p>
      <div className={estilos.fila}>
        <Campo etiqueta="Razón social" {...enlazar("razonSocial")} />
        {esEmpresa && <Campo etiqueta="Nombre comercial (opcional)" {...enlazar("nombreComercial")} />}
        <Campo etiqueta="RNC" maxLength={11} {...enlazar("rnc")} />
        <Campo etiqueta="Persona de contacto" {...enlazar("contacto")} />
        <Campo etiqueta="Correo de la empresa" type="email" {...enlazar("correoEmpresa")} />
      </div>
      <p className={registro.seccion}>{esEmpresa ? "Sucursal principal" : "Ubicación"}</p>
      <div className={estilos.fila}>
        {esEmpresa && <Campo etiqueta="Nombre de la sucursal" {...enlazar("sucursal")} />}
        <Campo etiqueta="Provincia" {...enlazar("provincia")} />
        {esEmpresa && <Campo etiqueta="Municipio (opcional)" {...enlazar("municipio")} />}
        <Campo etiqueta="Dirección" {...enlazar("direccion")} />
      </div>
    </>
  );
}

const ORDINALES = ["Primer camión", "Segundo camión", "Tercer camión"];

type PropsCamiones = { camiones: Valores[]; cambiar: (i: number, campo: string, valor: string) => void; agregar: () => void };

function Camiones({ camiones, cambiar, agregar }: PropsCamiones) {
  const campo = (i: number, nombre: string, etiqueta: string) => (
    <Campo etiqueta={etiqueta} value={camiones[i]?.[nombre] ?? ""} onChange={(e) => cambiar(i, nombre, e.target.value)} />
  );
  return (
    <>
      {camiones.map((_, i) => (
        <fieldset key={i} className={registro.camion}>
          <legend>{ORDINALES[i] ?? `Camión ${i + 1}`}</legend>
          <div className={estilos.fila}>
            {campo(i, "placa", "Placa")}
            {campo(i, "costo", "Costo por km (RD$)")}
            {campo(i, "peso", "Capacidad de peso (kg)")}
            {campo(i, "volumen", "Capacidad de volumen (m³)")}
          </div>
          {i === camiones.length - 1 && (
            <Boton type="button" variante="secundario" className={registro.agregar} onClick={agregar}>
              <Plus size={16} strokeWidth={1.5} aria-hidden="true" />Agregar otro camión
            </Boton>
          )}
        </fieldset>
      ))}
    </>
  );
}

function Acceso({ enlazar }: { enlazar: Enlazar }) {
  const clave = useMostrarClave();
  return (
    <>
      <p className={registro.seccion}>Acceso</p>
      <div className={estilos.fila}>
        <Campo etiqueta="Tu nombre" {...enlazar("nombreUsuario")} />
        <Campo etiqueta="Teléfono (opcional)" maxLength={15} {...enlazar("telefono")} />
        <Campo etiqueta="Correo" type="email" autoComplete="username" {...enlazar("email")} />
        <span />
        <Campo etiqueta="Contraseña" type={clave.tipo} autoComplete="new-password" {...enlazar("password")} />
        <Campo etiqueta="Confirmar contraseña" type={clave.tipo} autoComplete="new-password" {...enlazar("confirmar")} />
      </div>
      {clave.casilla}
    </>
  );
}

function validarCamiones(camiones: NuevoCamion[]) {
  for (const c of camiones) {
    if (!c.placa.trim()) throw new Error("Cada camión necesita su placa");
    if (![c.capacidadPesoKg, c.capacidadVolumenM3, c.costoPorKm].every((n) => n > 0)) throw new Error(`Revisa las capacidades y el costo del camión ${c.placa}`);
  }
}

// Crea los camiones uno a uno; devuelve el primer fallo (la cuenta ya existe, así que no se aborta).
async function crearCamiones(camiones: NuevoCamion[]) {
  let fallo: string | null = null;
  for (const c of camiones) {
    await crearCamion(c).catch((e: unknown) => {
      fallo ??= `Tu cuenta se creó, pero el camión ${c.placa} no se pudo registrar: ${mensajeDeError(e)}`;
    });
  }
  return fallo;
}

type DatosRegistro = { valores: Valores; esEmpresa: boolean; camiones: Valores[]; acepta: boolean };

function useRegistrar({ valores, esEmpresa, camiones, acepta }: DatosRegistro) {
  const { iniciar } = useSesion();
  const navegar = useNavigate();
  const toast = useToast();
  return async () => {
    validarPassword(valores.password ?? "", valores.confirmar ?? "");
    const nuevos = camiones.map(aCamion);
    if (!esEmpresa) validarCamiones(nuevos);
    if (!acepta) throw new Error("Debes aceptar los términos y condiciones para crear la cuenta");
    const r = esEmpresa ? await registrarEmpresa(aEmpresa(valores)) : await registrarTransportista(aTransportista(valores));
    await iniciar(r.token);
    if (esEmpresa) return void navegar(panelDeRol(r.rol));
    const fallo = await crearCamiones(nuevos);
    toast(fallo ?? "Tu cuenta quedó pendiente de aprobación");
    void navegar(fallo ? "/transportista/flota" : panelDeRol(r.rol));
  };
}

function TipoCuenta({ esEmpresa, alCambiar }: { esEmpresa: boolean; alCambiar: (esEmpresa: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label="Tipo de cuenta" className={registro.tipo}>
      <label><input type="radio" name="tipo" checked={esEmpresa} onChange={() => alCambiar(true)} />Cliente</label>
      <label><input type="radio" name="tipo" checked={!esEmpresa} onChange={() => alCambiar(false)} />Transportista</label>
    </div>
  );
}

export function Registro() {
  const { valores, enlazar } = useValores();
  const [esEmpresa, setEsEmpresa] = useState(true);
  const [camiones, setCamiones] = useState<Valores[]>([{}]);
  const [acepta, setAcepta] = useState(false);
  const { error, cargando, enviar } = useEnvio(useRegistrar({ valores, esEmpresa, camiones, acepta }));
  const cambiar = (i: number, campo: string, valor: string) =>
    setCamiones((cs) => cs.map((c, k) => (k === i ? { ...c, [campo]: valor } : c)));

  return (
    <MarcoTarjeta ancho="ancha">
      <h1 className={estilos.titulo}>Crear cuenta</h1>
      <form className={estilos.formulario} onSubmit={enviar}>
        <p className={registro.seccion}>Tipo de cuenta</p>
        <TipoCuenta esEmpresa={esEmpresa} alCambiar={setEsEmpresa} />
        <Organizacion enlazar={enlazar} esEmpresa={esEmpresa} />
        {!esEmpresa && <Camiones camiones={camiones} cambiar={cambiar} agregar={() => setCamiones((cs) => [...cs, {}])} />}
        <Acceso enlazar={enlazar} />
        <label className={estilos.casilla}>
          <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
          <span>Acepto los <Link to="/terminos" target="_blank" className={estilos.enlace}>términos y condiciones</Link> y he leído la <Link to="/privacidad" target="_blank" className={estilos.enlace}>política de privacidad</Link></span>
        </label>
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <Boton type="submit" cargando={cargando}>Crear cuenta</Boton>
        <p className={estilos.texto}>¿Eres conductor o usuario de una sucursal? Pide tu acceso al administrador de tu empresa.</p>
      </form>
    </MarcoTarjeta>
  );
}
