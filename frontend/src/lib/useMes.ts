import { useSearchParams } from "react-router";
import { mesActual } from "./formato";

const VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Mes del panel en `?mes=AAAA-MM`; sin él, inválido o futuro, el mes actual. */
export function useMes() {
  const [parametros, setParametros] = useSearchParams();
  const actual = mesActual();
  const pedido = parametros.get("mes") ?? "";
  const mes = VALIDO.test(pedido) && pedido <= actual ? pedido : actual;
  const cambiar = (m: string | null) => setParametros((p) => {
    const nuevos = new URLSearchParams(p);
    if (m === null) nuevos.delete("mes");
    else nuevos.set("mes", m);
    return nuevos;
  });
  return { mes, esActual: mes === actual, elegir: (m: string) => cambiar(m), volver: () => cambiar(null) };
}
