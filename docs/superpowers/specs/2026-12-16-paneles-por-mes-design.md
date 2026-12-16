# Paneles con gráfico por mes y filtro al hacer clic

## Por qué

Los paneles mezclan números "de este mes" con números de todo el historial y no hay
forma de ver el resumen de un mes anterior. Se habla de dinero: el admin de plataforma, el
cliente y el transportista quieren ver lo de un mes concreto (p. ej. "¿cuánto gasté en
octubre?"). La idea es un panel "tipo Power BI": un gráfico por mes que, al hacer clic en
una barra, filtra lo demás.

## Metas

- Cada panel con dinero muestra un gráfico de barras con los **últimos 12 meses** (incluido el actual).
- Clic (o Enter/Espacio con el teclado) en una barra elige ese mes. Las cifras "del mes" pasan a
  ese mes y su rótulo lo nombra ("COMISIÓN DE OCTUBRE").
- "Volver a este mes" quita la selección. Por defecto está elegido el mes actual.
- El mes elegido queda en la URL (`?mes=2026-10`) para recargar o compartir el enlace.

## No metas

- Rangos libres de fechas en los paneles (Cobros ya tiene desde/hasta).
- Filtros cruzados entre varios gráficos, otros tipos de gráfico o exportar.
- Cambiar los números que son **del momento**: pedidos activos, por cobrar, por pagar,
  rutas de hoy, pendientes, avisos de "Requiere tu atención", próxima recogida/salida.
  Se quedan como están; los que estén junto a cifras del mes llevan la nota "ahora".

## Anti-metas

- Que una cifra diga un mes y muestre otro (el rótulo siempre nombra el mes que suma).
- Que el panel de un mes pasado mezcle cifras de hoy sin marcarlas.
- Que el refresco automático de cada minuto devuelva el panel al mes actual.

## Enfoques considerados

1. **Selector de mes (◀ mes ▶)** sin gráfico. Es lo más barato, pero no da la vista de la tendencia.
2. **Rango desde/hasta.** Es más flexible, pero los rótulos se vuelven rangos y es más difícil de leer.
3. **Gráfico por mes con clic para filtrar (elegido).** Muestra la tendencia y filtra con un clic.

Gráficos: **Recharts** (decisión del usuario, por si después hace falta un panel más complejo).
Se descartó dibujarlos a mano porque cada tipo de gráfico nuevo sería trabajo propio.

## Pestañas del gráfico y dona de pedidos (decisión del usuario)

- El gráfico de barras tiene pestañas para elegir qué mide: **Pedidos | Rutas | Ingresos**. Cada
  pestaña muestra sus 12 meses. Cambiar de pestaña no cambia el mes elegido.
- En la pestaña **Pedidos**, al lado de las barras va un **gráfico circular (dona)**: los pedidos
  del mes elegido por estado, con los **activos de ahora** en el centro ("12 activos").
- Las pestañas por panel (decisión de Claude, revisable):

| Panel | Pedidos | Rutas | Ingresos |
|---|---|---|---|
| Plataforma | pedidos creados en el mes | rutas con `fechaSalida` en el mes | comisión y cobrado |
| Cliente (admin y sucursal) | sus pedidos creados en el mes | — | gasto y ahorro |
| Transportista (Ganancias) | — | sus rutas completadas en el mes | pagado |

  Si un panel tiene una sola pestaña, no se muestran las pestañas.
- Los totales de ahorro que son de todo el historial ("Ahorro generado" en plataforma, "Ahorro
  acumulado" en cliente) se quedan históricos y llevan la etiqueta "(histórico)" (decisión del usuario).

## Cifras por panel (decisión de Claude, revisable)

| Panel | Barras por mes | Cifras que siguen al mes elegido |
|---|---|---|
| Plataforma (`/plataforma`) | Comisión y cobrado a clientes (dos series) | "Comisión de X", "Cobrado en X" (con su cuenta de pagos y el enlace a Cobros › Pagados) |
| Cliente admin (`/empresa`) | Gasto y ahorro (dos series) | "Gasto de X" con su ahorro; columnas gasto/ahorro de la tabla por sucursal |
| Cliente de sucursal (`/empresa`, rol CLIENTE) | Gasto y ahorro de sus propios pedidos | Tarjeta nueva "Gasto de X" con su ahorro (hoy no la tiene) |
| Transportista (`/transportista/ganancias`) | Pagado por mes | "Pagado en X" |

Definiciones (las mismas que hoy, aplicadas a un mes cualquiera):
- **Comisión:** `liquidacion.comision` de las rutas con `fechaSalida` dentro del mes.
- **Cobrado:** pagos `APROBADO` con `fecha` dentro del mes (suma y cuenta).
- **Gasto / ahorro:** pedidos no cancelados con `creadoEn` dentro del mes: suma de `precioCotizado`
  y de `precioIndividual − precioCotizado`.
- **Pagado al transportista:** liquidaciones `PAGADA` con `fecha` dentro del mes.
- "Dentro del mes" es `[día 1 del mes, día 1 del mes siguiente)`. Hoy la comisión del mes usa solo
  `fechaSalida >= inicioDeMes` sin tope, así que las rutas programadas para el mes siguiente ya
  suman en el actual. Con el tope, la cifra de este mes puede bajar: es la corrección esperada
  (decisión de Claude).
- Los meses se cuentan en la hora de República Dominicana: en el servidor con `inicioDeMes` (hora
  local), y en el navegador con `diaLocal` (`America/Santo_Domingo`) de `lib/formato.ts`.

## Cómo se construye

**Backend**
- `GET /panel/plataforma` y `GET /panel/empresa` aceptan `?mes=AAAA-MM`. Sin `mes` es el
  mes actual. Se valida con zod: un formato inválido o un mes futuro da 400. Un mes de hace más de
  12 meses se acepta.
- Ambas respuestas suman `serie: { mes: "AAAA-MM", ... }[]` con los 12 meses que terminan en el
  **mes actual** (no en el elegido), sin huecos: un mes sin datos va en 0.
  - Plataforma: `{ mes, pedidos, rutas, comision, cobrado }`. Cliente: `{ mes, pedidos, gasto, ahorro }`.
  - Además, `pedidosPorEstado: { estado, n }[]` del mes elegido (pedidos con `creadoEn` en el mes),
    para la dona. Los activos del centro son `pedidosActivos`, que ya existe.
  - Transportista: la serie de rutas sale de las liquidaciones (una por ruta completada), agrupadas
    por mes de su ruta. Si `LiquidacionDTO` no trae la fecha de la ruta, se agrega al DTO.
  - La base agrupa por mes (`date_trunc('month', …)` con `$queryRaw`, o `groupBy` por día y se
    junta en JS). El constructor elige; el resultado tiene que ser una consulta por serie, no 12.
- Las cifras del mes (`comisionMes`, `cobradoMes`, `cobrosMes`, `gastoMes`, `ahorroMes`,
  `porSucursal[].gastoMes/ahorroMes`) usan el mes pedido. El resto no cambia.
- Transportista: sin cambios en el backend. `GET /liquidaciones` ya trae todo y Ganancias
  arma la serie y filtra en el navegador. La tabla de liquidaciones también sigue al mes: muestra
  las PAGADAS de ese mes y siempre las PENDIENTES, que son del momento y no tienen `fecha` de pago
  (decisión de Claude). `shortcut:` hacerlo en el backend si las liquidaciones llegan a miles.

**Frontend**
- Se agrega `recharts` a `frontend/package.json`.
- `GraficoPedidos` (dona): Recharts `PieChart` con `innerRadius`, leyenda con nombre y cuenta por
  estado (texto, para que no dependa del color) y el total de activos en el centro.
- Un componente compartido `GraficoMensual` (`componentes/`) recibe la serie, la lista de series
  (clave, nombre y color), el mes elegido y `elegir(mes)`. Muestra barras agrupadas, un eje X con
  el mes corto (`ene`, `feb`…), un eje Y en `moneda` compacta, un tooltip con `moneda` y la barra
  del mes elegido resaltada (el resto atenuado).
- Accesibilidad: además del SVG, una fila de botones de mes (o los ticks del eje como botones)
  con `aria-pressed`, para que se pueda elegir con el teclado y los lectores de pantalla.
  El gráfico lleva `role="img"` y `aria-label` con un resumen.
- Colores: los de la marca según la memoria de colores (el vino solo en el nav). Dentro del panel se
  juega con la intensidad del amarillo y los neutros; la segunda serie va en un tono más claro de la
  misma familia. Tiene que verse en modo claro y oscuro.
- Estado del mes: `useSearchParams` (`?mes=`), como `?vista=` en Liquidaciones/Cobros. La carga
  del panel depende del mes: `useDatos(() => obtenerPanel(mes), [mes])`. `useRecargarCada` sigue
  igual y recarga el mes elegido.
- "Volver a este mes" solo aparece si el mes elegido no es el actual.
- Rótulos: `nombreMes()` recibe el mes elegido. Junto a una cifra del momento que esté cerca de
  las del mes, se agrega "ahora" (p. ej. "POR COBRAR (AHORA)").

**Tests**
- Backend (`tests/panel.test.ts`): la serie tiene 12 meses con ceros en los vacíos, `?mes=` mueve
  las cifras del mes, `?mes=` inválido o futuro da 400 y las cifras del momento no cambian con `?mes=`.
- Frontend: hacer clic en el mes cambia los rótulos y la URL y vuelve a pedir el panel con `?mes=`;
  "Volver a este mes"; Ganancias filtra por mes. En jsdom Recharts mide 0 px: se le da un tamaño
  fijo al contenedor en los tests (o `ResizeObserver` simulado) para que dibuje.
- Cobertura ≥ 80 % y lint en cero, como siempre.

## Lo que queda al constructor

- La consulta exacta por mes (`$queryRaw` o agrupar en JS).
- El tono exacto de los colores dentro de la paleta de marca.
- Si los botones de mes accesibles van aparte o como ticks del eje.
- La altura del gráfico (unos 200–240 px) y cómo se ve en el teléfono (puede mostrar menos meses
  con scroll horizontal).
