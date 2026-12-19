#!/bin/bash
# Kopiuje pliki strony (tylko katalog strona/) do katalogu serwowanego przez Caddy.
# Kod serwisu, firma.json, baza i sekrety NIE trafiają do ~/www.
set -euo pipefail
DIR=$(cd "$(dirname "$0")/.." && pwd)
CEL=${1:-$HOME/www/salon-demo}
mkdir -p "$CEL"
rsync -a --delete "$DIR/strona/" "$CEL/"
echo "Strona skopiowana do $CEL"
