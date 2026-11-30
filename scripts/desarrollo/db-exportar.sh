#!/usr/bin/env bash
# Guarda los datos actuales de la BD en db/init/02_plataforma_logistica_seed.sql
# para compartirlos por git. Después: revisar el diff, commit y push.
set -euo pipefail
cd "$(dirname "$0")/../.."
destino=db/init/02_plataforma_logistica_seed.sql
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT

docker compose exec -T db sh -c \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --data-only --column-inserts --no-owner --no-privileges' \
  > "$tmp"

# Un volcado vacío o fallido no debe pisar los datos compartidos.
grep -q '^INSERT INTO' "$tmp" || { echo "FALLO: el volcado no trae datos; no se cambió $destino"; exit 1; }

{
  echo "-- Datos de la Plataforma Digital de Optimización Logística."
  echo "-- Generado con ./scripts/desarrollo/db-exportar.sh el $(date '+%Y-%m-%d %H:%M')."
  echo "-- Docker lo ejecuta después de 01_plataforma_logistica_3FN.sql al crear la BD."
  # Vaciar antes de cargar, para poder aplicarlo sobre una BD con datos (tests/seed.test.ts). Va antes del volcado,
  # que deja search_path vacío; CASCADE alcanza también las tablas sin filas.
  tablas=$(grep -o '^INSERT INTO public\.[a-z_]*' "$tmp" | sed 's/^INSERT INTO //' | sort -u | paste -sd, -)
  echo "TRUNCATE TABLE $tablas RESTART IDENTITY CASCADE;"
  # pg_dump reciente agrega \restrict/\unrestrict: solo psql los entiende y prisma db execute (tests) falla.
  grep -v '^\\\(un\)\{0,1\}restrict ' "$tmp"
} > "$destino"
echo "OK: datos guardados en $destino. Revisa 'git diff' y haz commit para compartirlos."
