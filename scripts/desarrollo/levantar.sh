#!/usr/bin/env bash
# Levanta BD, backend, frontend, Prisma Studio y Grafana en segundo plano. Frontend: http://localhost:5173
# Detener sin borrar datos: docker compose stop (o down; solo `down -v` borra la BD).
# Grafana se detiene aparte: docker compose -f docker-compose.observabilidad.yml stop
set -euo pipefail
cd "$(dirname "$0")/../.."

[[ -f .env ]] || { echo "Falta .env: cp .env.example .env"; exit 1; }
docker compose up -d --build
./scripts/aplicar-cambios-bd.sh docker compose
./scripts/desarrollo/db-ui.sh
# Va al final y si falla solo avisa: la app funciona igual sin el panel.
docker compose -f docker-compose.observabilidad.yml up -d || echo "Aviso: Grafana no arrancó; la app sí está levantada." >&2
echo "Frontend: http://localhost:5173 | Backend: http://localhost:3000/health | Grafana: http://localhost:3001/d/carga?var-proyecto=desarrollo"
echo "Logs: docker compose logs -f"
