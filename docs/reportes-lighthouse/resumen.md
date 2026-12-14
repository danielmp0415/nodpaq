# Mediciones no funcionales (2026-12-09)

Backend aislado (BD e2e), frontend compilado para producción. Distancias: línea recta (sin Google).

- RNF-01 Login: 0.13 s promedio · 0.19 s máximo (n = 10) · meta < 2 s
- RNF-02 Crear pedido: 0.08 s promedio · 0.17 s máximo (n = 10) · meta < 3 s
- RNF-03 Inserción en ruta de 5 o más paradas: 0.07 s promedio · 0.12 s máximo (n = 7) · ruta final de 20 paradas

| Pantalla | Rendimiento | Accesibilidad | Buenas prácticas | SEO |
|---|---|---|---|---|
| login-escritorio | 100 | 100 | 100 | 92 |
| login-movil | 100 | 100 | 100 | 92 |
| pedidos-escritorio | 100 | 100 | 100 | 92 |
| nuevo-pedido-escritorio | 100 | 100 | 100 | 92 |
| rutas-conductor-movil | 100 | 100 | 100 | 92 |
| detalle-ruta-conductor-movil | 100 | 100 | 100 | 92 |
