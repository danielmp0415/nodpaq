#!/usr/bin/env bash
# Abre Prisma Studio (http://localhost:5555) contra la BD de Docker. Requiere ./scripts/desarrollo/levantar.sh antes.
set -euo pipefail
cd "$(dirname "$0")/../.."

set -a; source .env; set +a
[[ -d backend/node_modules ]] || (cd backend && npm ci --ignore-scripts && ./node_modules/.bin/prisma generate)
cd backend
DATABASE_URL="postgresql://$POSTGRES_USER:$POSTGRES_PASSWORD@localhost:5432/$POSTGRES_DB" npm run prisma:studio
