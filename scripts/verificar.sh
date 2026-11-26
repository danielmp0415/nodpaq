#!/usr/bin/env bash
# Verifica que el proyecto funciona antes de fusionar a main. Sale con error si algo falla.
set -euo pipefail
cd "$(dirname "$0")/.."

# Las pruebas del backend usan la BD de Postgres (crean <POSTGRES_DB>_test), así que va antes.
echo "==> Levantando base de datos"
docker compose up -d --wait db

echo "==> Lint y tests"
(cd backend && npm run lint && npm test)
(cd frontend && npm run lint && npm test)

echo "==> Compilando backend"
(cd backend && npm run build)

echo "==> Compilando frontend"
(cd frontend && npm run build)

echo "==> Levantando contenedores"
docker compose up -d --build

echo "==> Esperando backend + base de datos (/health)"
for i in $(seq 1 30); do
  if curl -fs http://localhost:3000/health | grep -q '"status":"ok"'; then ok=1; break; fi
  sleep 2
done
[[ "${ok:-}" = 1 ]] || { echo "FALLO: /health no respondió ok"; docker compose logs --tail=30 backend; exit 1; }

echo "==> Comprobando frontend"
curl -fs -o /dev/null http://localhost:5173 || { echo "FALLO: frontend no responde"; exit 1; }

echo "OK: todo funciona"
