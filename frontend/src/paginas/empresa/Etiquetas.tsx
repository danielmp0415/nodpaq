import { useState } from "react";
import type { PedidoDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import campo from "../../componentes/Campo.module.css";
import { codigoPedido, fechaLarga, kg, m3 } from "../../lib/formato";
import { useSesion } from "../../sesion/sesion";
import { admiteEtiquetas, usePedido } from "./DetallePedido";
import comun from "./DetallePedido.module.css";
import estilos from "./Etiquetas.module.css";

const FORMATOS = {
  termica: { texto: "Impresora térmica (100 × 150 mm)", pagina: "size: 100mm 150mm; margin: 0" },
  carta: { texto: "Hoja carta (4 por hoja)", pagina: "size: letter; margin: 8mm" },
};
type Formato = keyof typeof FORMATOS;
const POR_TANDA = 100; // un pedido admite hasta 32,767 bultos: todos a la vez congelarían el navegador
const LARGA = 80; // caracteres: desde aquí la dirección (hasta 200) va más pequeña para caber sin recortarse

// Sin el código de entrega (es la prueba de quién recibe) ni la placa (la ruta puede cambiar de camión).
function Etiqueta({ p, empresa, bulto }: { p: PedidoDTO; empresa: string; bulto: number }) {
  return (
    <li className={estilos.etiqueta}>
      <p className={estilos.arriba}><strong>FullRoad</strong><strong>{`BULTO ${bulto} DE ${p.bultos}`}</strong></p>
      <p className={estilos.codigo}>{codigoPedido(p.id)}</p>
      <p className={estilos.empresa}>{empresa}</p>
      <div className={estilos.destino}>
        <p className={estilos.rotulo}>ENTREGAR EN</p>
        <p className={`${estilos.direccion} ${p.destino.direccion.length > LARGA ? estilos.larga : ""}`}>{p.destino.direccion}</p>
        <p>{p.destino.provincia}</p>
      </div>
      <div>
        <p className={estilos.rotulo}>RECOGER EN</p>
        <p className={estilos.origen}>{p.origen.direccion}</p>
      </div>
      <p className={estilos.abajo}>{`${fechaLarga(p.fechaRecogida)} · Total ${kg(p.pesoKg)} · ${m3(p.volumenM3)}`}</p>
    </li>
  );
}

type PropsSelector = { id: string; rotulo: string; valor: string | number; alCambiar: (v: string) => void; opciones: [string | number, string][] };
const Selector = ({ id, rotulo, valor, alCambiar, opciones }: PropsSelector) => (
  <div className={campo.campo}>
    <label htmlFor={id}>{rotulo}</label>
    <select id={id} value={valor} onChange={(e) => alCambiar(e.target.value)}>
      {opciones.map(([v, texto]) => <option key={v} value={v}>{texto}</option>)}
    </select>
  </div>
);

const tandas = (bultos: number) => Array.from({ length: Math.ceil(bultos / POR_TANDA) }, (_, i): [number, string] => {
  const desde = i * POR_TANDA + 1;
  return [desde, `${desde} a ${Math.min(desde + POR_TANDA - 1, bultos)}`];
});

// Una etiqueta por bulto para pegarla en la carga. Se imprime desde el navegador, como el recibo.
export function Etiquetas() {
  const p = usePedido();
  const empresa = useSesion().usuario?.organizacion ?? "";
  const [formato, setFormato] = useState<Formato>("termica");
  const [desde, setDesde] = useState(1);
  if (!admiteEtiquetas(p)) return <section className={comun.tarjeta}><p className={comun.ayuda}>Las etiquetas están disponibles hasta que el pedido se entrega o se cancela</p></section>;
  const cantidad = Math.min(POR_TANDA, p.bultos - desde + 1);
  return (
    <>
      {/* El tamaño del papel no se puede elegir con una clase; `main` pierde su margen para que la etiqueta llene la página. */}
      <style>{`@page { ${FORMATOS[formato].pagina} } @media print { main { padding: 0 !important; } }`}</style>
      <section className={`${comun.tarjeta} ${estilos.controles}`}>
        <div className={estilos.opciones}>
          <Selector id="formato" rotulo="Formato" valor={formato} alCambiar={(v) => setFormato(v as Formato)} opciones={Object.entries(FORMATOS).map(([v, f]) => [v, f.texto])} />
          {p.bultos > POR_TANDA && <Selector id="tanda" rotulo="Bultos" valor={desde} alCambiar={(v) => setDesde(Number(v))} opciones={tandas(p.bultos)} />}
          <Boton onClick={() => window.print()}>{cantidad === 1 ? "Imprimir etiqueta" : `Imprimir ${cantidad} etiquetas`}</Boton>
        </div>
        <p className={comun.ayuda}>Pega una etiqueta en cada bulto, en un lado visible. Al imprimir, elige el mismo tamaño de papel y escala 100 %.</p>
      </section>
      <ul className={`${estilos.hojas} ${estilos[formato]}`} aria-label="Etiquetas">
        {Array.from({ length: cantidad }, (_, i) => <Etiqueta key={desde + i} p={p} empresa={empresa} bulto={desde + i} />)}
      </ul>
    </>
  );
}
