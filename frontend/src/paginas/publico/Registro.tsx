import { useId, useState, type ChangeEvent } from "react";
import { Plus } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { registrarEmpresa, registrarTransportista } from "../../api/auth";
import { crearCamion } from "../../api/camiones";
import { mensajeDeError } from "../../api/cliente";
import type { NuevoCamion } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Campo } from "../../componentes/Campo";
import { useToast } from "../../componentes/Toast";
import { panelDeRol, useSesion } from "../../sesion/sesion";
import { MedidorClave } from "../../componentes/MedidorClave";
import { MarcoTarjeta, useMostrarClave } from "./Marcos";
import estilos from "./Marcos.module.css";
import registro from "./Registro.module.css";
import { useEnvio } from "../../lib/useEnvio";
import { claveCamion, erroresRegistro, type DatosRegistro, type Errores, type Valores } from "./validarRegistro";

type Enlazar = (nombre: string) => { value: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void; error?: string };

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
        <Campo etiqueta="Razón social" maxLength={150} {...enlazar("razonSocial")} />
        {esEmpresa && <Campo etiqueta="Nombre comercial (opcional)" maxLength={150} {...enlazar("nombreComercial")} />}
        <Campo etiqueta="RNC" maxLength={11} inputMode="numeric" {...enlazar("rnc")} />
        <Campo etiqueta="Persona de contacto" maxLength={100} {...enlazar("contacto")} />
        <Campo etiqueta="Correo de la empresa" type="email" maxLength={120} {...enlazar("correoEmpresa")} />
      </div>
      <p className={registro.seccion}>{esEmpresa ? "Sucursal principal" : "Ubicación"}</p>
      <div className={estilos.fila}>
        {esEmpresa && <Campo etiqueta="Nombre de la sucursal" maxLength={100} {...enlazar("sucursal")} />}
        <Campo etiqueta="Provincia" maxLength={80} {...enlazar("provincia")} />
        {esEmpresa && <Campo etiqueta="Municipio (opcional)" maxLength={80} {...enlazar("municipio")} />}
        <Campo etiqueta="Dirección" maxLength={200} {...enlazar("direccion")} />
      </div>
    </>
  );
}

const ORDINALES = ["Primer camión", "Segundo camión", "Tercer camión"];

type PropsCamiones = { camiones: Valores[]; errores: Errores; cambiar: (i: number, campo: string, valor: string) => void; agregar: () => void };

