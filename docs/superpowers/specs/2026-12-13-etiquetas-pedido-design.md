# Etiquetas imprimibles del pedido

Aprobado por Daniel el 2026-12-13.

**Para qué:** el cliente imprime una etiqueta por bulto y la pega en su carga. El conductor la identifica sin buscar
papeles y baja el riesgo de entregar un bulto a otro cliente.

**Qué se construye**
- Pestaña «Etiquetas» en el detalle del pedido, solo para la empresa cliente y hasta que el pedido se entregue o se cancele.
- Una etiqueta por bulto, con vista previa: logo de FullRoad, `Bulto n de N`, código del pedido, empresa, dirección de entrega, dirección de
  recogida, fecha de recogida, peso y volumen.
- Dos formatos: térmica de 100 × 150 mm (una por página) y hoja carta (4 por hoja).
- El conductor ve la cantidad de bultos junto a la carga, en la parada actual y al confirmar la entrega
  (`paradas[].bultos` en `RutaDTO`).

**Restricciones**
- La etiqueta **nunca** lleva el código de entrega: es la prueba de que recibió la persona correcta.
- Tampoco la placa: al cerrar, la ruta puede pasar a otro camión y la etiqueta pegada quedaría mal.
- Negro sobre blanco, sin fondos ni grises: las térmicas no los imprimen bien.
- La dirección de entrega nunca se recorta. La empresa y la dirección de recogida sí, si son muy largas.
- Un pedido admite hasta 32,767 bultos: las etiquetas se muestran e imprimen en tandas de 100.

**Opciones consideradas**
1. **Página HTML + `window.print()` (elegida):** es lo que ya hace el recibo, sin dependencias y con «Guardar como PDF».
2. PDF en el servidor: agrega una dependencia para lo mismo.
3. Comandos directos a la térmica (ZPL/ESC-POS): depende de la marca y exige instalar un programa.

**Fuera de alcance:** QR para que el conductor escanee y la app valide la parada; rollos de 80 mm.
