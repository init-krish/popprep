#!/usr/bin/env bash
# Run this yourself: asks for your Groq key (hidden while you paste), saves it to .env
# and restarts the local app.
set -euo pipefail
cd "$(dirname "$0")/.."

printf 'Paste your Groq key and press Enter (it stays hidden): '
IFS= read -r -s key || true
echo
case "${key:-}" in
  gsk_?*) ;;
  *) echo "A Groq key starts with gsk_. Nothing was changed."; exit 1 ;;
esac

tmp=$(mktemp .env.tmp.XXXXXX)
trap 'rm -f "$tmp"' EXIT
grep -v '^GROQ_API_KEY=' .env > "$tmp" 2>/dev/null || true
printf 'GROQ_API_KEY=%s\n' "$key" >> "$tmp"
mv "$tmp" .env
chmod 600 .env
echo "Saved to .env. Starting the app (keep this tab open)..."

lsof -tiTCP:3002 -sTCP:LISTEN | xargs kill 2>/dev/null || true
sleep 1
exec npm start
