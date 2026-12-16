#!/usr/bin/env bash
# Prisma Studio (http://localhost:5555) en segundo plano contra la BD de Docker; no abre el navegador.
# Solo en 127.0.0.1: Studio no pide clave, no debe verse desde la red.
# Lo llama levantar.sh; solo hace falta a mano si se cerró. Detener: kill $(lsof -ti tcp:5555)
set -euo pipefail
cd "$(dirname "$0")/../.."

if lsof -ti tcp:5555 >/dev/null; then echo "Prisma Studio ya corre: http://localhost:5555"; exit 0; fi

set -a; source .env; set +a
[[ -d backend/node_modules ]] || (cd backend && npm ci --ignore-scripts && ./node_modules/.bin/prisma generate)
log="${TMPDIR:-/tmp}/prisma-studio.log"
(cd backend && DATABASE_URL="postgresql://$POSTGRES_USER:$POSTGRES_PASSWORD@localhost:5432/$POSTGRES_DB" \
  nohup ./node_modules/.bin/prisma studio --browser none --hostname 127.0.0.1 --port 5555 >"$log" 2>&1 &)

for _ in $(seq 1 30); do
  curl -fs -o /dev/null http://localhost:5555 && { echo "Prisma Studio: http://localhost:5555"; exit 0; }
  sleep 1
done
echo "Prisma Studio no respondió; ver $log" >&2; exit 1
