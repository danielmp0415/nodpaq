# Prueba de carga con JMeter

Usuarios simultáneos que entran, crean pedidos, los listan y abren el detalle, con pausas de 2 a 5 segundos.
Se mide con 10, 25 y 50 usuarios, 5 minutos cada nivel.

Todo corre en Docker, también JMeter: no hay que instalarlo. Cada nivel usa una copia nueva de producción
(`carga-pruebas`, puerto 8180) con los datos de demo y sin correo ni Google Maps, que se borra al terminar.
No toca `carga-prod` ni desarrollo.

## Antes de empezar

- Docker Desktop abierto y Node instalado. En Windows, usa la terminal **Git Bash**.
- El puerto 8180 libre: no corras `scripts/verificar.sh` a la vez.
- Cierra los programas pesados y conecta el cargador: lo demás que corra en el equipo cambia los tiempos.

## Correrla

Desde la carpeta `desarrollo`:

```bash
git checkout main && git pull
./e2e/carga/correr.sh 30 5
```

Es una prueba corta (5 usuarios, 30 segundos). La primera vez tarda más, porque descarga JMeter y construye las imágenes.
Si termina con una tabla sin fallos, corre la medición completa, de unos 20 minutos:

```bash
./e2e/carga/correr.sh
```

## Qué revisar

| Qué | Meta |
|---|---|
| Fallos en la tabla | 0 |
| Camiones sobrecargados | 0 en los tres niveles |
| p95 de «Crear pedido» con 10 usuarios | Menos de 3000 ms (RNF-02) |
| p95 con 25 y 50 usuarios | Sin meta: se mide y se explica |

«Crear pedido (sin camión ese día)» no es un fallo: la flota de demo se llena algunos días y la API responde 409.

## Qué entregar

La carpeta `e2e/carga/reporte/` (no se sube a git):

- `resumen.txt`: fecha, commit, equipo, comprobaciones y tabla de tiempos.
- `10/`, `25/` y `50/`: el reporte de JMeter (`html/index.html`), el CPU y la memoria (`recursos.csv`) y los logs.

Agrega el modelo del equipo y su procesador, porque `resumen.txt` solo trae lo que Docker tiene asignado.
