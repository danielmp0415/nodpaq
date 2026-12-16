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

# RNF-05: ruteo/ lee y escribe las tablas de Core solo a través de core/ (por ejemplo pedidos.consultas.ts).
echo "==> Frontera de módulos (RNF-05)"
if grep -rnE "(prisma|tx)\.(pedido|camion|empresa|sucursal|usuario[A-Za-z]*|transportista|conductor|entrega)\b" backend/src/ruteo --include='*.ts' --exclude='*.test.ts'; then
  echo "ruteo/ accede directo a tablas de Core: usa las funciones de core/" >&2; exit 1
fi

# Mac y Windows no distinguen mayúsculas: con Resenas.tsx y resenas.ts, "./Resenas" carga el .ts y la app sale en blanco.
# Linux (la CI) sí las distingue, así que no lo notaría sin esta revisión.
echo "==> Nombres que chocan por mayúsculas"
choques="$(git ls-files | sed -nE 's/\.(ts|tsx|js|jsx|mjs)$//p' | sort -u | awk '{l=tolower($0); if (l in v && v[l]!=$0) print v[l]" <-> "$0; v[l]=$0}')"
[[ -z "$choques" ]] || { echo "FALLO: renombra uno de cada par:"; echo "$choques"; exit 1; } >&2

# E2E (Playwright): backend y frontend propios en 3100/5174 con la BD <POSTGRES_DB>_e2e y Mailpit; no tocan la BD de desarrollo.
echo "==> Pruebas E2E"
# Binarios locales y sin scripts de instalación: npx podría bajar paquetes que no están en el lockfile.
(cd e2e && npm ci --silent --ignore-scripts && ./node_modules/.bin/playwright install chromium && ./node_modules/.bin/playwright test)

# API de caja negra (Postman/Newman): mismo backend aislado en 3100 con la BD recién sembrada; reporte en e2e/postman/reporte/.
echo "==> Pruebas de API (Newman)"
(cd e2e && npm run postman --silent)

# CP-11: el motor debe ganarle al envío individual en costo, km y capacidad ociosa con 30, 60 y 120 pedidos.
echo "==> Simulación comparativa (CP-11)"
(cd e2e && npm run simulacion --silent)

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
# el contenedor corre npm install antes de vite: se espera como al backend
for i in $(seq 1 30); do
  if curl -fs -o /dev/null http://localhost:5173; then front=1; break; fi
  sleep 2
done
[[ "${front:-}" = 1 ]] || { echo "FALLO: frontend no responde"; docker compose logs --tail=30 frontend; exit 1; }

# Producción en paralelo a desarrollo. Proyecto propio y desechable, en puertos que no usa
# carga-prod (8180): funciona aunque producción esté corriendo y nunca toca sus datos.
# /api/health pasa por nginx: prueba también el reenvío al backend.
# Usa .env.example con secretos al azar: en producción el backend rechaza los cortos de ejemplo.
echo "==> Comprobando imágenes de producción"
docker compose -f docker-compose.observabilidad.yml config -q
export ENV_FILE="$(mktemp)" PUERTO_FRONTEND=8180
prod=(docker compose -p carga-verificar-prod -f docker-compose.prod.yml --env-file "$ENV_FILE")
trap '"${prod[@]}" down -v >/dev/null 2>&1 || true; rm -f "$ENV_FILE"' EXIT
sed -E "s/^(JWT_SECRET|CODIGO_ENTREGA_SECRET)=.*/\\1=$(openssl rand -hex 32)/" .env.example > "$ENV_FILE"
"${prod[@]}" up -d --build
for i in $(seq 1 30); do
  if curl -fs http://localhost:8180/api/health | grep -q '"status":"ok"' && curl -fs -o /dev/null http://localhost:8180/login; then prodok=1; break; fi
  sleep 2
done
[[ "${prodok:-}" = 1 ]] || { echo "FALLO: producción no responde"; "${prod[@]}" logs --tail=30; exit 1; }

# El nonce de la CSP debe ser el mismo en la cabecera y en el HTML, y no quedar sin reemplazar: si no, la app sale en blanco.
pagina="$(curl -fsi http://localhost:8180/login)"
nonce="$(sed -nE "s/^Content-Security-Policy:.*script-src 'nonce-([0-9a-f]{32})'.*/\1/p" <<< "$pagina")"
[[ -n "$nonce" && "$pagina" = *"<script type=\"module\""*"nonce=\"$nonce\""* && "$pagina" != *NONCE_CSP* ]] ||
  { echo "FALLO: el nonce de la CSP no coincide con el de index.html"; exit 1; }

echo "OK: todo funciona"
