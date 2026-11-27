# Mapa interactivo de la ruta — diseño corto

## Por qué
Hoy `MapaRuta` es una imagen fija de Google Static Maps: no se puede acercar, mover ni tocar,
y no distingue qué parada toca ahora. Se quiere un mapa de uso diario (empresa, transportista,
conductor) que sea interactivo. La vista que "luce" la consolidación (cargas de varias empresas
en una ruta) queda para después.

## Objetivos
- Mapa que se puede acercar y mover, en las 3 pantallas que hoy usan `MapaRuta`
  (`empresa/PlanDeRuta`, `transportista/DetalleRuta`, `conductor/RutaDeHoy`).
- Un marcador numerado por parada (ámbar = propia, verde = ajena, como hoy).
- Tocar una parada abre su detalle: tipo (recogida/entrega), dirección y hora estimada.
  Parada ajena: solo "Parada de otra empresa" + tipo y hora (nunca dirección).
- La parada actual (primera sin `completadaEn`) resaltada; las completadas atenuadas.
- Recorrido en línea recta entre paradas, en orden (como hoy).
- Conductor: botón "Abrir ruta completa en Maps" con las paradas pendientes.
- Botón para ver el mapa en pantalla completa y volver (pedido por el usuario).

## No objetivos
- Trazado por calles reales (Routes/Directions API): queda como mejora posible (opción B).
- Vista de consolidación, posición del camión en vivo, cambios en el backend.

## Anti-objetivos
- Mostrar de una parada ajena más de lo que ya entrega `enmascararPlan` (coordenada aproximada,
  sin dirección).
- Que el mapa atrape el scroll de la página en el móvil (RNF-07).
- Que la app se rompa sin clave de Maps (pruebas, demo sin internet).

## Enfoques considerados
- **A (elegido):** Maps JavaScript API con marcadores, ventana de detalle y línea recta. Costo cero
  extra, solo frontend; el conductor obtiene calles reales con el botón de Google Maps.
- **B:** A + trazado por calles desde el navegador con Routes API. Descartado por ahora: cobra por
  cada apertura del mapa y agrega un punto de falla. Se puede sumar después sin rehacer A.
- **C:** trazado calculado y guardado en el backend. Descartado: toca BD y consolidación para algo
  que el botón de Maps ya resuelve.
- Leaflet/OpenStreetMap descartado: segundo proveedor de mapas además de Google Places.

## Decisiones (mías, corregibles)
- Se reutiliza `lib/google.ts` (`cargarGoogle`), ampliándolo para cargar también `maps` y `marker`.
- Marcadores con `AdvancedMarkerElement` y `mapId: "DEMO_MAP_ID"`
  (`shortcut:` el map ID de demo no admite estilos propios; crear uno real si hace falta estilo).
- `gestureHandling: "cooperative"` (en móvil se mueve con dos dedos; un dedo hace scroll de la página).
- Pantalla completa con un botón propio que pone el contenedor del mapa en `position: fixed; inset: 0`
  (no el control nativo de Google: usa la Fullscreen API, que Safari de iPhone no soporta para
  elementos que no son video). El botón alterna "Pantalla completa" / "Salir", con `aria-pressed`;
  Esc también sale. Al cambiar de tamaño se vuelve a encuadrar.
- Al cargar, el mapa encuadra todas las paradas (`fitBounds`).
- Sin clave o si falla la carga: el mismo aviso de texto de hoy. Se elimina `urlMapaEstatico`
  (con la misma clave, si falla el mapa JS también fallaría la imagen).
- Enlace de Maps: `https://www.google.com/maps/dir/?api=1&destination=<última pendiente>&waypoints=<intermedias>`,
  sin `origin` (Maps usa la ubicación del teléfono). Máximo 9 waypoints: si hay más de 10 pendientes,
  el enlace cubre las próximas 10 (`shortcut:` límite de la URL de Maps).
- Las reglas puras (parada actual, estilo de marcador, URL de Maps) van en funciones aparte con
  sus tests; el componente se prueba con el cargador simulado, como `google.test.ts`.

## Queda al constructor
- Tamaño exacto del mapa y estilos CSS (respetando los tokens actuales).
- Dónde colocar el botón de Maps en `RutaDeHoy` (cerca de "Cómo llegar").
