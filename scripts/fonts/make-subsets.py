#!/usr/bin/env python3
"""
Glifi che i file di fontsource non hanno (pedici, apici, ∝, ≈, →, ≤, ≥, ∞…):
sottoinsiemi presi dalle release ufficiali (tutte SIL OFL 1.1) e caricati con
unicode-range come parte delle stesse famiglie ('Inter Variable', 'IBM Plex Mono').

- Inter 4.1 (rsms/inter): tutto tranne ∝;
- IBM Plex Mono 2.5.0 (IBM/plex): tutto tranne ⁻ e ∝;
- Noto Sans Mono (google/fonts): ⁻ per il monospace, stessa larghezza di Plex (600/1000);
- Noto Sans Math (google/fonts): ∝, che non hanno né Inter né Plex Mono.

Ogni sottoinsieme contiene solo i caratteri che mancano nei file di fontsource
(unicode-range che non si sovrappongono) e che il carattere ha davvero.
Uscita: src/fonts/*.woff2, src/fonts/extra.css, licenze in src/fonts/.

Uso (serve fontTools con brotli, per esempio in un ambiente separato):
  python3 -m venv /tmp/fontenv && /tmp/fontenv/bin/pip install fonttools brotli
  /tmp/fontenv/bin/python scripts/fonts/make-subsets.py
"""
import hashlib, io, os, re, sys, urllib.request, zipfile
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'src', 'fonts')
NM = os.path.join(ROOT, 'node_modules')

SOURCES = {
    'inter': ('https://github.com/rsms/inter/releases/download/v4.1/Inter-4.1.zip',
              '9883fdd4a49d4fb66bd8177ba6625ef9a64aa45899767dde3d36aa425756b11e'),
    'plex': ('https://github.com/IBM/plex/releases/download/%40ibm/plex-mono%402.5.0/ibm-plex-mono.zip',
             '6d23f01257663d8cc49a0d64c22ced630b79e0e2a0ac08a0da86e9a38bbc481c'),
    'notomono': ('https://raw.githubusercontent.com/google/fonts/main/ofl/notosansmono/NotoSansMono%5Bwdth,wght%5D.ttf', None),
    'notomath': ('https://raw.githubusercontent.com/google/fonts/main/ofl/notosansmath/NotoSansMath-Regular.ttf', None),
    'notolicense': ('https://raw.githubusercontent.com/google/fonts/main/ofl/notosansmono/OFL.txt', None),
}

# Caratteri che il sito usa o può scrivere (formatSci scrive qualsiasi esponente).
WANTED = set(
    '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻₀₁₂₃₄₅₆₇₈₉'
    '→←↑↓∝∞≈≠≤≥≪≫∈√±′″½°·×−'
    'αβγδεθκλμπσςτφωΔΣΩ'
)


def fetch(key):
    url, sha = SOURCES[key]
    data = urllib.request.urlopen(url).read()
    got = hashlib.sha256(data).hexdigest()
    if sha and got != sha:
        sys.exit(f'{key}: SHA-256 diverso ({got}), file cambiato: controllare la release')
    print(f'{key}: {len(data)} byte, sha256 {got}')
    return data


def ranges_of(css_file):
    css = open(css_file).read()
    out = []
    for m in re.finditer(r'unicode-range:\s*([^;]+);', css):
        for r in m.group(1).split(','):
            a, _, b = r.strip().replace('U+', '').partition('-')
            out.append((int(a, 16), int(b or a, 16)))
    return out


def covered(cp, ranges):
    return any(a <= cp <= b for a, b in ranges)


def urange(cps):
    return ', '.join(f'U+{c:04X}' for c in sorted(cps))


def save_subset(font, cps, name):
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=sorted(cps))
    sub.subset(font)
    path = os.path.join(OUT, name)
    font.flavor = 'woff2'
    font.save(path)
    print(f'  {name}: {len(cps)} glifi ({urange(cps)}), {os.path.getsize(path)} byte')


def cmap(font):
    return set(font.getBestCmap())


