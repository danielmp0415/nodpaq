// Opiniones de EJEMPLO para la landing. El prototipo no tiene clientes reales: los autores son las personas
// y empresas ficticias de los datos de prueba (db/init/02_plataforma_logistica_seed.sql) y cada cita habla de
// una función que el prototipo sí tiene. Que son de ejemplo se explica en la defensa y en el documento; en producción se cambian por reseñas reales.

export type Resena = { cita: string; nombre: string; cargo: string; empresa: string; tipo: "Cliente" | "Transportista"; nota: 4 | 5 };

export const RESENAS: readonly Resena[] = [
  {
    cita: "Antes pagábamos un camión entero para mandar seis paletas a Santiago. Ahora el pedido sale con otras cargas y en el recibo vemos exactamente cuánto nos tocó.",
    nombre: "María Rodríguez", cargo: "Administradora", empresa: "Distribuidora Caribe SRL", tipo: "Cliente", nota: 5,
  },
  {
    cita: "Cargamos varilla y cemento, que pesan mucho y ocupan poco. Que el costo se reparta por ton-km nos pareció lo más justo.",
    nombre: "Elena Ruiz", cargo: "Encargada de compras", empresa: "Ferretería Nacional EIRL", tipo: "Cliente", nota: 4,
  },
  {
    cita: "Ya no regreso vacío desde el Cibao: la ruta de vuelta se llena con pedidos de otras empresas.",
    nombre: "Carlos Guzmán", cargo: "Conductor", empresa: "Transportes Duarte SRL", tipo: "Transportista", nota: 5,
  },
  {
    cita: "El aviso de recogida llega un día antes y la hora estimada se cumple. Para medicamentos, eso pesa más que el precio.",
    nombre: "Laura Jiménez", cargo: "Encargada de despachos", empresa: "Farmacéutica Quisqueya SRL", tipo: "Cliente", nota: 5,
  },
  {
    cita: "La app me da las paradas en orden y la hora de cada una. Menos llamadas para coordinar y menos vueltas.",
    nombre: "Héctor Santana", cargo: "Conductor", empresa: "Carga Express del Sur SRL", tipo: "Transportista", nota: 4,
  },
  {
    cita: "Antes de salir ya sé cuánto voy a ganar por la ruta y qué tan lleno va el camión.",
    nombre: "Rafael Núñez", cargo: "Conductor", empresa: "TransVega SRL", tipo: "Transportista", nota: 5,
  },
];
