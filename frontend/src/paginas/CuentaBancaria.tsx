import { useState } from "react";
import { guardarCuentaBancaria, type NuevaCuenta } from "../api/perfil";
import type { CuentaBancariaDTO } from "../api/tipos";
import { Boton } from "../componentes/Boton";
import { Campo } from "../componentes/Campo";
import campo from "../componentes/Campo.module.css";
import { Tarjeta } from "../componentes/Tarjeta";
import { useToast } from "../componentes/Toast";
import { useEnvio } from "../lib/useEnvio";
import estilos from "./Perfil.module.css";

const BANCOS = ["Banco Popular Dominicano", "Banreservas", "Banco BHD", "Scotiabank", "Banco Santa Cruz", "Banco Promerica", "Banesco", "Asociación Popular de Ahorros y Préstamos", "Asociación Cibao de Ahorros y Préstamos"];

type Enlazar = (k: keyof NuevaCuenta) => { value: string; onChange: (e: { target: { value: string } }) => void };

function Campos({ enlazar, existe }: { enlazar: Enlazar; existe: boolean }) {
  return (
    <div className={estilos.rejilla}>
      <Campo etiqueta="Banco" list="bancos-rd" {...enlazar("banco")} />
      <datalist id="bancos-rd">{BANCOS.map((b) => <option key={b} value={b} />)}</datalist>
      <div className={campo.campo}>
        <label htmlFor="tipo-cuenta">Tipo de cuenta</label>
        <select id="tipo-cuenta" {...enlazar("tipo")}>
          <option value="CORRIENTE">Corriente</option>
          <option value="AHORROS">Ahorros</option>
        </select>
      </div>
      <Campo etiqueta={existe ? "Nuevo número de cuenta" : "Número de cuenta"} inputMode="numeric" {...enlazar("numero")} />
      <Campo etiqueta="Titular de la cuenta" {...enlazar("titular")} />
      <Campo etiqueta="Tu contraseña (para confirmar)" type="password" autoComplete="current-password" {...enlazar("password")} />
    </div>
  );
}

// El número no vuelve del backend (solo los últimos 4): para cambiar la cuenta se escribe completo.
function useCuenta(inicial: CuentaBancariaDTO | null) {
  const toast = useToast();
  const [cuenta, setCuenta] = useState(inicial);
  const [v, setV] = useState<NuevaCuenta>({ banco: inicial?.banco ?? "", tipo: inicial?.tipo ?? "CORRIENTE", numero: "", titular: inicial?.titular ?? "", password: "" });
  const enlazar: Enlazar = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  const envio = useEnvio(async () => {
    const perfil = await guardarCuentaBancaria(v);
    setCuenta(perfil.organizacion?.cuentaBancaria ?? null);
    setV({ ...v, numero: "", password: "" });
    toast("Cuenta bancaria guardada");
  });
  return { cuenta, enlazar, ...envio };
}

// Solo el admin del transportista: a esta cuenta se le paga el servicio de sus conductores.
export function CuentaBancaria({ cuenta: inicial }: { cuenta: CuentaBancariaDTO | null }) {
  const { cuenta, enlazar, error, cargando, enviar } = useCuenta(inicial);
  return (
    <Tarjeta className={estilos.seccion}>
      <form className={estilos.formulario} onSubmit={enviar}>
        <h2>Cuenta bancaria</h2>
        {cuenta
          ? <p className={estilos.texto}>{`Pagamos a ${cuenta.banco} · cuenta ${cuenta.tipo.toLowerCase()} terminada en ${cuenta.ultimos4}.`}</p>
          : <p role="status" className={estilos.error}>Registra la cuenta a la que te pagaremos los servicios de tus conductores.</p>}
        <Campos enlazar={enlazar} existe={cuenta !== null} />
        {error && <p role="alert" className={estilos.error}>{error}</p>}
        <div className={estilos.acciones}><Boton type="submit" cargando={cargando}>Guardar cuenta</Boton></div>
      </form>
    </Tarjeta>
  );
}