function Camiones({ camiones, errores, cambiar, agregar }: PropsCamiones) {
  const campo = (i: number, nombre: string, etiqueta: string) => (
    <Campo
      etiqueta={etiqueta} value={camiones[i]?.[nombre] ?? ""} onChange={(e) => cambiar(i, nombre, e.target.value)}
      inputMode={nombre === "placa" ? undefined : "decimal"} maxLength={nombre === "placa" ? 10 : undefined} error={errores[claveCamion(i, nombre)]}
    />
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

function Acceso({ enlazar, valores }: { enlazar: Enlazar; valores: Valores }) {
  const clave = useMostrarClave();
  // Nombre, correo y empresa no deberían formar parte de la clave: zxcvbn los toma como palabras fáciles.
  const datos = [valores.nombreUsuario, valores.email, valores.razonSocial, valores.nombreComercial];
  return (
    <>
      <p className={registro.seccion}>Acceso</p>
      <div className={estilos.fila}>
        <Campo etiqueta="Tu nombre" maxLength={100} autoComplete="name" {...enlazar("nombreUsuario")} />
        <Campo etiqueta="Teléfono (opcional)" type="tel" maxLength={15} autoComplete="tel" {...enlazar("telefono")} />
        <Campo etiqueta="Correo" type="email" maxLength={50} autoComplete="username" {...enlazar("email")} />
        <span />
        <div className={registro.clave}>
          <Campo etiqueta="Contraseña" type={clave.tipo} maxLength={72} autoComplete="new-password" {...enlazar("password")} />
          <MedidorClave clave={valores.password ?? ""} datos={datos} />
        </div>
        <Campo etiqueta="Confirmar contraseña" type={clave.tipo} maxLength={72} autoComplete="new-password" {...enlazar("confirmar")} />
      </div>
      {clave.casilla}
    </>
  );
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

// Lleva el foco al primer campo con error del formulario (tras pintarse los mensajes).
const enfocarPrimerError = () => setTimeout(() => document.querySelector<HTMLElement>("form [aria-invalid='true']")?.focus());

function useRegistrar({ valores, esEmpresa, camiones }: DatosRegistro, hayErrores: boolean, marcarErrores: () => void) {
  const { iniciar } = useSesion();
  const navegar = useNavigate();
  const toast = useToast();
  return async () => {
    if (hayErrores) {
      marcarErrores();
      enfocarPrimerError();
      throw new Error("Revisa los campos marcados en rojo");
    }
    const nuevos = camiones.map(aCamion);
    const r = esEmpresa ? await registrarEmpresa(aEmpresa(valores)) : await registrarTransportista(aTransportista(valores));
    await iniciar();
    if (esEmpresa) return void navegar(panelDeRol(r.rol));
    const fallo = await crearCamiones(nuevos);
    toast(fallo ?? "Tu cuenta quedó pendiente de aprobación", fallo ? "error" : "info");
    void navegar(fallo ? "/transportista/flota" : panelDeRol(r.rol));
  };
}

// Mismo patrón de error que Campo (aria-invalid + mensaje enlazado), para una casilla.
function Terminos({ acepta, alCambiar, error }: { acepta: boolean; alCambiar: (acepta: boolean) => void; error?: string }) {
  const id = `${useId()}-error`;
  return (
    <div>
      <label className={estilos.casilla}>
        <input type="checkbox" checked={acepta} onChange={(e) => alCambiar(e.target.checked)} aria-invalid={error ? true : undefined} aria-describedby={error ? id : undefined} />
        <span>Acepto los <Link to="/terminos" target="_blank" className={estilos.enlace}>términos y condiciones</Link> y he leído la <Link to="/privacidad" target="_blank" className={estilos.enlace}>política de privacidad</Link></span>
      </label>
      {error && <p id={id} role="alert" className={estilos.error}>{error}</p>}
    </div>
  );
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
  const { valores, enlazar: enlazarValor } = useValores();
  const [esEmpresa, setEsEmpresa] = useState(true);
  const [camiones, setCamiones] = useState<Valores[]>([{}]);
  const [acepta, setAcepta] = useState(false);
  // Los errores aparecen al primer intento de enviar y desde ahí se actualizan mientras se corrige.
  const [intentado, setIntentado] = useState(false);
  const datos = { valores, esEmpresa, camiones, acepta };
  const todos = erroresRegistro(datos);
  const errores = intentado ? todos : {};
  const enlazar: Enlazar = (nombre) => ({ ...enlazarValor(nombre), error: errores[nombre] });
  const { error, cargando, enviar } = useEnvio(useRegistrar(datos, Object.keys(todos).length > 0, () => setIntentado(true)));
  const cambiar = (i: number, campo: string, valor: string) =>
    setCamiones((cs) => cs.map((c, k) => (k === i ? { ...c, [campo]: valor } : c)));

  return (
    <MarcoTarjeta ancho="ancha">
      <h1 className={estilos.titulo}>Crear cuenta</h1>
      <form className={estilos.formulario} onSubmit={enviar} noValidate>
        <p className={registro.seccion}>Tipo de cuenta</p>
        <TipoCuenta esEmpresa={esEmpresa} alCambiar={setEsEmpresa} />
        <Organizacion enlazar={enlazar} esEmpresa={esEmpresa} />
        {!esEmpresa && <Camiones camiones={camiones} errores={errores} cambiar={cambiar} agregar={() => setCamiones((cs) => [...cs, {}])} />}
        <Acceso enlazar={enlazar} valores={valores} />
        <Terminos acepta={acepta} alCambiar={setAcepta} error={errores.acepta} />
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <Boton type="submit" cargando={cargando}>Crear cuenta</Boton>
        <p className={estilos.texto}>¿Eres conductor o usuario de una sucursal? Pide tu acceso al administrador de tu empresa.</p>
      </form>
    </MarcoTarjeta>
  );
}
