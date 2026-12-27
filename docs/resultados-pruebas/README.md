# Resultados de las pruebas

Corrida de `scripts/verificar.sh` del 2026-12-22 sobre f2bcd0f, con la BD sembrada desde `db/init`.

| Archivo | Qué es | Resultado |
|---|---|---|
| [`e2e/resultado.txt`](e2e/resultado.txt) | Playwright: cada caso y su duración | 77 de 77 tests pasan (4,7 min) |
| [`api/resultado.txt`](api/resultado.txt) | Newman: cada petición y sus aserciones | 107 peticiones, 423 de 423 aserciones pasan |
| [`mutacion/resumen.md`](mutacion/resumen.md) | Mutation testing de pagos y cancelación, por archivo (corrida aparte, a mano) | 94,6 % (651 de 688 mutantes) |
| [`lighthouse/resumen.md`](lighthouse/resumen.md) | Lighthouse en 12 pantallas y tiempos de login y pedidos (corrida aparte, a mano) | Cumple: Rendimiento de 93 a 100; lo demás, 100 |
| [`zap/resumen.md`](zap/resumen.md) | Escaneo de seguridad con OWASP ZAP (corrida aparte, 2026-12-26) | 0 alertas Altas reales y 0 errores 5xx, después de corregir un defecto |
| [`simulacion/`](simulacion/) | Simulación comparativa CP-11 ([`resumen.md`](simulacion/resumen.md) y los pedidos en CSV) | Cumple con 30, 60 y 120 pedidos |

Aquí solo va el resumen en texto. Los reportes completos (capturas, detalle de cada petición y cobertura) pesan más y se
guardan fuera del repositorio.

Para generarlos: `./scripts/verificar.sh`. Quedan en `e2e/playwright-report/`, `e2e/postman/reporte/`, `e2e/simulacion/reporte/`,
`backend/coverage/` y `frontend/coverage/`.