def main():
    os.makedirs(OUT, exist_ok=True)
    inter_zip = zipfile.ZipFile(io.BytesIO(fetch('inter')))
    plex_zip = zipfile.ZipFile(io.BytesIO(fetch('plex')))
    notomono = fetch('notomono')
    notomath = fetch('notomath')
    open(os.path.join(OUT, 'LICENSE-Inter.txt'), 'wb').write(inter_zip.read('LICENSE.txt'))
    plex_license = next(n for n in plex_zip.namelist() if n.endswith('LICENSE.txt'))
    open(os.path.join(OUT, 'LICENSE-IBMPlexMono.txt'), 'wb').write(plex_zip.read(plex_license))
    open(os.path.join(OUT, 'LICENSE-Noto.txt'), 'wb').write(fetch('notolicense'))

    want = {ord(c) for c in WANTED}
    inter_fs = ranges_of(os.path.join(NM, '@fontsource-variable/inter/opsz.css'))
    plex_fs = ranges_of(os.path.join(NM, '@fontsource/ibm-plex-mono/400.css'))
    css = ['/* Generato da scripts/fonts/make-subsets.py: non modificare a mano. */']

    # Inter: diritto e corsivo, variabile (opsz, wght).
    inter_missing = {c for c in want if not covered(c, inter_fs)}
    inter_n = TTFont(io.BytesIO(inter_zip.read('InterVariable.ttf')))
    inter_cps = inter_missing & cmap(inter_n)
    for style, file in (('normal', 'InterVariable.ttf'), ('italic', 'InterVariable-Italic.ttf')):
        f = TTFont(io.BytesIO(inter_zip.read(file)))
        cps = inter_missing & cmap(f)
        name = f'inter-extra-{style}.woff2'
        save_subset(f, cps, name)
        css.append(f"@font-face {{ font-family: 'Inter Variable'; font-style: {style}; font-display: swap; font-weight: 100 900;\n"
                   f"  src: url(./{name}) format('woff2'); unicode-range: {urange(cps)}; }}")

    # IBM Plex Mono: 400 e 500, statici.
    plex_missing = {c for c in want if not covered(c, plex_fs)}
    plex_files = {400: 'IBMPlexMono-Regular.ttf', 500: 'IBMPlexMono-Medium.ttf'}
    plex_cps = set()
    for w, file in plex_files.items():
        path = next(n for n in plex_zip.namelist() if n.endswith('complete/ttf/' + file))
        f = TTFont(io.BytesIO(plex_zip.read(path)))
        cps = plex_missing & cmap(f)
        plex_cps = cps
        name = f'plex-mono-extra-{w}.woff2'
        save_subset(f, cps, name)
        css.append(f"@font-face {{ font-family: 'IBM Plex Mono'; font-style: normal; font-display: swap; font-weight: {w};\n"
                   f"  src: url(./{name}) format('woff2'); unicode-range: {urange(cps)}; }}")

    # Noto Sans Mono per quello che manca a Plex Mono (⁻): larghezza 100, peso 400–500.
    mono = TTFont(io.BytesIO(notomono))
    mono = instancer.instantiateVariableFont(mono, {'wdth': 100, 'wght': (400, 500)})
    # Salvato e riletto: il sottoinsieme di un font appena istanziato non trova le variazioni dei glifi.
    buf = io.BytesIO()
    mono.save(buf)
    mono = TTFont(io.BytesIO(buf.getvalue()))
    mono_cps = (plex_missing - plex_cps) & cmap(mono)
    if mono_cps:
        save_subset(mono, mono_cps, 'noto-mono-extra.woff2')
        # Una faccia per peso, con gli stessi descrittori di fontsource (400 e 500): Chrome unisce le
        # facce con unicode-range solo se i descrittori coincidono, e «400 500» non si unirebbe.
        for w in (400, 500):
            css.append(f"@font-face {{ font-family: 'IBM Plex Mono'; font-style: normal; font-display: swap; font-weight: {w};\n"
                       f"  src: url(./noto-mono-extra.woff2) format('woff2'); unicode-range: {urange(mono_cps)}; }}")

    # Noto Sans Math per quello che manca a tutti e due (∝).
    math = TTFont(io.BytesIO(notomath))
    rest = ((inter_missing - inter_cps) | (plex_missing - plex_cps - mono_cps)) & cmap(math)
    if rest:
        save_subset(math, rest, 'noto-math-extra.woff2')
        inter_rest = urange((inter_missing - inter_cps) & rest)
        mono_rest = urange((plex_missing - plex_cps - mono_cps) & rest)
        for style in ('normal', 'italic'):
            css.append(f"@font-face {{ font-family: 'Inter Variable'; font-style: {style}; font-display: swap; font-weight: 100 900;\n"
                       f"  src: url(./noto-math-extra.woff2) format('woff2'); unicode-range: {inter_rest}; }}")
        for w in (400, 500):
            css.append(f"@font-face {{ font-family: 'IBM Plex Mono'; font-style: normal; font-display: swap; font-weight: {w};\n"
                       f"  src: url(./noto-math-extra.woff2) format('woff2'); unicode-range: {mono_rest}; }}")

    left = (want - {c for c in want if covered(c, inter_fs)} - inter_cps - rest)
    if left:
        print('ancora senza glifo in Inter:', ''.join(chr(c) for c in sorted(left)))
    open(os.path.join(OUT, 'extra.css'), 'w').write('\n'.join(css) + '\n')
    print('scritto src/fonts/extra.css')


main()
