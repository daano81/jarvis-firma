#!/bin/bash
# Kopiuje pliki strony (tylko katalog strona/) do katalogu serwowanego przez Caddy.
# Kod serwisu, firma.json, baza i sekrety NIE trafiają do ~/www.
set -euo pipefail
DIR=$(cd "$(dirname "$0")/.." && pwd)
CEL=${1:-$HOME/www/salon-demo}
mkdir -p "$CEL"
rsync -a --delete --exclude /film/ "$DIR/strona/" "$CEL/"   # film/ = nagrania pokazowe (poza repo)
echo "Strona skopiowana do $CEL"
