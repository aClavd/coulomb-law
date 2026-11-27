# Glifi in più per Inter e IBM Plex Mono

I file di fontsource (`@fontsource-variable/inter`, `@fontsource/ibm-plex-mono`)
sono divisi in sottoinsiemi (latin, latin-ext, greek…) che non contengono
pedici e apici (₁ ₂ ⁻ ⁶ ⁸ ⁹), ∝ ≈ → ≥ ≤ ∞ e, per Plex Mono, il greco. Senza
questi file il browser li prenderebbe da un carattere di sistema.

Qui ci sono sottoinsiemi con solo quei glifi, caricati da `extra.css` con
`unicode-range` come parte delle stesse famiglie (`'Inter Variable'`,
`'IBM Plex Mono'`), con gli stessi descrittori di peso e stile di fontsource
(Chrome unisce le facce solo se coincidono).

| File | Da | Glifi |
|---|---|---|
| `inter-extra-normal.woff2`, `inter-extra-italic.woff2` | Inter 4.1 (release ufficiale rsms/inter, variabile opsz + wght) | apici, pedici, ← → √ ∞ ≈ ≠ ≤ ≥ |
| `plex-mono-extra-400.woff2`, `-500` | IBM Plex Mono 2.5.0 (release ufficiale IBM/plex, Regular e Medium) | apici (tranne ⁻ ⁺), pedici, π, ← → √ ∞ ≈ ≠ ≤ ≥ |
| `noto-mono-extra.woff2` | Noto Sans Mono (google/fonts), larghezza 100, peso 400–500 | ⁻ ⁺ e greco per il monospace (larghezza 600/1000 come Plex) |
| `noto-math-extra.woff2` | Noto Sans Math (google/fonts) | ∝ (e ∈ ≪ ≫), che né Inter né Plex Mono hanno |

Licenze: tutte SIL Open Font License 1.1 (`LICENSE-Inter.txt`,
`LICENSE-IBMPlexMono.txt`, `LICENSE-Noto.txt`). La Taratura legge la licenza
di Noto da qui.

Sorgenti (SHA-256 dei file scaricati il 2026-11-27):

| | URL | SHA-256 |
|---|---|---|
| Inter | https://github.com/rsms/inter/releases/download/v4.1/Inter-4.1.zip | `9883fdd4a49d4fb66bd8177ba6625ef9a64aa45899767dde3d36aa425756b11e` |
| IBM Plex Mono | https://github.com/IBM/plex/releases/download/%40ibm/plex-mono%402.5.0/ibm-plex-mono.zip | `6d23f01257663d8cc49a0d64c22ced630b79e0e2a0ac08a0da86e9a38bbc481c` |
| Noto Sans Mono | https://raw.githubusercontent.com/google/fonts/main/ofl/notosansmono/NotoSansMono%5Bwdth,wght%5D.ttf | `2cb2adb378a8f574213e23df697050b83c54c27df465a2015552740b2769a081` |
| Noto Sans Math | https://raw.githubusercontent.com/google/fonts/main/ofl/notosansmath/NotoSansMath-Regular.ttf | `3f495fe933c06786e4d5f6d86b8ee70b6753a68ee3b9d87528726de0f6e2c47d` |

Per rifarli: `scripts/fonts/make-subsets.py` (istruzioni in cima al file;
serve fontTools con brotli). Verifica nel browser: `scripts/verify/glyphs.mjs`
(nessun segno speciale deve usare un carattere di sistema).
