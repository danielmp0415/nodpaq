# App instalable, vencimiento de licencia y seguro, y línea de tiempo de la devolución

**Por qué:** el conductor no puede añadir la app a su pantalla de inicio; un conductor con la licencia vencida o un camión sin seguro siguen recibiendo rutas; y la línea de tiempo del pedido no muestra cuándo falló la entrega ni cuándo volvió la carga.

## App instalable
- `manifest.webmanifest` con `start_url: /conductor` (a quien no es conductor, la app lo manda a su panel) e íconos PNG: iOS no usa el SVG.

## Vencimientos (RF-05.9)
- BD: se reutiliza `vehiculo.vencimiento_poliza_vehiculo` (ya existía, sin uso) y se agrega `conductor.vencimiento_licencia_conductor`.
- La fecha es obligatoria al registrar en Flota y Conductores, y se puede editar. En el registro público del transportista no se pide: sale como «Falta la fecha».
- Si el documento vence antes del día de la ruta, no se asigna, ni sola ni a mano. El día del vencimiento todavía vale.
- Aviso en «Requiere tu atención» desde 30 días antes, e insignia en Flota y Conductores. Sin correo.
- Sin fecha: sigue recibiendo rutas, con aviso. Las rutas ya asignadas no se quitan solas.

Enfoques considerados:
- **Comparar la fecha al asignar (elegido):** al renovar basta con cambiar la fecha.
- Crear una indisponibilidad al vencer: reutiliza «NO DISPONIBLE», pero necesita un job y hay que borrarla al renovar.

## Línea de tiempo
- Ya mostraba asignado, recogido y entregado. Con una entrega fallida, el último paso pasa a ser «No se pudo entregar» y «Devuelto», con sus fechas (`intento_entrega`).

## Fuera
Número de póliza, fotos de los documentos y el rastreo público (no recibe los datos del intento).
