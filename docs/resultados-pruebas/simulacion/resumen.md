# CP-11: simulación comparativa

| Pedidos | Escenario | Costo (RD$) | Km | Capacidad ociosa |
|---|---|---|---|---|
| 30 | Individual (mismo camión) | 29,133.8 | 504.0 | 90.1 % |
| 30 | Individual (camión más pequeño) | 25,198.2 | 504.0 | 84.7 % |
| 30 | Consolidado (7 rutas) | 23,079.7 | 391.5 | 80.7 % |
| 60 | Individual (mismo camión) | 75,688.3 | 1,157.3 | 92.1 % |
| 60 | Individual (camión más pequeño) | 57,864.7 | 1,157.3 | 84.9 % |
| 60 | Consolidado (13 rutas) | 52,421.2 | 795.1 | 83.0 % |
| 120 | Individual (mismo camión) | 165,837.7 | 2,435.2 | 92.8 % |
| 120 | Individual (camión más pequeño) | 121,757.6 | 2,435.2 | 83.8 % |
| 120 | Consolidado (15 rutas) | 91,346.2 | 1,345.7 | 75.6 % |

- 30 pedidos: CUMPLE · contra el camión más pequeño: cumple · crear un pedido tardó 67.7 ms como máximo
- 60 pedidos: CUMPLE · contra el camión más pequeño: cumple · crear un pedido tardó 51.3 ms como máximo
- 120 pedidos: CUMPLE · contra el camión más pequeño: cumple · crear un pedido tardó 61.8 ms como máximo

Parámetros del motor (cambian el resultado): {"maxDesvioKm":30,"umbralCierreCapacidad":0.9,"horaCorte":18,"horaMinSalida":6,"horaFinRuta":22,"jornadaInicio":9,"jornadaFin":17,"minutosPorParada":20,"minutosTrasbordo":60,"minutosAtrasoRuta":60,"factorVolumetrico":250}
