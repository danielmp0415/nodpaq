import { Link } from "react-router";
import { DocumentoLegal, type Seccion } from "./Terminos";

const ACTUALIZADO = "14 de diciembre de 2026";

// Debe coincidir con lo que la app guarda de verdad: al agregar un dato personal nuevo, actualizar esta lista.
const SECCIONES: Seccion[] = [
  {
    titulo: "1. Responsable",
    parrafos: [
      "El responsable del tratamiento es el equipo del proyecto de grado que opera la Plataforma Digital de Optimización Logística (la «Plataforma»). Puedes escribirnos por el soporte de la Plataforma para cualquier asunto sobre tus datos.",
      "Tratamos los datos conforme a la Ley 172-13 sobre protección de datos de carácter personal de la República Dominicana.",
    ],
  },
  {
    titulo: "2. Qué datos recogemos",
    parrafos: [
      "Cuenta: nombre, correo, teléfono y contraseña (guardada cifrada, nunca en texto legible). De la organización: razón social, nombre comercial, RNC, persona de contacto y correo.",
      "Operación: direcciones y coordenadas de sucursales, de recogida y de entrega; peso, volumen y descripción de la carga; el nombre, el teléfono y, si lo dan, el correo de quien recibe (el conductor lo usa para llamar y el correo, para enviarle el código de entrega y un enlace de seguimiento que vence 24 horas después de la entrega); la foto de la entrega y, si el conductor reporta una incidencia, la ubicación del camión en ese momento; las calificaciones y comentarios sobre el servicio.",
      "Ubicación del camión: mientras una ruta está en curso y el conductor tiene la app abierta, su teléfono envía la ubicación cada 10 segundos y la app se lo avisa en pantalla. Guardamos solo la última ubicación de la ruta, con su hora, sin historial del recorrido. Fuera de una ruta en curso no se envía nada. Si el conductor no da permiso, la ruta sigue igual.",
      "Pagos: de las tarjetas solo guardamos la marca, los últimos 4 dígitos, el titular y el vencimiento; nunca el número completo ni el CVV. Del Transportista, el banco, el tipo, el número y el titular de la cuenta donde recibe sus pagos.",
      "En tu navegador: guardamos la sesión en una cookie que dura 8 horas y, si eliges «Recordar este dispositivo», un identificador en otra que dura 30 días. No usamos cookies de publicidad ni herramientas de analítica.",
    ],
  },
  {
    titulo: "3. Para qué los usamos",
    parrafos: [
      "Para prestar el servicio: crear y proteger tu cuenta (incluida la verificación en dos pasos), armar y optimizar las rutas compartidas, calcular precios, confirmar recogidas y entregas, resolver incidencias, emitir facturas, cobrar al Cliente y pagar al Transportista.",
      "Para avisarte por correo de lo que pasa con tus pedidos, rutas y pagos. No vendemos tus datos ni los usamos para publicidad.",
    ],
  },
  {
    titulo: "4. Quién los ve",
    parrafos: [
      "Cada organización ve solo sus propios datos. El Transportista y su conductor ven las direcciones, la carga y el nombre de contacto de las paradas que deben atender; los demás clientes de una ruta no ven tus direcciones. La última ubicación del camión la ven, mientras la ruta está en curso, los clientes que tienen un pedido pendiente en ella (solo la ubicación y su hora, sin datos de los demás clientes), el Transportista dueño del camión y el equipo de la Plataforma. El equipo de la Plataforma ve lo necesario para operar, aprobar transportistas y atender reclamos.",
      "Proveedores: Google Maps recibe las direcciones para ubicarlas en el mapa y calcular recorridos, y el proveedor de correo recibe los mensajes que te enviamos. La pasarela de pago de este prototipo es simulada.",
    ],
  },
  {
    titulo: "5. Cuánto tiempo los guardamos",
    parrafos: [
      "Los datos de la cuenta, mientras esté activa. Los pedidos, facturas y liquidaciones, el tiempo que exigen las normas fiscales y comerciales. Las fotos de entrega, mientras hagan falta para atender reclamos sobre el pedido. La ubicación del camión se borra al terminar la ruta (o al pasar la carga a otro camión). Los códigos de verificación y los enlaces para restablecer la contraseña vencen en minutos u horas y no se pueden reutilizar.",
    ],
  },
  {
    titulo: "6. Cómo los protegemos",
    parrafos: [
      "El acceso a cada pantalla depende de tu rol; las contraseñas se guardan cifradas; los intentos repetidos de inicio de sesión, registro o recuperación se bloquean por un tiempo; y puedes activar la verificación en dos pasos. Al restablecer la contraseña se cierran las sesiones abiertas.",
    ],
  },
  {
    titulo: "7. Tus derechos",
    parrafos: [
      "Puedes pedir el acceso a tus datos, su rectificación, su cancelación o oponerte a su uso escribiendo al soporte de la Plataforma. Muchos datos los puedes corregir tú mismo desde tu perfil.",
      "Si cancelas tu cuenta, conservaremos solo lo que la ley obligue a guardar (por ejemplo, las facturas).",
    ],
  },
  {
    titulo: "8. Cambios",
    parrafos: ["Si cambiamos esta política, publicaremos la versión nueva en esta página con su fecha."],
  },
];

export const Privacidad = () => (
  <DocumentoLegal
    titulo="Política de privacidad"
    nota={`Última actualización: ${ACTUALIZADO}. Prototipo académico: esta política describe cómo la Plataforma trata los datos.`}
    secciones={SECCIONES}
    pie={<>Lee también los <Link to="/terminos">Términos y condiciones</Link>.</>}
  />
);
