# Mutation testing con Stryker, 2026-12-21

Sobre `backend/src/pagos/` y `cancelacion*.ts`, partiendo de `main` en 8ea99ae. «Antes» es la primera medición; «Después», con los
12 tests que se agregaron por los huecos encontrados. Se midió en tres grupos y solo se repitieron los archivos cuyos tests
cambiaron: el total suma la última medición de cada archivo.

| Archivo | Mutantes | Antes | Después |
|---|---|---|---|
| `core/pedidos/cancelacion.service.ts` | 135 | 83,0 % | 93,3 % |
| `core/pedidos/cancelacion.ts` | 37 | 100,0 % | 100,0 % |
| `pagos/cobros.routes.ts` | 4 | 75,0 % | 75,0 % |
| `pagos/cobros.service.ts` | 102 | 88,2 % | 97,1 % |
| `pagos/comision.ts` | 4 | 100,0 % | 100,0 % |
| `pagos/facturas.routes.ts` | 5 | 80,0 % | 80,0 % |
| `pagos/facturas.service.ts` | 61 | 82,0 % | 95,1 % |
| `pagos/liquidaciones.routes.ts` | 25 | 88,0 % | 88,0 % |
| `pagos/liquidaciones.service.ts` | 134 | 85,1 % | 90,3 % |
| `pagos/ncf.ts` | 10 | 100,0 % | 100,0 % |
| `pagos/pasarela.ts` | 16 | 100,0 % | 100,0 % |
| `pagos/tarjetas.routes.ts` | 38 | 92,1 % | 92,1 % |
| `pagos/tarjetas.service.ts` | 117 | 99,1 % | 99,1 % |
| **Total** | **688** | **89,1 %** (613) | **94,6 %** (651) |

Los 37 que sobreviven, por tipo:

- **Dan el mismo resultado:** `"/"` por `""` en un `Router` de Express, columnas de más en una consulta de Prisma, `?.` o `if`
  sobre algo que siempre existe, guardas repetidas y el signo de la suma de Luhn.
- **No se dan en la práctica:** el valor de respaldo de una sesión sin empresa o de un fallo sin motivo.
- **Solo cambian un texto** del registro de errores o de la documentación de la API.

Otros 2 no cuentan, porque la aplicación ni arranca con ellos. Ninguno se dio por detectado por exceso de tiempo.
