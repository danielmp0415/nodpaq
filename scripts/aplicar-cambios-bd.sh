#!/usr/bin/env bash
# Aplica db/cambios/*.sql (idempotentes) a la BD de un proyecto de Docker ya levantado.
# El esquema de db/init solo se carga con el volumen vacío: así llegan los cambios a las BD que ya existían.
# Uso: ./scripts/aplicar-cambios-bd.sh docker compose [-p proyecto -f archivo --env-file archivo]
set -euo pipefail
cd "$(dirname "$0")/.."
until "$@" exec -T db sh -c 'pg_isready -h 127.0.0.1 -q'; do sleep 1; done
for f in db/cambios/*.sql; do
  "$@" exec -T db sh -c 'PGOPTIONS="-c client_min_messages=warning" psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$f"
done
