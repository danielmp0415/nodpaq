#!/usr/bin/env bash
# Prueba de carga con JMeter: usuarios simultáneos que entran, crean pedidos y los consultan. Guía: e2e/carga/README.md
# Uso: ./e2e/carga/correr.sh [segundos] [usuarios...]   (por defecto 300 s con 10, 25 y 50)
# Cada nivel usa una copia nueva de producción (carga-pruebas, puerto 8180) con los datos de demo, que se borra al
# terminar: nunca toca carga-prod ni desarrollo. Los reportes quedan en e2e/carga/reporte/.
set -euo pipefail
cd "$(dirname "$0")/../.."
segundos="${1:-300}"; shift || true
niveles=("$@"); (( ${#niveles[@]} )) || niveles=(10 25 50)
reporte=e2e/carga/reporte; mkdir -p "$reporte"
resumen="$reporte/resumen.txt"
anotar() { tee -a "$resumen"; }

# .env de usar y tirar: secretos al azar, sin Google (distancias en línea recta) y sin correo.
export ENV_FILE="$(mktemp)" PUERTO_FRONTEND=127.0.0.1:8180
while IFS= read -r linea; do
  case "$linea" in POSTGRES_PASSWORD=|JWT_SECRET=|CODIGO_ENTREGA_SECRET=) linea+="$(openssl rand -hex 32)" ;; esac
  printf '%s\n' "$linea"
done < produccion.env.example > "$ENV_FILE"
p=(docker compose -p carga-pruebas -f docker-compose.prod.yml --env-file "$ENV_FILE")
trap '"${p[@]}" down -v >/dev/null 2>&1 || true; rm -f "$ENV_FILE"' EXIT
sql() { "${p[@]}" exec -T db sh -c 'psql -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'; }

{
  echo "Fecha: $(date '+%Y-%m-%d %H:%M') · commit $(git rev-parse --short HEAD) · $segundos s por nivel"
  docker info --format 'Equipo: {{.OperatingSystem}}, {{.NCPU}} CPU, {{.MemTotal}} bytes de memoria para Docker'
} > "$resumen"
cat "$resumen"
docker build -q -t carga-jmeter e2e/carga >/dev/null
"${p[@]}" build
for n in "${niveles[@]}"; do
  echo "==> $n usuarios durante $segundos s"
  salida="$reporte/$n"; rm -rf "$salida"; mkdir -p "$salida"
  "${p[@]}" down -v >/dev/null 2>&1
  "${p[@]}" up -d --wait
  { echo 'SET client_min_messages = warning; TRUNCATE tipo_usuario, tipo_incidencia CASCADE;'; cat db/init/02_plataforma_logistica_seed.sql; } | sql >/dev/null
  until curl -fs http://localhost:8180/api/health >/dev/null; do sleep 1; done
  antes="$(echo 'SELECT count(*) FROM solicitud;' | sql)"
  (while sleep 5; do docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}}' carga-pruebas-backend-1 carga-pruebas-db-1 >> "$salida/recursos.csv"; done) & medidor=$!; disown
  # En Git Bash (Windows), `pwd -W` da la ruta que Docker entiende y MSYS_NO_PATHCONV evita que reescriba /plan y /salida.
  carpeta="$(pwd -W 2>/dev/null || pwd)/e2e/carga"
  MSYS_NO_PATHCONV=1 docker run --rm --network carga-pruebas_default -e TZ=America/Santo_Domingo \
    -v "$carpeta:/plan:ro" -v "$carpeta/reporte/$n:/salida" carga-jmeter \
    -n -t /plan/pedidos.jmx -l /salida/resultados.jtl -j /salida/jmeter.log -e -o /salida/html \
    -Jservidor=frontend -Jpuerto=8080 -Jusuarios="$n" -Jsegundos="$segundos" | grep -E "^summary =|Err" || true
  kill "$medidor" 2>/dev/null || true
  [[ -f "$salida/html/statistics.json" ]] || { echo "FALLO: JMeter no dejó resultados; mira $salida/jmeter.log" >&2; exit 1; }
  "${p[@]}" logs --no-log-prefix backend > "$salida/backend.log" 2>&1
  sobrecargados="$(sql <<'SQL'
SELECT count(*) FROM ruta r JOIN vehiculo v ON v.placa_vehiculo = r.placa_vehiculo_ruta
WHERE r.peso_ocupado_kg_ruta > v.capacidad_peso_kg_vehiculo OR r.volumen_ocupado_m3_ruta > v.capacidad_volumen_m3_vehiculo;
SQL
)"
  creados="$(( $(echo 'SELECT count(*) FROM solicitud;' | sql) - antes ))"
  errores="$(grep -c '"nivel":"error"' "$salida/backend.log" || true)"
  echo "$n usuarios: $creados pedidos creados · $sobrecargados camiones sobrecargados (debe ser 0) · $errores errores en el log del backend" | anotar
done

# Tiempos en ms (p95: el 95 % de las peticiones tardó eso o menos).
node -e '
const { readFileSync } = require("node:fs");
for (const n of process.argv.slice(1)) {
  const r = JSON.parse(readFileSync(`e2e/carga/reporte/${n}/html/statistics.json`, "utf8"));
  console.table(Object.fromEntries(Object.values(r).map((f) => [`${n} · ${f.transaction}`,
    { peticiones: f.sampleCount, fallos: f.errorCount, promedio: Math.round(f.meanResTime), p95: Math.round(f.pct2ResTime), maximo: Math.round(f.maxResTime), "por s": +f.throughput.toFixed(1) }])));
}' "${niveles[@]}" | anotar
echo "Resumen: $resumen"
