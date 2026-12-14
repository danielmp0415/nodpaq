# Mediciones no funcionales (2026-12-13)

Backend aislado (BD e2e), frontend compilado para producción. Distancias: línea recta (sin Google).

- RNF-01 Login: 0.13 s promedio · 0.18 s máximo (n = 10) · meta < 2 s
- RNF-02 Crear pedido: 0.04 s promedio · 0.07 s máximo (n = 10) · meta < 3 s
- RNF-03 Inserción en ruta de 5 o más paradas: 0.04 s promedio · 0.04 s máximo (n = 7) · ruta final de 20 paradas

| Pantalla | Rendimiento | Accesibilidad | Buenas prácticas | SEO |
|---|---|---|---|---|
| login-escritorio | 100 | 100 | 100 | 100 |
| login-movil | 100 | 100 | 100 | 100 |
| pedidos-escritorio | 100 | 100 | 100 | 100 |
| nuevo-pedido-escritorio | 100 | 100 | 100 | 100 |
| rutas-conductor-movil | 100 | 100 | 100 | 100 |
| detalle-ruta-conductor-movil | 100 | 100 | 100 | 100 |
