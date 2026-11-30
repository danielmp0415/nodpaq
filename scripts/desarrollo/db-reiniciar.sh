#!/usr/bin/env bash
# Borra la BD local y la vuelve a crear desde db/init (lo que está en git).
# Úsalo después de un git pull que traiga cambios en db/init.
set -euo pipefail
cd "$(dirname "$0")/../.."

if [[ "${1:-}" != "--si" ]]; then
  echo "Esto BORRA los datos locales de la BD y los reemplaza por los de db/init."
  echo "Si tienes datos que quieres conservar, primero: ./scripts/desarrollo/db-exportar.sh"
  read -r -p "¿Continuar? (s/N) " respuesta
  [[ "$respuesta" = "s" ]] || { echo "Cancelado."; exit 0; }
fi

docker compose up --no-start db # asegura que exista el contenedor para leer su volumen
contenedor="$(docker compose ps -a -q db)"
volumen="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}' "$contenedor")"
docker compose rm --stop --force db
docker volume rm "$volumen"
docker compose up -d db

echo "Esperando a que la BD cargue db/init..."
for _ in $(seq 1 60); do
  if docker compose exec -T db sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" -h 127.0.0.1' >/dev/null 2>&1; then
    echo "OK: BD recreada desde db/init."
    exit 0
  fi
  sleep 1
done
echo "FALLO: la BD no respondió; revisa 'docker compose logs db'"
exit 1
