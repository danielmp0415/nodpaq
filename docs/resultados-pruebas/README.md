# Resultados de las pruebas

Corrida del 2026-12-21 sobre `main` en f852c8e, con la BD sembrada desde `db/init`.

| Carpeta | Qué es | Resultado |
|---|---|---|
| [`e2e/`](e2e/) | Reporte de Playwright: pasos, duración y captura final de cada caso ([`resultado.txt`](e2e/resultado.txt) en texto) | 72 de 72 tests pasan (4,6 min) |
| [`api/`](api/) | Reporte de Newman (caja negra de la API) | 40 peticiones, 0 fallos |
| [`simulacion/`](simulacion/) | Simulación comparativa CP-11 ([`resumen.md`](simulacion/resumen.md) y los pedidos en CSV) | Cumple con 30, 60 y 120 pedidos |

El reporte E2E se ve completo con `cd e2e && npx playwright show-report ../docs/resultados-pruebas/e2e/reporte`;
abriendo `index.html` directo carga la lista de casos y las capturas.

Para actualizarlos: `PLAYWRIGHT_HTML_OUTPUT_DIR=../docs/resultados-pruebas/e2e/reporte ./node_modules/.bin/playwright test` desde `e2e/`,
y copiar `e2e/postman/reporte/index.html` y `e2e/simulacion/reporte/` después de `npm run postman` y `npm run simulacion`.
