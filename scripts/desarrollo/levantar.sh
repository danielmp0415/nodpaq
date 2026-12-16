#!/usr/bin/env bash
# Levanta BD, backend, frontend y Prisma Studio en segundo plano. Frontend: http://localhost:5173
# Detener sin borrar datos: docker compose stop (o down; solo `down -v` borra la BD).
set -euo pipefail
cd "$(dirname "$0")/../.."

[[ -f .env ]] || { echo "Falta .env: cp .env.example .env"; exit 1; }
docker compose up -d --build
./scripts/aplicar-cambios-bd.sh docker compose
./scripts/desarrollo/db-ui.sh
echo "Frontend: http://localhost:5173 | Backend: http://localhost:3000/health"
echo "Logs: docker compose logs -f"
