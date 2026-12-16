import { useState } from "react";
import { cotizarPublico, type CotizacionPublica } from "../../api/publico";
import { CIUDADES_RD, ciudad } from "../../datos/ciudades-rd";
import { moneda } from "../../lib/formato";
import { useEnvio } from "../../lib/useEnvio";
import { Pastilla } from "./Pastilla";
import estilos from "./Pruebalo.module.css";

const Lista = ({ rotulo, valor, cambiar }: { rotulo: string; valor: string; cambiar: (v: string) => void }) => (
  <label className={estilos.campo}>{rotulo}
    <select value={valor} onChange={(e) => cambiar(e.target.value)}>{CIUDADES_RD.map((c) => <option key={c.nombre}>{c.nombre}</option>)}</select>
  </label>
);

function Resultado({ r }: { r: CotizacionPublica }) {
  const ahorro = Math.round((1 - r.precioEstimado / r.precioCamion) * 100);
  return (
    <div className={estilos.resultado} aria-live="polite">
      <p className={estilos.precios}><b>{moneda(r.precioEstimado)}</b><s aria-label={`Camión completo: ${moneda(r.precioCamion)}`}>{moneda(r.precioCamion)}</s></p>
      <span className={estilos.barra} aria-hidden="true"><span style={{ width: `${r.participacion * 100}%` }} /></span>
      <p className={estilos.nota}>{`${Math.round(r.distanciaKm)} km · pagas tu parte del camión, compartido con otros pedidos de la ruta`}</p>
      {ahorro > 0 ? <p className={estilos.ahorro}>{`Ahorras ${ahorro} % frente al camión completo`}</p> : <p className={estilos.nota}>Con este peso ocupas el camión completo.</p>}
      <p className={estilos.nota}>Es un estimado: el precio final depende de con quién compartas la ruta.</p>
      <Pastilla to="/registro">Crear cuenta y pedir</Pastilla>
    </div>
  );
}

// Cotiza sin cuenta. Calcula al tocar el botón (no a cada tecla): el servidor limita las cotizaciones por IP.
export function Cotizador() {
  const [origen, setOrigen] = useState("Santo Domingo");
  const [destino, setDestino] = useState("Santiago");
  const [peso, setPeso] = useState("1500");
  const [r, setR] = useState<CotizacionPublica | null>(null);
  const { error, cargando, enviar } = useEnvio(async () => {
    const { lat, lng } = ciudad(origen), d = ciudad(destino);
    setR(await cotizarPublico({ origen: { lat, lng }, destino: { lat: d.lat, lng: d.lng }, pesoKg: Number(peso) }));
  }, () => setR(null));
  return (
    <div className={estilos.panel}>
      <form className={estilos.formulario} onSubmit={enviar}>
        <Lista rotulo="Origen" valor={origen} cambiar={setOrigen} />
        <Lista rotulo="Destino" valor={destino} cambiar={setDestino} />
        <label className={`${estilos.campo} ${estilos.ancho}`}>Peso de tu carga (kg)
          <input type="number" min={1} max={30000} step={1} required inputMode="numeric" value={peso} onChange={(e) => setPeso(e.target.value)} />
        </label>
        <button className={estilos.boton} type="submit" disabled={cargando}>{cargando ? "Calculando…" : "Calcular precio"}</button>
        {error && <p role="alert" className={estilos.error}>{error}</p>}
      </form>
      {r ? <Resultado r={r} /> : <p className={estilos.vacio}>Elige origen, destino y peso para ver cuánto pagarías compartiendo el camión.</p>}
    </div>
  );
}
