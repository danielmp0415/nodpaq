# Mediciones no funcionales (2026-12-22)

Backend aislado (BD e2e), frontend compilado para producción. Distancias: línea recta (sin Google).

- RNF-01 Login: 0.13 s promedio · 0.17 s máximo (n = 10) · meta < 2 s
- RNF-02 Crear pedido: 0.04 s promedio · 0.08 s máximo (n = 10) · meta < 3 s
- RNF-03 Inserción en ruta de 5 o más paradas: 0.04 s promedio · 0.04 s máximo (n = 7) · ruta final de 20 paradas

| Pantalla | Rendimiento | Accesibilidad | Buenas prácticas | SEO |
|---|---|---|---|---|
| landing-con-intro-escritorio | 100 | 100 | 100 | 100 |
| landing-con-intro-movil | 100 | 100 | 100 | 100 |
| landing-escritorio | 100 | 100 | 100 | 100 |
| landing-movil | 100 | 100 | 100 | 100 |
| login-escritorio | 100 | 100 | 100 | 100 |
| login-movil | 93 | 100 | 100 | 100 |
| panel-empresa-escritorio | 99 | 100 | 100 | 100 |
| panel-transportista-escritorio | 99 | 100 | 100 | 100 |
| panel-plataforma-escritorio | 97 | 100 | 100 | 100 |
| panel-conductor-movil | 96 | 100 | 100 | 100 |
| pedidos-escritorio | 99 | 100 | 100 | 100 |
| nuevo-pedido-escritorio | 99 | 100 | 100 | 100 |
| rutas-conductor-movil | 93 | 100 | 100 | 100 |
| detalle-ruta-conductor-movil | 95 | 100 | 100 | 100 |

Versión 36146d6. Metas: Accesibilidad y Buenas prácticas de 90 o más, Rendimiento de 70 o más. Las 14 mediciones cumplen.

- Cada pantalla se mide en un navegador nuevo, con la caché vacía, como en una primera visita.
- La landing se mide dos veces. Con la intro, Lighthouse termina durante la animación y no llega al contenido; por eso
  también se mide sin ella, con «reducir movimiento» activado, que es la medición que vale para su accesibilidad.
- El Rendimiento varía unos puntos entre corridas (el detalle de ruta dio 91 y 95 el mismo día).
- **Límites:** todo corre en un mismo equipo y sin Google Maps, así que el mapa no se carga. El panel del conductor se midió
  sin ruta para hoy. Los tiempos con distancias reales de Google son los del 2026-12-13, en
  [`reportes-lighthouse/resumen-google-maps.md`](../../reportes-lighthouse/resumen-google-maps.md).

Para repetirlo: `cd e2e && npm run mediciones`. Los reportes HTML de Lighthouse quedan en `e2e/mediciones/reporte/`.
