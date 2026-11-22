#!/usr/bin/env bash
# Hook PostToolUse de Claude Code: corre ESLint sobre el archivo recién editado.
# Exit 2 devuelve los errores a Claude para que los corrija en el momento.
set -uo pipefail
raiz="$(cd "$(dirname "$0")/../.." && pwd)"
archivo="$(jq -r '.tool_input.file_path // empty')"

case "$archivo" in
  "$raiz"/backend/*.ts|"$raiz"/frontend/*.ts|"$raiz"/frontend/*.tsx) ;;
  *) exit 0 ;;
esac
paquete="$raiz/$(echo "${archivo#"$raiz"/}" | cut -d/ -f1)"

if ! salida="$(cd "$paquete" && npx eslint --max-warnings 0 "$archivo" 2>&1)"; then
  echo "ESLint falló en $archivo:" >&2
  echo "$salida" >&2
  exit 2
fi
