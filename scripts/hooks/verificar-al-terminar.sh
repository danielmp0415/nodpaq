#!/usr/bin/env bash
# Hook Stop de Claude Code: si hay cambios sin commit en backend/ o frontend/,
# corre lint y tests de ese paquete. Exit 2 impide que Claude termine hasta corregirlos.
set -uo pipefail
raiz="$(cd "$(dirname "$0")/../.." && pwd)"
# Si ya se bloqueó una vez en este turno, no insistir (evita un ciclo infinito); la CI lo atrapa.
[[ "$(jq -r '.stop_hook_active // false')" = "true" ]] && exit 0

cambiados="$(git -C "$raiz" status --porcelain | awk '{print $NF}' | cut -d/ -f1 | sort -u)"
fallo=0
for paquete in backend frontend; do
  echo "$cambiados" | grep -qx "$paquete" || continue
  if ! salida="$(cd "$raiz/$paquete" && npm run -s lint 2>&1 && npm test -s 2>&1)"; then
    echo "Lint/tests fallan en $paquete:" >&2
    echo "$salida" | tail -40 >&2
    fallo=1
  fi
done
[[ "$fallo" = 0 ]] || exit 2
