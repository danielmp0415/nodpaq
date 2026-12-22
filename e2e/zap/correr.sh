#!/usr/bin/env bash
# Escaneo de seguridad con OWASP ZAP: pasivo de la app y activo de toda la API, sin sesión y con un usuario de cada rol.
# Guía: e2e/zap/README.md. Uso: ./e2e/zap/correr.sh
# Usa una copia nueva de producción (carga-pruebas, puerto 8180) con los datos de demo, que se borra al terminar:
# nunca toca carga-prod ni desarrollo. Los reportes quedan en e2e/zap/reporte/.
set -euo pipefail
cd "$(dirname "$0")/../.."
reporte=e2e/zap/reporte; rm -rf "$reporte"; mkdir -p "$reporte/entrada"; chmod 777 "$reporte"

# .env de usar y tirar: secretos al azar, sin Google (distancias en línea recta) y sin correo.
export ENV_FILE="$(mktemp)" PUERTO_FRONTEND=127.0.0.1:8180
while IFS= read -r linea; do
  case "$linea" in POSTGRES_PASSWORD=|JWT_SECRET=|CODIGO_ENTREGA_SECRET=) linea+="$(openssl rand -hex 32)" ;; esac
  printf '%s\n' "$linea"
done < produccion.env.example > "$ENV_FILE"
p=(docker compose -p carga-pruebas -f docker-compose.prod.yml --env-file "$ENV_FILE")
# entrada/ lleva tokens de la copia: se borra con ella.
trap '"${p[@]}" down -v >/dev/null 2>&1 || true; rm -rf "$ENV_FILE" "$reporte/entrada"' EXIT
sql() { "${p[@]}" exec -T db sh -c 'psql -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'; }

"${p[@]}" down -v >/dev/null 2>&1
"${p[@]}" up -d --wait --build
{ echo 'SET client_min_messages = warning; TRUNCATE tipo_usuario, tipo_incidencia CASCADE;'; cat db/init/02_plataforma_logistica_seed.sql; } | sql >/dev/null
sql < e2e/zap/sin-limites.sql
until curl -fs http://localhost:8180/api/health >/dev/null; do sleep 1; done

# La API no publica su documentación en producción: se saca del mismo código, aparte.
"${p[@]}" exec -T -e NODE_ENV=development backend node --input-type=module -e '
const { createApp } = await import("/app/dist/app.js");
const s = createApp().listen(3999, async () => {
  process.stdout.write(await (await fetch("http://localhost:3999/docs/openapi.json")).text() + "\n", () => process.exit(0));
});' | grep '^{"openapi"' > "$reporte/entrada/openapi.json"
node e2e/zap/preparar.mjs "$reporte/entrada"

ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' carga-pruebas-frontend-1)"
hosts=(); for h in app anonimo admin-empresa usuario-empresa admin-transportista conductor plataforma; do hosts+=(--add-host "$h:$ip"); done
carpeta="$(pwd -W 2>/dev/null || pwd)/$reporte" # pwd -W: la ruta que Docker entiende en Git Bash (Windows)
inicio=$SECONDS
# En vivo: el log de Docker rota a los 50 MB y el escaneo escribe más.
"${p[@]}" logs -f --no-log-prefix backend > "$reporte/backend.log" 2>&1 & disown
MSYS_NO_PATHCONV=1 docker run --rm --name carga-zap --network carga-pruebas_default "${hosts[@]}" --shm-size 1g \
  -v "$carpeta:/zap/wrk" zaproxy/zap-stable zap.sh -cmd -autorun /zap/wrk/entrada/plan.yaml 2>&1 | tee "$reporte/terminal.txt"
[[ -f "$reporte/reporte-zap.json" ]] || { echo "FALLO: ZAP no dejó reporte; mira $reporte/terminal.txt" >&2; exit 1; }

node e2e/zap/resumen.mjs "$reporte" "$(git rev-parse --short HEAD)" "$(( (SECONDS - inicio) / 60 ))" | tee "$reporte/resumen.txt"
