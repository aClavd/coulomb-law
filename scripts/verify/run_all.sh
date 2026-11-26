#!/bin/bash
# Batteria di regressione a una dimensione: $1 larghezza, $2 altezza, $3 cifra per le porte CDP.
# Serve il server di sviluppo su COULOMB_URL (predefinito http://localhost:5179/: npm run dev -- --port 5179).
# Risultati in $VERIFY_OUT (predefinito: cartella temporanea coulomb-verify), un file per verifica.
cd "$(dirname "$0")"
OUT="${VERIFY_OUT:-${TMPDIR:-/tmp}/coulomb-verify}"
mkdir -p "$OUT"
node rhythm.mjs "$OUT" $1 $2 935$3 > "$OUT/v-r-$1.txt" 2>&1   # plateau tra i blocchi (≥ 200 px), letture a metà banda
node fit.mjs "$OUT" $1 $2 937$3 > "$OUT/v-f-$1.txt" 2>&1      # cariche e frecce nello spazio libero (mai su testo/pannello)
node labels.mjs "$OUT" $1 $2 939$3 > "$OUT/v-l-$1.txt" 2>&1   # etichette ×1 / ×4 / ×16 del capitolo 03
node cam01.mjs "$OUT" $1 $2 938$3 > "$OUT/v-c-$1.txt" 2>&1    # camera del capitolo 01
node arrows.mjs "$OUT" $1 $2 936$3 > "$OUT/v-a-$1.txt" 2>&1   # frecce: dalla superficie, verso giusto, scala log/lineare
echo "risultati in $OUT"
