#!/usr/bin/env bash
# Levanta o actualiza producción, en tu máquina o en un servidor. Guía: scripts/produccion/README.md
# Detener sin borrar datos: ./scripts/produccion/levantar.sh stop (Grafana sigue: también muestra desarrollo)
set -euo pipefail
cd "$(dirname "$0")/../.."

# La primera vez crea .env.production con secretos nuevos; el correo y las claves de Google se completan a mano.
if [[ ! -f .env.production ]]; then
  (umask 077; while IFS= read -r linea; do
    case "$linea" in POSTGRES_PASSWORD=|JWT_SECRET=|CODIGO_ENTREGA_SECRET=) linea+="$(openssl rand -hex 32)" ;; esac
    printf '%s\n' "$linea"
  done < produccion.env.example > .env.production)
  echo "Creado $PWD/.env.production: completa SMTP_* y GOOGLE_MAPS_* y vuelve a correr este script."; exit 0
fi
prod=(docker compose -p carga-prod -f docker-compose.prod.yml --env-file .env.production)

if [[ "${1:-}" = stop ]]; then "${prod[@]}" stop; exit 0; fi
"${prod[@]}" up -d --build
./scripts/aplicar-cambios-bd.sh "${prod[@]}"
# Va al final y si falla solo avisa: la app funciona igual sin el panel.
docker compose -f docker-compose.observabilidad.yml up -d || echo "Aviso: Grafana no arrancó; la app sí está levantada." >&2
echo "Listo: abre la dirección de FRONTEND_URL; /api/health comprueba el backend y la BD"
echo "Grafana, solo desde esta máquina: http://localhost:3001/d/carga?var-proyecto=carga-prod"
echo "Logs: docker compose -p carga-prod logs -f"
