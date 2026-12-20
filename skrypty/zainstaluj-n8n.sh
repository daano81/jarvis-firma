#!/bin/bash
# Importuje i publikuje workflow "Salon demo – powiadomienia (Telegram)" w n8n.
# Klucz wspólny i chat id właściciela (TELEGRAM_CHAT_ID) bierze z pliku env instancji (poza repo).
set -euo pipefail
ENV=${1:-$HOME/.config/jd/salon-demo.env}
DIR=$(cd "$(dirname "$0")/.." && pwd)
KLUCZ=$(grep '^POWIADOM_KLUCZ=' "$ENV" | cut -d= -f2-)
CHAT=$(grep '^TELEGRAM_CHAT_ID=' "$ENV" | cut -d= -f2-)
[ -n "$CHAT" ] || { echo "Brak TELEGRAM_CHAT_ID w $ENV"; exit 1; }
TMP=$(mktemp); trap 'rm -f "$TMP"' EXIT
sed -e "s/__POWIADOM_KLUCZ__/$KLUCZ/" -e "s/__TELEGRAM_CHAT_ID__/$CHAT/" "$DIR/n8n/salon-demo-powiadomienia.json" > "$TMP"
docker cp "$TMP" n8n-n8n-1:/tmp/salon-wf.json
docker exec n8n-n8n-1 n8n import:workflow --input=/tmp/salon-wf.json
docker exec n8n-n8n-1 rm -f /tmp/salon-wf.json
docker exec n8n-n8n-1 n8n publish:workflow --id=salonDemoPowiad01
