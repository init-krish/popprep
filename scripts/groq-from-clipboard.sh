#!/usr/bin/env bash
# Run this yourself right after copying your Groq key. It reads the key from the clipboard,
# saves it to .env and restarts the local app. The key is never printed.
set -euo pipefail
cd "$(dirname "$0")/.."

key=$(pbpaste | grep -oE 'gsk_[A-Za-z0-9]{20,}' | head -n 1 || true)
if [ -z "$key" ]; then
  echo "No Groq key on the clipboard. Copy it (it starts with gsk_) and run this again."
  exit 1
fi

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
