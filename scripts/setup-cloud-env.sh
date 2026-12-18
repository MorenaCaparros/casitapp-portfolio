#!/usr/bin/env bash
# Carga la URL y la anon key de Supabase (públicas) en GitHub (para el ping diario) y en EAS (para los builds
# preview y production, que no leen tu .env). Lee `.env` sin mostrarlo. Correr una sola vez: `bash scripts/setup-cloud-env.sh`.
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_EXTRA_CA_CERTS="${NODE_EXTRA_CA_CERTS:-$HOME/ca-macos.pem}"

get() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'" ; }
URL="$(get EXPO_PUBLIC_SUPABASE_URL)"
KEY="$(get EXPO_PUBLIC_SUPABASE_ANON_KEY)"
case "$URL" in https://*.supabase.co) ;; *) echo "El .env no apunta a Supabase en la nube (${URL%%/*}//…): corté." >&2; exit 1 ;; esac
[ -n "$KEY" ] || { echo "Falta EXPO_PUBLIC_SUPABASE_ANON_KEY en .env" >&2; exit 1; }

echo "→ GitHub (secretos del repo)"
printf '%s' "$URL" | gh secret set SUPABASE_URL
printf '%s' "$KEY" | gh secret set SUPABASE_ANON_KEY

echo "→ EAS (variables de preview y production)"
for env in preview production; do
  npx eas-cli env:set --name EXPO_PUBLIC_SUPABASE_URL --value "$URL" --environment "$env" --visibility plaintext --non-interactive
  npx eas-cli env:set --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "$KEY" --environment "$env" --visibility plaintext --non-interactive
done
echo "Listo."
