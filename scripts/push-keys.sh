#!/usr/bin/env bash
# Run this yourself: copies the keys in .env to Vercel (production), then redeploys.
# Key values are never printed.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "No .env file found."; exit 1; }

send() {
  local value
  value=$(grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- | tr -d "\"' \t\r\n" || true)
  if [ -z "$value" ]; then echo "- $1 is not in .env, skipped"; return; fi
  printf '%s' "$value" | vercel env add "$1" production --sensitive --force >/dev/null
  echo "+ $1 added to Vercel"
}

send GROQ_API_KEYS
# PopPrep no longer uses OpenAI: take the old key off Vercel if it is still there.
vercel env rm OPENAI_API_KEY production --yes >/dev/null 2>&1 && echo "- OPENAI_API_KEY removed from Vercel" || true
vercel --prod --yes
echo "Done: https://popprep.vercel.app"
