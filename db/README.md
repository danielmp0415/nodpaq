# Base de datos

`init/` tiene el esquema y los datos que comparte el equipo por git:

- `01_plataforma_logistica_3FN.sql` — tablas (diagrama Lucid, hoja "3FN").
- `02_plataforma_logistica_seed.sql` — datos. Las cuentas usan la clave `demo1234`.

Docker ejecuta los dos archivos, en orden, **solo la primera vez**, cuando el volumen
`pgdata` está vacío.

## ¿Se pierden los datos al detener Docker?

No. `docker compose stop`, `down` o reiniciar la computadora los conservan.
Solo se borran con `docker compose down -v` o con `./scripts/desarrollo/db-reiniciar.sh`.

## Levantar la app y ver la BD

```bash
./scripts/desarrollo/levantar.sh            # BD + backend + frontend (http://localhost:5173)
./scripts/desarrollo/db-ui.sh                # Prisma Studio en http://localhost:5555
```

## Compartir mis datos

```bash
./scripts/desarrollo/db-exportar.sh          # vuelca la BD actual en init/02_plataforma_logistica_seed.sql
git diff db/                      # revisar qué cambió
git add db/init/02_plataforma_logistica_seed.sql && git commit -m "chore(db): datos actualizados"
git push
```

## Recibir los datos de otro (después de `git pull`)

```bash
./scripts/desarrollo/db-reiniciar.sh         # borra tu BD local y la recrea desde db/init
```

Ojo: reemplaza tus datos locales. Si tienes datos propios, expórtalos antes y
pónganse de acuerdo sobre cuál versión subir, porque el archivo de datos es uno solo.

## Cambiar el esquema

Edita `01_plataforma_logistica_3FN.sql` (y el diagrama), luego `./scripts/desarrollo/db-reiniciar.sh`.

Para que el cambio llegue a una BD que ya tiene datos (la de producción o la de un compañero) sin
reiniciarla, agrega también un archivo **idempotente** en `db/cambios/` (`CREATE TABLE IF NOT EXISTS`,
`ADD COLUMN IF NOT EXISTS`...). `levantar.sh` de desarrollo y de producción los aplican en cada arranque
(`./scripts/aplicar-cambios-bd.sh`).
Si la BD ya tenía datos que importan, expórtalos antes y ajusta el archivo de datos
a las columnas nuevas.

## Producción (convive con desarrollo)

Corre en la misma máquina sin chocar: frontend http://localhost:8080, backend http://localhost:3001,
y la BD no se publica. Usa su propio proyecto de Docker (`carga-prod`) y sus propios volúmenes,
así que no comparte datos con desarrollo.

```bash
cp produccion.env.example .env.production   # completar con secretos propios
./scripts/produccion/levantar.sh            # construye y levanta
./scripts/produccion/levantar.sh stop       # detiene sin borrar datos
```

La BD de producción arranca solo con el esquema y los catálogos (`produccion/02_catalogos.sql`),
sin datos de demo. El primer admin se crea con la plantilla de abajo, apuntando a producción:

```bash
docker compose -p carga-prod -f docker-compose.prod.yml --env-file .env.production exec -T db \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/crear-usuario.sql
```

## Crear usuarios (Cliente Operador, conductor, admin de plataforma)

No hay pantalla para esto todavía: `db/crear-usuario.sql` es una plantilla comentada.
Copia el archivo, cambia los valores marcados y ejecútalo:

```bash
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/crear-usuario.sql
```
