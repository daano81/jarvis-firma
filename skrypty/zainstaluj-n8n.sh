#!/bin/bash
# Importuje i publikuje workflow "Salon demo – powiadomienia (Telegram)" w n8n.
# Klucz wspólny bierze z pliku env instancji (poza repo).
set -euo pipefail
ENV=${1:-$HOME/.config/jd/salon-demo.env}
DIR=$(cd "$(dirname "$0")/.." && pwd)
KLUCZ=$(grep '^POWIADOM_KLUCZ=' "$ENV" | cut -d= -f2-)
TMP=$(mktemp); trap 'rm -f "$TMP"' EXIT
sed "s/__POWIADOM_KLUCZ__/$KLUCZ/" "$DIR/n8n/salon-demo-powiadomienia.json" > "$TMP"
docker cp "$TMP" n8n-n8n-1:/tmp/salon-wf.json
docker exec n8n-n8n-1 n8n import:workflow --input=/tmp/salon-wf.json
docker exec n8n-n8n-1 rm -f /tmp/salon-wf.json
docker exec n8n-n8n-1 n8n publish:workflow --id=salonDemoPowiad01
