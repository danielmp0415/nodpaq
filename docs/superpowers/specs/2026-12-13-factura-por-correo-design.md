# Factura por correo al entregar

Aprobado por Daniel el 2026-12-13.

**Para qué:** al entregar su pedido, el cliente recibe la factura sin entrar a la app y la puede guardar o reenviar.

**Qué se construye**
- El correo «Tu pedido PED-0142 fue entregado» lleva adjunto `Factura REC-0142 PED-0142.pdf`, además de la foto si existe.
- El PDF es la misma factura que se ve en el pedido, pestaña Recibo: mismos datos, textos, colores y fuentes.
- El texto del correo dice el número, el total y que el cobro se hace cuando el camión completa la ruta.

**Restricciones**
- Un solo correo por entrega, a quien creó el pedido (RF-06.2).
- La entrega nunca depende de la factura: si el PDF falla, se registra el error y el aviso sale sin ella.
- La factura se envía al entregar, antes del cobro: no dice si está pagada, igual que el documento de la app.
- El diseño vive en dos sitios (`Factura.tsx` y `factura.pdf.ts`): un cambio va en los dos.

**Opciones consideradas**
1. **PDF con pdfkit (elegida):** librería solo de JavaScript, unos 100 ms por factura; hay que repetir el diseño.
2. Chromium en el servidor imprimiendo la página: un solo diseño, pero suma cientos de MB a la imagen de producción.
3. El desglose en el cuerpo del correo: sin dependencias, pero no sirve como documento.

**Fuera de alcance:** botón para descargar el PDF en la app, segundo correo al cobrarse y reenvío manual.
