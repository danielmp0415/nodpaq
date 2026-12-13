#!/usr/bin/env bash
# Prueba de carga con JMeter: usuarios simultáneos que entran, crean pedidos y los consultan.
# Uso: ./e2e/carga/correr.sh [segundos] [usuarios...]   (por defecto 300 s con 10, 25 y 50)
# Cada nivel usa una copia nueva de producción (carga-pruebas, puerto 8180) con los datos de demo, que se borra al
# terminar: nunca toca carga-prod ni desarrollo. Los reportes quedan en e2e/carga/reporte/<usuarios>/html/index.html.
set -euo pipefail
cd "$(dirname "$0")/../.."
segundos="${1:-300}"; shift || true
niveles=("$@"); (( ${#niveles[@]} )) || niveles=(10 25 50)

# .env de usar y tirar: secretos al azar, sin Google (distancias en línea recta) y sin correo.
export ENV_FILE="$(mktemp)" PUERTO_FRONTEND=127.0.0.1:8180
while IFS= read -r linea; do
  case "$linea" in POSTGRES_PASSWORD=|JWT_SECRET=|CODIGO_ENTREGA_SECRET=) linea+="$(openssl rand -hex 32)" ;; esac
  printf '%s\n' "$linea"
done < produccion.env.example > "$ENV_FILE"
p=(docker compose -p carga-pruebas -f docker-compose.prod.yml --env-file "$ENV_FILE")
trap '"${p[@]}" down -v >/dev/null 2>&1 || true; rm -f "$ENV_FILE"' EXIT
sql() { "${p[@]}" exec -T db sh -c 'psql -q -At -F" | " -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'; }

docker build -q -t carga-jmeter e2e/carga >/dev/null
for n in "${niveles[@]}"; do
  echo "==> $n usuarios durante $segundos s"
  "${p[@]}" down -v >/dev/null 2>&1
  "${p[@]}" up -d --build --wait >/dev/null 2>&1
  ./scripts/aplicar-cambios-bd.sh "${p[@]}"
  { echo 'SET client_min_messages = warning; TRUNCATE tipo_usuario, tipo_incidencia CASCADE;'; cat db/init/02_plataforma_logistica_seed.sql; } | sql >/dev/null
  until curl -fs http://localhost:8180/api/health >/dev/null; do sleep 1; done
  antes="$(echo 'SELECT count(*) FROM solicitud;' | sql)"
  salida="$PWD/e2e/carga/reporte/$n"; rm -rf "$salida"; mkdir -p "$salida"
  (while sleep 5; do docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}}' carga-pruebas-backend-1 carga-pruebas-db-1 >> "$salida/recursos.csv"; done) & medidor=$!; disown
  docker run --rm --network carga-pruebas_default -e TZ=America/Santo_Domingo -v "$PWD/e2e/carga:/plan:ro" -v "$salida:/salida" carga-jmeter \
    -n -t /plan/pedidos.jmx -l /salida/resultados.jtl -j /salida/jmeter.log -e -o /salida/html \
    -Jservidor=frontend -Jpuerto=8080 -Jusuarios="$n" -Jsegundos="$segundos" | grep -E "^summary =|Err" || true
  kill "$medidor" 2>/dev/null || true
  echo "pedidos creados: $(( $(echo 'SELECT count(*) FROM solicitud;' | sql) - antes ))"
  echo "camiones sobrecargados (debe ser 0): $(sql <<'SQL'
SELECT count(*) FROM ruta r JOIN vehiculo v ON v.placa_vehiculo = r.placa_vehiculo_ruta
WHERE r.peso_ocupado_kg_ruta > v.capacidad_peso_kg_vehiculo OR r.volumen_ocupado_m3_ruta > v.capacidad_volumen_m3_vehiculo;
SQL
)"
  "${p[@]}" logs backend 2>/dev/null | grep -c '"nivel":"error"' | sed 's/^/errores en el log del backend: /' || true
done

# Tiempos en ms (p95: el 95 % de las peticiones tardó eso o menos).
node -e '
for (const n of process.argv.slice(1)) {
  const r = require(`${process.cwd()}/e2e/carga/reporte/${n}/html/statistics.json`);
  console.table(Object.fromEntries(Object.values(r).map((f) => [`${n} · ${f.transaction}`,
    { peticiones: f.sampleCount, fallos: f.errorCount, promedio: Math.round(f.meanResTime), p95: Math.round(f.pct2ResTime), maximo: f.maxResTime, "por s": +f.throughput.toFixed(1) }])));
}' "${niveles[@]}"
