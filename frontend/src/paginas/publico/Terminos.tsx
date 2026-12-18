import type { ReactNode } from "react";
import { Link } from "react-router";
import { MarcoTarjeta } from "./Marcos";
import estilos from "./Marcos.module.css";
import terminos from "./Terminos.module.css";

const ACTUALIZADO = "29 de noviembre de 2026";

export type Seccion = { titulo: string; parrafos: string[] };

const SECCIONES: Seccion[] = [
  {
    titulo: "1. Objeto",
    parrafos: [
      "Estos términos regulan el uso de la Plataforma digital de Optimización Logística (la «Plataforma»), que conecta a empresas que necesitan enviar carga (los «Clientes») con empresas de transporte (los «Transportistas») para compartir camiones en rutas consolidadas dentro de la República Dominicana.",
      "Al marcar la casilla de aceptación y crear una cuenta, la persona que se registra declara que tiene facultad para obligar a la organización que representa y que esta acepta estos términos.",
    ],
  },
  {
    titulo: "2. Cuentas y acceso",
    parrafos: [
      "Los datos del registro (razón social, RNC, contacto y correo) deben ser veraces y mantenerse actualizados. La organización responde por las acciones hechas con las cuentas de sus usuarios, sucursales y conductores.",
      "Las credenciales son personales. Si sospechas un acceso no autorizado, cambia tu contraseña y avísanos. Las cuentas de Transportista quedan pendientes hasta que la Plataforma las aprueba, y pueden ser rechazadas o suspendidas si la información no es correcta.",
    ],
  },
  {
    titulo: "3. Precio y consolidación de carga",
    parrafos: [
      "El precio de cada pedido se calcula por su participación en la ruta compartida, usando el peso cobrable: el mayor entre el peso real y el volumen multiplicado por 250 kg/m³.",
      "Mientras la ruta está abierta, el precio es ESTIMADO: puede subir o bajar cuando otras empresas se suman o salen de la ruta y el recorrido se reoptimiza. Nunca supera el precio de enviar la carga sola en un camión. Al cerrar la ruta, el precio queda FINAL.",
      "La ruta cierra a las 18:00 del día anterior a la recogida o cuando alcanza el 90 % de la capacidad del camión.",
    ],
  },
  {
    titulo: "4. Horarios de recogida",
    parrafos: [
      "La Plataforma sugiere una hora de recogida entre las 9:00 y las 17:00, o el Cliente puede elegir otra. La recogida se garantiza dentro de una ventana de una hora y media antes o después de la hora acordada.",
      "Si ninguna ruta compartida puede cumplir la hora elegida, el pedido va en una ruta nueva al precio del envío individual, y la Plataforma lo avisa antes de confirmar.",
    ],
  },
  {
    titulo: "5. Pagos",
    parrafos: [
      "El cobro se hace al completar la ruta, por la pasarela de pago habilitada. Si el pago no se procesa, la factura queda pendiente de pago y el Cliente debe reintentarlo desde su recibo.",
      "Las facturas se emiten con los datos fiscales registrados por el Cliente.",
    ],
  },
  {
    titulo: "6. Cancelaciones",
    parrafos: [
      "El Cliente puede cancelar un pedido mientras la carga no haya sido recogida. El cargo se calcula sobre el precio vigente, según el tiempo que falte para la hora estimada de recogida: más de 72 h, sin cargo; de 72 a 48 h, 10 %; de 48 a 24 h, 20 %; de 24 a 12 h, 30 %; menos de 12 h con la ruta sin iniciar, 40 %; con la ruta iniciada, 85 %.",
      "Una vez recogida la carga, el pedido no se puede cancelar. El cargo por cancelación se cobra en el momento de cancelar.",
      "Si el destinatario no está, rechaza la carga o la dirección es incorrecta, la carga vuelve al punto de recogida y el envío se cobra completo.",
    ],
  },
  {
    titulo: "7. Obligaciones sobre la carga",
    parrafos: [
      "El Cliente declara con exactitud el peso, el volumen, los bultos y la descripción de la carga, y la entrega embalada para el transporte. No se aceptan mercancías ilícitas, peligrosas sin la autorización correspondiente, perecederas que requieran cadena de frío, animales vivos ni dinero o valores.",
      "Si la carga declarada no coincide con la real, el Transportista puede negarse a recogerla y la Plataforma puede ajustar el precio o aplicar el cargo de cancelación.",
    ],
  },
  {
    titulo: "8. Obligaciones del Transportista",
    parrafos: [
      "El Transportista mantiene sus camiones en condiciones, con la documentación, los seguros y las licencias exigidos por la ley, y asigna conductores habilitados. Cumple el orden y los horarios de la ruta asignada y confirma cada entrega con el código del destinatario.",
    ],
  },
  {
    titulo: "9. Responsabilidad",
    parrafos: [
      "La Plataforma actúa como intermediaria tecnológica: organiza las rutas, calcula los precios y gestiona los cobros. El transporte lo realiza el Transportista, que responde por la carga desde la recogida hasta la entrega conforme a la ley.",
      "La Plataforma no responde por demoras causadas por el tránsito, el clima, cierres de vías u otros hechos fuera de su control, ni por daños derivados de una declaración incorrecta de la carga.",
    ],
  },
  {
    titulo: "10. Datos personales",
    parrafos: [
      "Tratamos los datos de usuarios, direcciones y entregas solo para prestar el servicio, conforme a la Ley 172-13 sobre protección de datos de carácter personal. Las direcciones de los demás clientes de una ruta no se muestran a quien no las necesita.",
      "Puedes pedir el acceso, la rectificación o la cancelación de tus datos escribiendo al soporte de la Plataforma. El detalle está en la Política de privacidad.",
    ],
  },
  {
    titulo: "11. Cambios y ley aplicable",
    parrafos: [
      "Podemos actualizar estos términos; los cambios se publican en esta página con su fecha. Estos términos se rigen por las leyes de la República Dominicana, incluida la Ley 126-02 de comercio electrónico, y cualquier disputa se somete a los tribunales de Santo Domingo.",
    ],
  },
];

type PropsDocumento = { titulo: string; nota: string; secciones: Seccion[]; pie: ReactNode };

/** Página legal pública (términos, privacidad): título, fecha y secciones numeradas. */
export function DocumentoLegal({ titulo, nota, secciones, pie }: PropsDocumento) {
  return (
    <MarcoTarjeta ancho="ancha">
      <h1 className={estilos.titulo}>{titulo}</h1>
      <p className={estilos.texto}>{nota}</p>
      {secciones.map((s) => (
        <section key={s.titulo} className={terminos.seccion}>
          <h2>{s.titulo}</h2>
          {s.parrafos.map((p) => <p key={p}>{p}</p>)}
        </section>
      ))}
      <p className={estilos.texto}>{pie}</p>
    </MarcoTarjeta>
  );
}

export const Terminos = () => (
  <DocumentoLegal
    titulo="Términos y condiciones"
    nota={`Última actualización: ${ACTUALIZADO}. Prototipo académico: estos términos ilustran el servicio y no constituyen un contrato real.`}
    secciones={SECCIONES}
    pie={<>Lee también la <Link to="/privacidad">Política de privacidad</Link>.</>}
  />
);
