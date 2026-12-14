# Pruebas de API con Postman y Newman

Pruebas de caja negra de la API (plan de pruebas, WBS 1.6.3). La colección recorre la API desde fuera, como
cualquier cliente: no conoce el código ni la base de datos.

| Carpeta | Qué prueba |
|---|---|
| 01 Salud | La API y la base de datos responden |
| 02 Autenticación | Login de los cinco roles; clave incorrecta, sin token y token falso → 401; el perfil no expone la clave |
| 03 Ciclo del pedido | Cotizar, crear (confirmación en menos de 3 s, RNF-02), consultar, listar, plan de ruta, factura antes del cierre, panel, cancelar gratis y cancelar dos veces |
| 04 Consultas por rol | Rutas, flota, conductores y liquidaciones del transportista; rutas del conductor sin precios; panel y listados de la plataforma |
| 05 Permisos y alcance (RNF-08) | Otra empresa recibe 404 con un pedido ajeno; un rol sin permiso recibe 403 |
| 06 Validación de datos | Datos inválidos → 400 con el campo señalado; un precio enviado por el cliente se ignora |

Todas las peticiones comprueban además que responden JSON y en menos de 2 s (RNF-01).

## Correrla por línea de comandos (Newman)

```bash
cd e2e && npm run postman
```

Levanta un backend propio en el puerto 3100 con la base `<POSTGRES_DB>_e2e` recién sembrada (como Playwright),
corre la colección y lo apaga. Necesita la base de datos de Docker arriba (`docker compose up -d db`).
El reporte HTML queda en `e2e/postman/reporte/index.html`: es la evidencia para el informe.
También corre en `scripts/verificar.sh` y en la CI, así que un cambio que rompa el contrato de la API no entra a `main`.

Por seguridad, aquí Newman corre sin `faker` y con un `csv-parse` más nuevo que el suyo (`overrides` en `e2e/package.json`).
Por eso la colección no puede usar las variables `{{$random...}}` ni datos de un CSV; `{{$guid}}`, `{{$timestamp}}` y los datos en JSON sí funcionan.

## Abrirla en la app de Postman

1. **Import** → elige `carga-compartida.postman_collection.json` y `docker-local.postman_environment.json`.
2. Levanta el sistema de desarrollo: `./scripts/desarrollo/levantar.sh` (API en http://localhost:3000).
3. Arriba a la derecha, elige el entorno **Docker local**.
4. En la colección, **Run** → **Run Carga compartida — API**. Las peticiones dependen del orden: los logins guardan los
   tokens (los sacan de la cabecera `Set-Cookie`) y "Crear pedido" guarda `pedidoId`. Si corres una sola petición suelta, corre antes los logins.
5. Para la evidencia: captura el resumen del Runner (peticiones y pruebas en verde) y alguna petición abierta con su
   pestaña **Test Results**.

Contra Docker local la colección usa tu base de desarrollo: crea dos pedidos y los cancela (gratis, la recogida es
en 10 días hábiles). Si cambiaste la clave de alguna cuenta de demo, ajusta las variables del entorno.

## Editarla

La colección es el archivo JSON. Se puede editar en la app de Postman y exportarla otra vez
(**Export** → Collection v2.1) sobre el mismo archivo.
