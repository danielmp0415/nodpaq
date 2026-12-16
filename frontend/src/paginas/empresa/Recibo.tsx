import { useEffect, useState } from "react";
import { nuloSi } from "../../api/cliente";
import { obtenerFactura } from "../../api/pedidos";
import type { FacturaDTO } from "../../api/tipos";
import { Boton } from "../../componentes/Boton";
import { Insignia, type Tono } from "../../componentes/Insignia";
import { useToast } from "../../componentes/Toast";
import { useDatos } from "../../lib/useDatos";
import { ErrorAlCargar } from "../Errores";
import { codigoPedido } from "../../lib/formato";
import { usePedido } from "./DetallePedido";
import { DocumentoFactura } from "./Factura";
import { PasarelaPago } from "./PasarelaPago";
import comun from "./DetallePedido.module.css";
import estilos from "./Recibo.module.css";
import { Cargando } from "../../componentes/Cargando";

const ESTADOS_PAGO: Record<FacturaDTO["estado"], { tono: Tono; texto: string }> = {
  EMITIDA: { tono: "neutro", texto: "SE COBRA AL COMPLETAR LA RUTA" },
  PAGADA: { tono: "exito", texto: "PAGADA" },
  PENDIENTE_PAGO: { tono: "peligro", texto: "PAGO PENDIENTE" },
  ANULADA: { tono: "neutro", texto: "ANULADA" },
};

// Cobro al completar la ruta; si la pasarela lo rechazó, el cliente reintenta desde la pasarela simulada.
function Pago({ factura, alPagar }: { factura: FacturaDTO; alPagar: () => void }) {
  const { id } = usePedido();
  const toast = useToast();
  const [abierta, setAbierta] = useState(false);
  const estado = ESTADOS_PAGO[factura.estado];
  const terminar = (f: FacturaDTO) => {
    setAbierta(false);
    if (f.estado === "PAGADA") toast("Pago aprobado");
    else toast("El pago fue rechazado: la factura sigue pendiente", "error");
    alPagar();
  };
  return (
    <section className={estilos.pago}>
      <Insignia tono={estado.tono} texto={estado.texto} />
      {factura.pago && <span className={estilos.tenue}>{`Último intento: ${factura.pago.metodo}`}</span>}
      {factura.estado === "PENDIENTE_PAGO" && <Boton onClick={() => setAbierta(true)}>Reintentar pago</Boton>}
      {abierta && <PasarelaPago pedidoId={id} factura={factura} alCerrar={() => setAbierta(false)} alTerminar={terminar} />}
    </section>
  );
}

// El navegador nombra el PDF con el título de la pestaña: uno propio por factura.
function useTituloFactura(f: FacturaDTO | null | undefined) {
  useEffect(() => {
    if (!f) return;
    const antes = document.title;
    document.title = `Factura ${f.numero} ${codigoPedido(f.pedido.id)}`;
    return () => { document.title = antes; };
  }, [f]);
}

// 09c: la factura existe cuando la ruta cierra (antes el backend responde 409). Sin PDF propio: se imprime.
export function Recibo() {
  const { id } = usePedido();
  const { datos, error, recargar } = useDatos(() => nuloSi(409, obtenerFactura(id)).then((factura) => ({ factura })), [id]);
  useTituloFactura(datos?.factura);
  if (error) return <ErrorAlCargar mensaje={error} reintentar={recargar} />;
  if (!datos) return <Cargando />;
  if (!datos.factura) return <section className={comun.tarjeta}><p className={comun.ayuda}>El recibo se emite cuando la ruta cierra</p></section>;
  return (
    <div className={estilos.recibo}>
      <DocumentoFactura f={datos.factura} />
      <div className={estilos.lado}>
        <Pago factura={datos.factura} alPagar={recargar} />
        <Boton variante="secundario" onClick={() => window.print()}>Imprimir</Boton>
      </div>
    </div>
  );
}
