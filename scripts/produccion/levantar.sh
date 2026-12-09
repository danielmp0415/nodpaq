#!/usr/bin/env bash
# Levanta producción junto a desarrollo, sin chocar: frontend http://localhost:8080, backend http://localhost:3001
# Detener sin borrar datos: ./scripts/produccion/levantar.sh stop
set -euo pipefail
cd "$(dirname "$0")/../.."

[[ -f .env.production ]] || { echo "Falta .env.production: cp produccion.env.example .env.production"; exit 1; }
prod=(docker compose -p carga-prod -f docker-compose.prod.yml --env-file .env.production)

if [[ "${1:-}" = stop ]]; then "${prod[@]}" stop; exit 0; fi
"${prod[@]}" up -d --build
./scripts/aplicar-cambios-bd.sh "${prod[@]}"
echo "Frontend: http://localhost:8080 | Backend: http://localhost:3001/health"
echo "Logs: docker compose -p carga-prod logs -f"
