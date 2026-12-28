# DESIGN.md — Coulomb LAW · "L'osservatorio"

Il sito è uno strumento per osservare e misurare la forza tra due cariche.
Una sola scena fissa, le due cariche protagoniste, il testo che scorre sopra, le letture sempre visibili.

Riferimenti in `references/` (vedi `references/NOTE.md`). Da lì prendiamo principi, non asset né layout.

| Riferimento | Cosa prendiamo | Cosa NON prendiamo |
|---|---|---|
| Quantum | oggetto fatto di particelle luminose, punti sparsi per la profondità, fondo blu notte quasi nero, un solo accento | logo-gradiente oro, anelli di progresso in card |
| Space Trash | intro a frasi brevi + barra sottile + un pulsante; pannello dati con etichetta piccola / valore grande; linee sottili e riquadri tratteggiati da "carta stellare" | pannello chiaro con angoli tondi, puntini multicolore |
| Pantheon | serif editoriale grande; paragrafo da solo con tanto spazio; oggetto fermo e scritta gigante solo contornata che scorre dietro | passaggio a fondo bianco (resta tutto scuro) |
| Echo | HUD: angoli a parentesi, monospace spaziato, linee sottili; frase sola in maiuscolo spaziato | titolo costruito a pezzi, texture esagonale |
| Perlis | l'ingresso come gesto; capitoli numerati in piccolo; liste etichetta/valore allineate; tono diretto | pillole, avatar, fondo bianco |

---

## 1. Palette (valori esatti)

Solo due colori "veri": caldo = carica positiva, freddo = carica negativa. Tutto il resto è una scala di grigi-blu.

| Token | Valore | Uso |
|---|---|---|
| `--bg` | `#050913` | fondo pagina; la luce della scena si somma a questo fondo dopo la conversione sRGB |
| `--bg-raised` | `#0a0f1c` | fondo pieno del pannello letture e dell'intro (opaco, niente blur) |
| `--line` | `#1c2333` | filetti, bordi del pannello, griglie |
| `--line-strong` | `#2c3548` | bordi attivi, barra intro (traccia) |
| `--text` | `#e9edf5` | titoli, valori |
| `--muted` | `#8a93a6` | paragrafi secondari, etichette (contrasto 6,2:1 su `--bg`) |
| `--faint` | `#4a5266` | solo elementi decorativi non testuali (tick, tratteggi) |
| `--positive` | `#ff6b4a` | carica +, i suoi valori, le sue particelle |
| `--negative` | `#4a9eff` | carica −, i suoi valori, le sue particelle |
| `--particle` | `#c8d0e0` | particelle delle linee di campo (neutre) |

`--positive` e `--negative` restano quelli di `src/theme.ts`: non cambiano rispetto alle fasi precedenti, così 2D/3D/hand restano coerenti.

Regole:
- Niente gradienti decorativi, glassmorphism, ombre, card, icone decorative, emoji.
- Il bagliore delle particelle è luce (additive blending nello shader, più il bloom sulle parti luminose), non un gradiente CSS.
- **I colori della scena sono quelli di questa tabella.** La scena lavora in luce lineare e alla fine converte in sRGB (post.ts): una sferetta positiva ha sullo schermo lo stesso `#ff6b4a` delle etichette, dei valori del pannello e del testo. Prima della grafica del lookdev la conversione mancava e le sferette apparivano più cupe e sature del CSS.
- Un elemento è colorato solo se rappresenta una carica (o una grandezza col segno di una carica, es. il valore di q₁).

## 2. Tipografia (due livelli)

**Leggibilità: nessun testo sotto i 12 px sullo schermo**, ovunque (intro, titolo, capitoli, pannello, laboratorio, etichette delle frecce). Le scritte del grafico F(r) sono in unità dell'SVG, quindi la loro dimensione la calcola `lawGraph.ts` dalla scala reale del grafico (`--lg-font`): restano 12 px anche su mobile, dove il grafico è rimpicciolito. Verificato misurando ogni testo visibile a 1440×900, 1280×720, 375×812 e 360×740. Nel laboratorio il minimo è 13 px.

| Livello | Font | Uso |
|---|---|---|
| Testo | **Inter** (variabile, assi `wght` e `opsz` 14–32, con corsivo) | titoli, lead, paragrafi, formule |
| Strumento | **IBM Plex Mono** (400, 500) | etichette, numeri di capitolo, letture, HUD, pulsanti |

**Inter al posto di Newsreader** (decisione dell'utente, 2026-11-27). Il contrasto tra i due livelli resta: il testo proporzionale racconta, il monospace misura. Inter a parità di corpo è più largo e più scuro di Newsreader, quindi corpi e pesi sono scesi: titoli in Light (300) con spaziatura più stretta, lead in 350 invece di 400, paragrafi a 16 px invece di 17. L'asse `opsz` (`font-optical-sizing: auto`) dà ai titoli il disegno "display" di Inter. Le variabili delle formule restano in corsivo (corsivo di Inter).

**Glifi.** I file di fontsource non hanno pedici e apici (₁ ₂ ⁻ ⁶ ⁸ ⁹), ∝ ≈ → ≥ ≤ ∞ e, per Plex Mono, il greco. Li aggiungono sottoinsiemi presi dalle release ufficiali, caricati con `unicode-range` come parte delle stesse famiglie (`src/fonts/`, `scripts/fonts/make-subsets.py`): Inter 4.1 e IBM Plex Mono 2.5.0 per quello che hanno; Noto Sans Mono per ⁻ ⁺ e il greco del monospace (stessa larghezza di Plex); Noto Sans Math per ∝, che non ha nessuno dei due. Tutte OFL. Mai un carattere di sistema: lo controlla `glyphs.mjs`.

Font self-hosted via `@fontsource-variable/inter` e `@fontsource/ibm-plex-mono` (niente richieste a Google, `font-display: swap`). Variabile CSS del testo: `--sans`.

Scala:

| Ruolo | Specifica |
|---|---|
| Titolo intro / hero | Inter 300, `clamp(44px, 7vw, 96px)`, lh 1, ls −0.035em |
| Titolo capitolo | Inter 300, `clamp(32px, 4.4vw, 56px)`, lh 1.05, ls −0.025em |
| Sottotitolo (h3) | Inter 350, `clamp(24px, 2.6vw, 32px)`, lh 1.15, ls −0.015em |
| Lead | Inter 350, `clamp(17px, 1.3vw, 19px)`, lh 1.55 |
| Paragrafo | Inter 400, 16px, lh 1.65, colore `--muted` |
| Formula (cap. 03) | Inter 300, `clamp(30px, 3.6vw, 46px)`, variabili in corsivo |
| Taratura | Inter 400, 15px, lh 1.6 |
| Etichetta | Plex Mono 500, 12px, maiuscolo, ls 0.18em, `--muted` |
| Valore letture | Plex Mono 400, 20px (mobile 14px), `font-variant-numeric: tabular-nums`, `--text` |
| Pulsante | Plex Mono 500, 12px, maiuscolo, ls 0.2em |

## 3. Griglia e layout

- 12 colonne, larghezza max 1440 px, margini 40 px (desktop) / 24 px (tablet) / 16 px (≤ 760 px), gutter 24 px.
- **Livelli, dal fondo:**
  1. `canvas` WebGL `position: fixed; inset: 0`, z 0 — la scena.
  2. Colonna di testo, z 2: colonne 1–5 (max 460 px, ~60 caratteri per riga; **400 px sotto i 1440 px** di larghezza, per lasciare spazio alla scena). Il blocco del titolo è largo quanto la colonna.
  3. Interfaccia fissa, z 3: indicatore capitolo in alto a destra (con il selettore di lingua «IT · EN» in fondo alla stessa riga), pannello letture in basso a destra.
- **Scena: inquadratura nello spazio libero** (`src/scene/framing.ts`, puro e testato; `src/scene/freeArea.ts` misura la pagina).
  - **Spazio libero:** su desktop va dal bordo destro della colonna di testo al bordo sinistro del pannello letture, sotto l'indicatore di capitolo, con 12 px di margine. Su mobile è tutta la larghezza, tra la fascia dell'indicatore e il 44% dell'altezza (dove inizia il testo). Su tablet stretto, se tra testo e pannello resta meno del 30%, è lo spazio a destra del testo e sopra il pannello. Si rimisura a ogni `ScrollTrigger.refresh` e con un `ResizeObserver` (la barra di scorrimento che compare dopo l'intro sposta il pannello).
  - **Inquadratura:** a ogni frame si cercano la distanza della camera e lo spostamento dell'immagine (`setViewOffset`) per cui cariche **e** frecce delle forze stanno nello spazio libero, il più grandi possibile. La camera che segue il cursore cambia la prospettiva, e l'inquadratura si riadatta di conseguenza.
  - **Coppia di riferimento** (`frameRef`, 20 cm nei capitoli 02–03, gusci di raggio fisso pari a quello di 2 µC): se le cariche sono più vicine la camera non zooma, così si vede che si avvicinano; se sono più lontane si allarga.
  - **Capitolo 01 (e titolo):** `frameRef = 0` e tetto `pairMaxForSingle(0,24)`: la sferetta occupa il 24% della larghezza su desktop e il 32% su mobile. Il raggio è fisso, quindi la camera non zooma tra i blocchi del capitolo; si allontana fino alla coppia solo tra il capitolo 01 e il 02 (plateau rispettati: camera identica in ogni punto di ogni banda di lettura, a 1440×900, 1280×720 e 375×812).
  - Con la camera vicina, le particelle del campo sfumano sotto ~2 unità di profondità e hanno un tetto di 7 px (× densità di pixel) sullo schermo: niente macchie in primo piano.
  - **Tetto** (`pairMax`): la coppia non supera il 45% della larghezza (60% nel laboratorio).
  - **Risultato misurato:**
    - capitoli 02–03 a 20–30 cm: coppia al 35–38% a 1280×720 e 1440×900, 44–45% a 375×812;
    - capitolo 03 a 15 e 7,5 cm: 34% e 22%, volutamente (riferimento fisso);
    - laboratorio a riposo: 38–42% su desktop, 59% su mobile.
  - **Verifica:** nessuna carica e nessuna freccia tocca testo, pannello o indicatore a 1440×900, 1280×720 e 375×812, controllando tutta la pagina a passi di 1/8 di schermo e il cursore ai quattro angoli.
  - Il cambio di spazio libero (ingresso nel laboratorio, resize) è smorzato come lo stato.
- **Pannello letture:** fisso, `right: 40px; bottom: 40px`, larghezza 248 px (224 px sotto i 1440 px), bordo 1 px `--line`, angoli vivi, fondo `--bg-raised`. Righe etichetta/valore separate da filetti (alla Perlis/Space Trash).
- **Indicatore capitolo:** fisso in alto a destra (a sinistra il testo che scorre ci passerebbe sotto), `01 / 05 — LA CARICA`, Plex Mono 12px. Sotto i 760 px diventa una fascia piena in alto, e l'etichetta di capitolo dentro il testo si nasconde (ripeterebbe la fascia e, scorrendo, passerebbe sopra le cariche).
- **≤ 760 px:**
  - la scena porta le cariche nella metà alta (offset camera verticale);
  - il testo occupa tutta la larghezza;
  - un blocco di testo per schermata;
  - il pannello diventa una barra in basso alta 44 px con 4 valori in riga.
- Funziona fino a 360 px senza scroll orizzontale.

Etichetta di capitolo (in testa a ogni capitolo):

```
01 ──── LA CARICA
```

`01` in `--text`, filetto da 32 px in `--line-strong`, nome in `--muted`; tutto Plex Mono 12px. Su mobile è nascosta (resta la fascia fissa in alto).

## 4. La scena fissa

**Una sola scena Three.js per tutta la pagina.** Non ci sono sezioni con immagini diverse: lo scroll cambia lo *stato fisico* e la scena lo segue.

### Stato della scena

```
SceneState = { q1, q2 (µC), x1, x2 (m, sull'asse x), q2Visible (0..1), camYaw, camPitch,
               dim, reach, forces (0..1), frameRef (m), pairMax (frazione della larghezza) }
// la distanza della camera non è nello stato: la calcola l'inquadratura (framing.ts)
```

- Ogni blocco di testo (`data-scene`) dichiara lo stato della scena che descrive.
- **Regola dei plateau (sincronia testo/scena):** finché il testo di un blocco è nella banda di lettura, tra il 30% e il 70% dell'altezza della finestra, lo stato resta fermo sul suo valore. La transizione verso il blocco successivo avviene solo nello spazio tra i due testi, quando nessuno dei due è nella banda. La scena non anticipa mai il testo che si sta leggendo.
  - Si misura il contenuto del blocco (primo e ultimo figlio **visibile**: un elemento nascosto, come l'etichetta di capitolo su mobile, ha un riquadro vuoto in 0), non il riquadro con i margini vuoti.
  - Se due testi sono troppo vicini perché quello spazio esista, la transizione dura il minimo (10% dell'altezza) ed è centrata a metà strada: per avere plateau puliti tra due testi servono almeno 0,5 altezze di finestra di vuoto.
  - **Spazio minimo per la transizione: 200 px.** In sviluppo (`npm run dev`) il director stampa un warning in console, con i nomi dei due blocchi, per ogni passaggio sotto questa soglia (`plateauSpaces` + `PLATEAU_MIN_SPACE` in `state.ts`). Le posizioni si misurano senza lo spostamento delle animazioni di comparsa.
  - Verso il primo blocco la transizione dura 0,4 altezze e finisce quando il testo entra nella banda.
  - Sezioni sticky (grafico del capitolo 03, laboratorio): `data-scene-span` + `data-scene-pinned` fanno durare il plateau finché il testo fermo non esce dalla banda.
  - La regola è la funzione pura `plateauKeyframes` in `src/scene/state.ts`, coperta da test.
- **Ritmo: un blocco di testo per schermata.** Ogni blocco è alto almeno 100svh, con il contenuto centrato e 45svh di vuoto sopra e sotto il testo (mobile: 50svh sopra, così il testo sta nella metà bassa, e 22svh sotto). Tra due testi ci sono quindi sempre ≥ 90svh: 50svh di scroll per la transizione oltre alla banda di lettura, cioè 450 px a 900 px di altezza e 360 px a 720. Allungare un testo non riduce mai questo spazio. Due titoli non sono mai visibili insieme (verificato a 1440×900; la schermata del titolo ha 30svh di vuoto sotto). Dopo il grafico del capitolo 03 ci sono 45svh e dopo il laboratorio 12svh, per avere ≥ 200 px anche a 1280×720.
- Le misure si rifanno a ogni `ScrollTrigger.refresh` (resize, font caricati): dopo un ridimensionamento stato e indicatore di capitolo corrispondono al testo in vista.
- Il render loop lo insegue con smorzamento esponenziale (`k = 1 − e^(−6·dt)`), così lo scrub resta morbido senza GSAP nella scena.
- La fisica è sempre calcolata dallo stato corrente con `src/physics`.
- Il pannello mostra i valori reali di quell'istante.

### Come è fatta

| Elemento | Resa |
|---|---|
| Carica | **Sferetta conduttrice nel vuoto**, non una particella (Coulomb, nel 1785, usava invece palline leggere di midollo di sambuco, con cariche molto più piccole dei nostri µC: il testo del capitolo 01 non dice che fossero uguali). Raggio **fisso e uguale per tutte**: 1,75 cm (`SPHERE_RADIUS`), < r_min/2 = 2 cm, quindi due sferette non si toccano mai. Punti **solo sulla superficie** (spirale di Fibonacci; desktop 3.000, mobile 1.000 per sferetta), niente nucleo, niente respiro. **Sferetta opaca:** dentro il guscio una sfera di raggio 0,985 R che scrive solo la profondità (niente colore) e si disegna per prima; campo, polvere e segni fantasma usano il depth test, quindi il campo dietro la sferetta non si vede, e la carica si legge come una palla. **I punti della sferetta non usano il depth test**: il test per frammento tagliava ogni sprite lungo la superficie curva della sfera di profondità (mezzelune allineate in anelli concentrici, bordo a scalini). La metà posteriore si nasconde nel vertex shader (`shellVertex`): normale rivolta lontano dalla camera, con dissolvenza tra cos −0,12 e +0,06 attorno al contorno; i punti dietro l'altra sferetta si nascondono con un test raggio–sfera (laboratorio, camera quasi lungo l'asse). La sfera cresce alla fine della raccolta dell'intro e con la comparsa della seconda carica (niente scatti, nessun buco nel campo dove la seconda carica non c'è). Costo misurato nella lookdev (Apple M1): entro il rumore, al massimo +0,3 ms per frame. Il valore di \|q\| si legge dalla **densità superficiale**: il 10% dei punti disegna sempre il metallo (grigio tenue, anche scarica; **su mobile il 35%, luce 0,6 e punti ×2,2**: la sferetta è piccola e la scena attenuata, e a +1 µC si vedevano solo puntini arancioni sparsi invece di una superficie; erano luce 0,4 e ×1,7 prima della sferetta opaca, che nasconde metà dei punti. Non più metallo: i punti di carica si scelgono tra i non-metallo); gli altri si accendono nel colore del segno con densità 0,12·\|q\|·(1 + a·cos θ) (µC), quindi punti accesi e luce totale ∝ \|q\|. **Induzione** (`src/physics/induction.ts`, testato): a = −3·(q′/q)·(R/r)², θ dalla direzione dell'altra carica; a > 0 con segni opposti (la carica si addensa verso l'altra), a < 0 con segni uguali; con cariche uguali in modulo \|a\| ≈ 0,01 a 30 cm e ≈ 0,57 a 4 cm; limitato a ±0,9 (densità positiva ovunque). Nessun punto al centro. Le forze restano quelle di Coulomb tra cariche puntiformi (correzioni di ordine (R/r)²) |
| Linee di campo | calcolate con `traceFieldLines` nel piano z = 0 e **ruotate attorno all'asse delle cariche** (il campo di due cariche ha simmetria assiale, quindi è fisicamente corretto in 3D); su ogni linea scorrono particelle `--particle` nel verso di **E** (da + a −), velocità ∝ log\|E\|; luce, grandezza e scia a cometa dipendono da log\|E\| (vedi "Luce e materia"). **Le linee partono e finiscono sulla superficie delle sferette** (dentro un conduttore E = 0): il tracciamento parte dal centro, ma il tratto con r < R si toglie (`clipToSpheres` in fieldFlow.ts, testato) e nello shader nessuna testa né coda di cometa entra in una sferetta. Prima quel tratto, col bloom, faceva una stella bianca che copriva il colore della carica. **Particelle solo sui tratti inquadrati** (`src/scene/flowWindow.ts`, testato): le particelle di ogni linea (e di ogni copia 3D) stanno nella sua finestra [u₀, u₁], dal primo all'ultimo campione nell'inquadratura allargata del 10% e già raggiunto dal fronte, larga almeno il 12% della linea; ogni particella ha una coordinata v nella finestra (u = u₀ + v·(u₁ − u₀)) e avanza con la stessa velocità fisica, quindi scie e verso restano gli stessi. I bordi seguono la camera smorzati (τ ≈ 170 ms): tra i capitoli le particelle si diradano o si addensano con continuità; una linea tutta fuori tiene la sua finestra. Ricalcolo solo quando cambiano camera, linee, sezione o fronte, solo per le linee accese (0,2 ms di mediana, 0,6 max con la camera in moto). Linee e budget invariati. Particelle accese nell'inquadratura (misurate): cap. 01 105 → 528 a 1440×900, 66 → 259 a 375×812; cap. 02 1.339 → 1.588 e 567 → 655 |
| Polvere | ~300 punti sparsi lontani, statici, 1–2 px, `--particle` al 30%: danno profondità (Quantum) |
| Forze | dal capitolo 02: due frecce nel colore della carica su cui agiscono. **Partono dalla superficie della carica (centro + R · verso della forza) e puntano nel verso della forza** (repulsione: verso l'esterno; attrazione: verso l'altra carica, con la punta che si ferma prima del suo guscio). **Strato a parte, opaco, sopra il campo** (`src/scene/arrowLayer.ts`): disegnate dopo il post-processing, con blending normale, fuori da bloom e ACES, quindi nel colore esatto di `theme.ts` anche sopra il fascio luminoso delle linee; tratto di 3 px CSS antialiasato, senza bordo (`LOOK.arrows`; un bordo del colore di fondo è provabile nella lookdev, cartella 7). **Nessuna parte della freccia sopra un conduttore:** la punta a V parte oltre la superficie. Lunghezza minima con la punta intera 0,16 unità (`ARROW_MIN_EXT`: la punta lungo l'asse, 0,13 · cos 0,46 ≈ 0,117, più 0,043 di asta, ≈ R/4); dove la freccia è più corta (mentre compare, ×1 del capitolo 03, attrazione a pochi cm) la punta si rimpicciolisce in proporzione (`head` in `arrowSpans`). Con la sferetta opaca, se la coda sta sulla metà lontana dalla camera, la parte di freccia dentro il disco della sferetta non si disegna. **Dietro l'altra sferetta** (laboratorio, camera quasi lungo l'asse) la parte di freccia nascosta da essa non si disegna: per ogni frammento il punto 3D corrispondente lungo l'asta (la punta per i due tratti della punta) e lo stesso test raggio–sfera dei punti delle sferette. La lunghezza si misura dalla superficie: **scala logaritmica** (0,01–30 N → lunghezza da 0,16 a 0,30 unità, < 2 raggi) ovunque tranne il capitolo 03, dove la scala è **lineare** (sporgenza proporzionale a F: 0,08 unità a 30 cm, poi ×4 e ×16), con un **segno fantasma** grigio alla lunghezza di 30 cm (`arrowLinear` nello stato, rispetta i plateau). Sopra la punta di ciascuna freccia (più in alto della sferetta, allineata alla punta verso l'interno) un'**etichetta** monospace 12 px nel colore della carica: `×1` a 30 cm, `×4` a 15 cm, `×16` a 7,5 cm (F / F(30 cm), dallo stato mostrato: cambia solo nei vuoti tra i blocchi, dove passa per valori come `×2,4`). Così restano dentro l'ingombro orizzontale di cariche e frecce e non toccano testo, pannello né cariche (verificato a 1440×900, 1280×720, 375×812). Sono `aria-hidden`: lo stesso valore è scritto sotto il grafico. I numeri mostrati restano quelli reali (`src/scene/framing.ts`, `arrowSpans`, testato) |
| Cursore | solo mouse, da 760 px in su, movimento consentito: la camera gira attorno alle cariche seguendo il cursore (±25° in orizzontale, ±15° in verticale, smorzata): le cariche restano ferme al centro e cambia la prospettiva, e le particelle del campo entro ~110 px si illuminano (sonda). Non cambia lo stato né le letture |

Dettagli tecnici:
- `THREE.Points` con shader proprio: disco morbido, additive blending, `depthWrite: false`.
- Budget punti: ≤ 20.000 su desktop e ≤ 8.000 su mobile, **frecce comprese** (`src/scene/budget.ts`, verificato in un test); DPR max 1,5. Oggi: desktop 2 × 3.000 (sferette) + 13.056 (campo: 384 posti × 34) + 320 (polvere) + 28 (segni fantasma) = 19.404; mobile 2 × 1.000 + 5.472 (304 × 18) + 160 + 28 = 7.660. Le frecce non sono punti (strato opaco, `arrowLayer.ts`, un quadrilatero per freccia) e non c'è più il punto al centro delle cariche. Le scie non aggiungono punti.
- **Dietro il testo** (desktop: la colonna a sinistra; mobile: la metà bassa) le particelle del campo e la polvere scendono al 30% di luminosità e all'80% di dimensione, con 30 px di bordo sfumato (`measureTextArea` → `uTextRect` negli shader). Cariche e frecce non ci passano mai (stanno nello spazio libero).
- **Barra letture su mobile:** colonne su misura dei valori (q 0,9 · q 0,9 · r 0,8 · F 1,4): `8,99 × 10⁻¹ N` sta intero anche a 360 px.
- **Il flusso è una visualizzazione:** le particelle che scorrono lungo le linee mostrano verso e intensità del campo; nel campo non si muove niente, e il testo del capitolo 01 lo dice.
- Le linee si ricalcolano solo quando cambia la *forma* del campo (rapporto q₂/q₁, posizioni): ~4,6 ms con due cariche (misurato nel browser automatico, con 64 semi). Con una carica sola non si ricalcolano mai.
- **Densità delle linee:** esattamente proporzionale a |q|, 5 linee nel piano per µC, senza minimo (da +1 a +4 µC proprio ×4). In vista sezione ×2,5 per tutte le cariche: 64 semi per carica; i 32 del 3D hanno le copie attorno all'asse, gli altri solo la linea nel piano e si accendono solo in sezione. Così a 5 µC: 25 linee in 3D, 62,5 in sezione, senza saturare. **Semi simmetrici:** si accendono a gruppi di quattro, α, 180° − α, −α, α − 180° (simmetrici rispetto all'asse e alla verticale della carica), così anche con poche linee il campo di una carica isolata non pende da nessuna parte (a +1 µC prima andava solo a destra). Ordine dei gruppi (`GROUP_ORDER`), scelto misurando quanto è uniforme ogni prefisso visto di lato con le copie: nel 3D 47,8° (la X), 81,6°, 25,3°, 70,3°, 14,1°, 59,1°, 36,6°, per ultimo 2,8° (sull'asse, una copia sola); poi gli angoli intermedi, solo in sezione. Nel 3D non c'è un anello a 87–93° dall'asse: le sue copie stanno quasi in un piano perpendicolare all'asse, che di lato (yaw 0, cap. 01) si vede di taglio come una colonna luminosa. **Copie sfasate:** le copie di un seme attorno all'asse partono da uno sfasamento diverso per ogni gruppo (angolo aureo, seme fisso), così anelli diversi non mettono le loro copie negli stessi piani per l'asse; in sezione la prima copia di ogni seme si richiude sul piano e resta accesa.
- **Sezione:** `FieldFlow` conserva ogni linea nel piano (x, y) con l'angolo della sua copia attorno all'asse e applica la rotazione a ogni frame: così le copie possono richiudersi sul piano (verso 0 o verso π, la linea speculare) quando `section` va a 1.
- **Fluidità**: semi fissi per carica (64, vedi sopra), ognuno con un posto fisso (slot) per le sue particelle. La densità ∝ |q| accende/spegne un sottoinsieme ben distribuito dei semi con dissolvenza (~200 ms); il segno inverte solo il verso di scorrimento. Le particelle non saltano mai da una linea all'altra.
- **Onda del campo (cariche che si spostano)** — `src/physics/retarded.ts` (testato), stato `waveC` (c′ in m/s, 0 = niente onda), valori in `look.ts`. Vale solo per gli **spostamenti**: per i cambi di valore un'onda non si può disegnare (la carica in più dovrebbe arrivare da qualche parte, linee che nascono sul guscio violerebbero Gauss), quindi lì resta il cambio immediato più l'impulso.
  - **Fisica:** ogni carica tiene la storia dei suoi spostamenti; il campo in un punto è quello di **Liénard–Wiechert** dalla posizione ritardata (t − d/c′), con la **luce rallentata** a c′. Fuori dal fronte è esattamente Coulomb della posizione vecchia, dentro di quella nuova; nel guscio le linee piegano restando continue (la piega è la radiazione, nasce dall'accelerazione) e il flusso si conserva. Non "Coulomb dalla posizione ritardata": con v/c′ ≈ 0,4 sbaglia il flusso dell'1%.
  - **Cap. 03:** nei passaggi verso un segnaposto con `waveC > 0` le posizioni saltano alla destinazione appena il testo precedente esce dalla banda (`stateAt`, testato) e la scena le raggiunge con uno spostamento smoothstep di **1,2 s**, c′ = **70 cm/s** (luce rallentata di circa 4 × 10⁸ volte). Se uno spostamento è in corso, il successivo aspetta. Le forze arrivano al valore finale circa 1,4 s dopo l'inizio, l'onda esce dall'inquadratura dopo circa 2,4 s. Il primo blocco del capitolo ha `waveC = 0` (lì cambiano anche le cariche).
  - **Forze:** frecce, etichette ×N, pannello e grafico usano la forza su ciascuna carica dal campo dell'altra nel punto in cui si trova (f1, f2 nello stato mostrato; `forcesOf` in framing.ts). Cambiano solo quando il fronte arriva; durante il passaggio il punto del grafico lascia la curva di Coulomb e ci torna. Con la luce rallentata il campo davanti a una carica in moto è più intenso: picco ×1,08 (30 → 15) e ×1,02 (15 → 7,5). Sui plateau i valori sono esattamente quelli di Coulomb (×1, ×4, ×16; verificato da `scripts/verify/wave03.mjs`).
  - **Disegno:** durante l'onda le linee si ritracciano a ogni frame nel campo con il ritardo, solo quelle visibili (20 nel cap. 03, ~2–3 ms); più luce dove piegano (∝ \|E_rad\| / \|E\|, ×2). Non c'è un guscio decorativo separato. L'onda finisce quando il fronte supera la diagonale dell'inquadratura (×1,5).
  - **Nota "luce rallentata"** (`src/ui/slowLight.ts`): mentre c'è un'onda (oggi solo nel cap. 03) in alto a destra, sotto l'indicatore di capitolo (su mobile sotto la fascia), compare «luce rallentata di circa 4 × 10⁸ volte», monospace 12 px nel grigio delle etichette. Il fattore è c / c′ calcolato dal c′ della sezione (`LOOK.wave`), con una cifra (`formatSci`). Solo comparsa e scomparsa in opacità (0,4 s). Lettori di schermo: nessuna regione live (l'onda parte tre volte, annunciarla sarebbe rumore); mentre è visibile si legge come testo, nascosta ha `aria-hidden`. Verificata da `wave03.mjs` (accesa solo durante l'onda, mai sopra cariche, frecce o etichette).
  - **Riduci movimento:** niente onda (quindi nemmeno la nota), spostamenti immediati.
- **Propagazione del campo** (`reach` nello stato): sul titolo il campo è solo un alone attorno alla carica; al primo blocco del capitolo 01 il fronte si allarga fino a riempire la scena (smorzamento lento, 1,6/s). **Impulso** ("ping" dello strumento): ogni 6 s una banda più luminosa corre lungo le linee dalla carica verso l'esterno. Entrambi assenti con riduci movimento (campo pieno, fermo).
- Il render si mette in pausa con la scheda nascosta.
- **Senza WebGL:** fallback Canvas 2D statico con le linee di campo. Il testo e il pannello funzionano uguale.

### Luce e materia (valori scelti in `/lookdev.html`, in `src/scene/look.ts`)

La scena è disegnata in luce lineare (HDR, buffer a mezza precisione) e poi passa per un'uscita sola (`src/scene/post.ts`): bloom → tone mapping ACES (esposizione 0,9) → conversione sRGB → somma al fondo `#050913`, come se il canvas fosse trasparente sopra la pagina.

| Effetto | Come funziona | Valori |
|---|---|---|
| **Intensità ∝ \|E\|** | Luce e grandezza delle particelle di campo da log₁₀\|E\| (N/C), calcolato in `FieldFlow` per ogni particella: t = ((log\|E\| − 4,2) / 3,2)^1,8, poi da min a max. Vicino alla carica il campo è fortissimo e si vede: lontano il campo è tenue (luce lontano/vicino ≈ 3–6%, misurata sulle schermate) | luce 0,025 → 1,5; grandezza 0,03 → 0,045 unità; tetto 5 px CSS; luce del campo ×1 |
| **Sferette** | I punti di carica (non quelli di metallo) hanno luce ×2,2: superano la soglia del bloom e brillano nel colore del segno | ×2,2 |
| **Bloom selettivo** | `UnrealBloomPass` con soglia sulla luce lineare: emana luce solo ciò che è luminoso (sferette, campo vicino alle cariche; le frecce sono fuori dal bloom). Parte da metà risoluzione su desktop, da un quarto su mobile | desktop soglia 0,8, intensità 0,7, raggio 0,4; mobile 0,8 / 0,55 / 0,3 |
| **Profondità** | Grandezza e luce ∝ (fuoco / distanza)^k; il fuoco è il piano delle cariche. I punti lontani dal fuoco si sfocano: si allargano del cerchio di confusione e diventano più tenui e morbidi (nello shader, niente post-processing). Le cariche stanno sul piano di fuoco e restano nitide. Sul telefono, con 5 px, le particelle lontane restano visibili (dischi morbidi a circa metà luce) | k = 0,5 (grandezza), 1 (luce); sfocatura piena a 3 unità dal fuoco, fino a 5 px CSS; luce conservata al 60% |
| **Scie a cometa** | Ogni particella di campo è un'unica forma: parte dalla testa con la sua larghezza e la sua luce, si assottiglia e sfuma verso la coda (nessun pallino separato). Lunghezza = v · 0,12 s · (v / v_max)², tetto 22 px CSS: lontano dalle cariche (campo debole, particelle lente) quasi puntini, vicino strisce. Dove la scena è ingrandita più del cap. 02 a 1440×900 (277 px CSS per unità) la durata si accorcia di (277 / px per unità)^1,5: nel cap. 01, che inquadra solo campo intenso, le scie non arrivano tutte al tetto. Nessun punto in più | coda: luce finale 0,5, caduta 1,2, larghezza finale 0,5 |
| **Impulso** | Ogni 6 s una banda più luminosa corre lungo le linee | 0,7 (era 1,5: con la conversione sRGB sbiancava le cariche) |
| **NaN** | Un pixel non valido, sfocato dal bloom, annerirebbe lo schermo: il filtro di luminosità del bloom e l'uscita scartano NaN e infiniti; negli shader le basi di `pow()` sono sempre ≥ 0 | — |

Con riduci movimento: niente scie (durata 0) e niente impulso; bloom, intensità e profondità restano (non sono movimento).

### La scena capitolo per capitolo

| Capitolo | Cosa succede nella scena (scroll = scrub) | Pannello | Parola gigante |
|---|---|---|---|
| **Titolo** | La sferetta da sola, al 24% della larghezza. | q₁ | — |
| **Intro** | Nuvola di particelle sparsa che deriva lenta, scena a `dim 0.6`. Al click su "Entra" le particelle convergono nel guscio di q₁ (1,6 s). | nascosto | — |
| **01 · La carica** | Solo q₁ al centro, +1 µC. Le linee radiali escono dritte. Tre blocchi: il campo si propaga fino a riempire la scena; q₁ sale a +4 µC (le linee si accendono fino a ~4 volte tante, n ∝ \|q\|); q₁ passa a −2 µC (attraversa 0, il flusso si inverte) e il testo chiude annunciando la seconda carica. Camera: yaw 0° → 30°. | q₁ live; q₂, r, F = `—` | — |
| **02 · Due segni** | Due blocchi. Entra q₂ = +2 µC (`q2Visible` 0 → 1), q₁ torna a +2 µC, r = 20 cm: coppia + +, linee che si evitano, punto neutro al centro, compaiono le due forze (`forces` 0 → 1), uguali e opposte. Poi q₂ passa a −2 µC: le linee collegano le cariche, le forze si invertono, il modulo resta uguale. | tutti e 4 i valori | — |
| **03 · La legge** | Coppia **+2 / +2 µC** a 30 cm (stesso segno: le frecce in scala lineare puntano verso l'esterno e hanno spazio per crescere ×16; F e il grafico non cambiano, dipendono da \|q₁q₂\|). Riferimento d'inquadratura 0,355 m: contiene già le frecce a 7,5 cm, quindi la camera non zooma nel capitolo. Blocco con la formula F = k·\|q₁q₂\|/r² (i termini si accendono uno alla volta, scrub) e i termini spiegati in lista. Poi una sezione **sticky** (260 svh) con il grafico F(r): quando si ferma r è ancora 30 cm (pausa), poi 30 → 15 cm, pausa, 15 → 7,5 cm, e resta a 7,5 cm fino all'uscita. **I due passaggi sono spostamenti veri con l'onda del campo** (vedi "Onda del campo"): non seguono lo scroll, partono nel vuoto tra i segnaposto e durano 1,2 s. **Il grafico segue la scena solo nel suo stato** (`arrowLinear = 1`): quando la scena va verso il laboratorio ma il grafico è ancora visibile, mostra 7,5 cm (o 30 cm se il grafico deve ancora arrivare), anche scorrendo veloce e un punto sul grafico segue la r mostrata dalla scena; sotto, r, F e F/F(30 cm) in diretta (× 4, × 16). | F in tempo reale (× 4 quando r si dimezza) | — |
| **04 · Il laboratorio** | Sezione alta 170 svh con contenuto sticky: mentre è ferma (da `top top` a `bottom bottom`) lo scroll smette di guidare la scena (`director.pause`) e la guidano i controlli. Cariche trascinabili lungo l'asse (restano ordinate, distanza ≥ 4 cm, pareti a ±25 cm), slider q₁, q₂ (±5 µC, passo 0,1) e r (4–50 cm), vista **3D** (parte di sbieco, yaw 35° e pitch 25°, così la tridimensionalità si vede subito; trascinando il vuoto si gira attorno) o **Sezione** (camera frontale, niente orbita, solo le linee nel piano z = 0, come una figura di un libro di testo: il campo è simmetrico attorno all'asse e la sezione ne mostra una fetta; passaggio con le copie ruotate che si richiudono sul piano e si dissolvono in ~400 ms, istantaneo con riduci movimento; il cursore "carica di prova" misura nel piano z = 0), **Lascia libere** (massa 10 g, moto rallentato 50×, **niente pareti**: due cariche che si respingono volano via; la camera le segue solo sul banco, ±25 cm (`frameBox` nello stato), e quando tutte e due sono fuori dalla vista, con 40 px di margine, la simulazione si ferma, il pannello del laboratorio scrive che nel vuoto niente le ferma e **Ripristina** resta in evidenza; da lì Ripristina e slider r le rimettono a posto subito). **Contatto** (`src/physics/contact.ts`, testato): a r = r_min = 4 cm le sferette si toccano in qualunque modo ci arrivino (moto libero, trascinamento, slider r) e, conduttrici e uguali, si dividono la carica a metà, q₁ = q₂ = (q₁ + q₂)/2, con un urto anelastico (velocità del centro di massa: da ferme, zero; una carica trascinata fa da parete). È un cambio di valore: niente onda (la storia dell'onda riparte), slider e pannello aggiornati; poi agiscono le forze nuove (+2/−2 restano ferme e scariche, +3/−1 diventano +1/+1 e si respingono). Una sola divisione per contatto, finché non si separano di nuovo, **Ripristina**. Colonna ritirata a 340 px su desktop, quindi spazio libero più largo: coppia di riferimento 16 cm, tetto 60%. L'inquadratura si riadatta anche durante il trascinamento: la carica non esce mai dallo spazio libero; se il cursore va oltre il bordo la carica si allontana e la camera si allarga. Slider con area utile di 36 px e cursore di 18 px; nessun testo sotto i 13 px. Testo: due righe in serif (cosa fare: trascinare, girare); simmetria, sezione e induzione in un `<details>` «Più dettagli», chiuso di default (su mobile nascosti, come prima). Cariche cambiano subito (niente animazione dei valori, niente onda: violerebbe Gauss), la camera resta morbida. **Onda del campo** (`src/lab/wave.ts`, luce rallentata c′ = 35 cm/s in tempo mostrato): ogni spostamento ha la sua onda di Liénard–Wiechert. Trascinando, la carica insegue il puntatore con v ≤ 0,8·c′ e accelerazione ≤ 1,5 m/s² (velocità continua); slider r e Ripristina spostano le cariche in ≥ 1,05 s (Hermite da posizione e velocità attuali, più lento se servirebbe v > 0,8·c′). Nel moto libero anche la dinamica usa la forza del campo ritardato nel punto di ciascuna carica: in transito F₁ + F₂ ≠ 0 e il pannello lo scrive («In transito: … La quantità di moto mancante è nel campo.»). Oltre 0,8·c′ l'onda si dissolve: c′ efficace sale con continuità (scala logaritmica, τ 0,3 s) verso 1000·c′ e linee e forze tornano istantanee; quando le cariche rallentano torna a c′, solo dopo che la storia veloce è uscita dalla scena. Nota «luce rallentata di circa 9 × 10⁸ volte» durante l'onda. Con riduci movimento: niente onda, spostamenti immediati, forze di Coulomb istantanee. Niente parallax né stagger. | valori dai controlli, intestazione `LABORATORIO` | — |
| **05 · Le tue mani** | Finale HUD (sezione sticky 170 svh, come il 04). Coppia +2/−2 µC a 16 cm, vista frontale. Con la webcam accesa la distanza pollice–indice → r (4–50 cm); q₁ e q₂ restano sugli slider. Video 240×180 in basso a sinistra dello spazio libero con punti della mano e mirino, linee tratteggiate dalle dita alle cariche. Con la webcam spenta, negata o su touch: gli slider q₁, q₂, r. Dettagli in §7. | valori dalla mano, con indicatore di sorgente `MANO` / `MANUALE` | — |
| **Epilogo** | Due blocchi. «Quello che hai misurato»: coppia +2/−2 µC a 10 cm nella vista 3D (yaw 24°, pitch 16°), riepilogo come lista etichetta/valore (`dl.summary`, non card): legge, costante, verso, terza legge, distanza, carica, conduttore. Nel vuoto prima del secondo blocco la camera si allontana (frameRef 0,2 → 0,3 m, coppia dal 24% al 14% della larghezza) e la scena si attenua (`dim` 0,15 → 0,5). «Il modello, onestamente»: cosa è vero nel modello e cosa è scala visiva; una riga sull'onda del cap. 03 (Liénard–Wiechert, luce rallentata con il fattore calcolato da `look.ts`, la piega è radiazione) e una sulle forze istantanee del laboratorio (la stessa cosa è in «Più dettagli» del laboratorio, che su mobile è nascosto); rimando «→ fonti e crediti» alla voce della Taratura (prima c'era una riga di crediti, ripetuta nella Taratura), (il pulsante **Torna all'inizio** è in fondo alla pagina, dopo la Taratura). Indicatore e etichetta senza numero, solo il nome: `EPILOGO` (niente lineette lunghe nel sito). | tempo reale: i valori veri della coppia in scena (r 10 cm, F 3,59 N). *Prima era previsto "ultima lettura congelata": scartato, perché il pannello mostrerebbe numeri diversi dalla scena.* | — |
| **Taratura dello strumento** | Dopo l'epilogo, il registro dell'osservatorio (`src/chapters/taratura.ts`). Titolo e sottotitolo sono un blocco della scena (50svh sopra; l'ultimo blocco, quindi vale fino in fondo): la coppia dell'epilogo si attenua di più (`dim` 0,75), perché il testo lungo le passa sopra. Su mobile la colonna copre tutta la scena: `dim` 0,96, il minimo per cui, con tutte le voci aperte, nessuna riga ha più del 2% dei pixel sopra una parte della scena su cui il suo colore scende sotto 4,5:1 (`tarDim.mjs`, 375×812 e 360×740; con 0,9 restavano 6–9 righe, con 0,94 1–2; rimisurato con Inter: 0,94 lascia 2 righe a 360×740, quindi resta 0,96). Cinque voci `<details>` chiuse all'inizio: Il modello fisico, Lo strumento in numeri, Come è costruito, Il codice, Fonti e crediti. Testi approvati (fonte: `.verifiche/taratura-testi.md`). Chiudono la pagina la **firma** («Progettato da aclavd · github.com/aClavd», mono 12 px nel grigio delle etichette, più il link al codice quando `CODE_LINK_PUBLIC` è vero) e subito sotto **Torna all'inizio** (salto immediato in cima e focus sul titolo: una corsa animata attraverso tutti i capitoli sarebbe un movimento enorme). Indicatore senza numero: `TARATURA`. | tempo reale (come l'epilogo) | — |

### Parallax: la polvere di fondo

Le parole giganti sono state tolte, anche "COULOMB" sul titolo (nei capitoli finivano sopra le cariche e si mescolavano a punti e linee di campo; "± ∓" si leggeva come etichetta del segno). Il parallax controllato resta, sulla **polvere di fondo**. Rispetta la regola di CLAUDE.md (clamp 40–60 px):
- la scena è fissa: cariche, campo e frecce non si spostano con lo scroll;
- la polvere di fondo (~320 punti lontani) scorre in verticale a una frazione dello scroll;
- il testo scorre normale.

Come funziona (`dustOffset` in `src/scene/state.ts`, testato):
- tra il centro della banda di lettura di un blocco e quello del successivo, la polvere va da +50 a −50 px (o viceversa, alternando), con un coseno: lo spostamento è continuo e non supera mai ±50 px;
- la velocità è al massimo A·π/Δ: si usano solo i centri distanti almeno A·π/0,12 ≈ 1.310 px (quelli più vicini, come i passi del grafico, si saltano), quindi la polvere non va mai oltre il 12% della velocità dello scroll;
- nel laboratorio (simulazione) resta ferma; con riduci movimento è a 0;
- è uno spostamento sullo schermo applicato nello shader della polvere (`uShiftY`): i segni fantasma usano lo stesso shader con spostamento 0; le frecce sono uno strato a parte che non si sposta.

## 5. Intro

Schermo pieno `--bg-raised` al 55%: la nuvola di particelle della scena si vede dietro le frasi (velo, non sfocatura).

1. Frasi brevi (al massimo 3), centrate, Inter 300 corsivo `clamp(20px, 2.6vw, 30px)`, una alla volta:
   1. *Due cariche. Nessun contatto.*
   2. *Eppure si spingono, o si attirano.*
   3. *Questo è un osservatorio: qui quella forza si misura.*
   Dietro, attraverso un velo al 55% (`rgba(10,15,28,0.55)`, niente sfocatura), si vede la **nuvola di particelle** che poi si raccoglie nella sferetta: piena luminosità e punti ×2 prima della raccolta, e nuvola scalata sulla distanza della camera, così resta attorno alla carica e dentro lo schermo anche su mobile.
2. Sotto le frasi c'è una barra di avanzamento: 1 px, larga 240 px, traccia `--line-strong`, riempimento `--text`.
3. Alla fine compare il pulsante **`[ ENTRA ]`**: Plex Mono, angoli a parentesi disegnati con 4 filetti, niente riempimento.
4. Si entra anche con Invio. In alto a destra c'è sempre `SALTA INTRO`.

Altri comportamenti:
- L'intro si vede una volta per sessione (`sessionStorage`, in try/catch). Alle visite successive si parte dalla schermata del titolo.
- Lo scroll è bloccato finché non si entra (Lenis `stop()`), ma `SALTA INTRO` e Tab funzionano sempre.
- Dopo l'ingresso, la prima schermata mostra:
  - il titolo **Coulomb LAW** (Inter, grande, in basso a sinistra);
  - il sottotitolo in mono;
  - la parola `SCORRI` in mono.

## 6. Animazioni

Si animano solo `transform` e `opacity` nel DOM; la scena usa uniform dello shader. Easing GSAP; equivalenti CSS tra parentesi.

| # | Animazione | Durata | Easing | Note |
|---|---|---|---|---|
| A1 | Frase intro entra (opacity 0→1, y 8→0) | 700 ms | `power2.out` (`cubic-bezier(.22,.61,.36,1)`) | |
| A2 | Frase intro resta | 2.000 ms | — | |
| A3 | Frase intro esce (opacity 1→0, y 0→−8) | 500 ms | `power2.in` | |
| A4 | Barra intro (scaleX 0→1) | totale frasi ≈ 9,6 s (3 frasi) | `none` | lineare, onesta |
| A5 | Pulsante Entra appare (opacity, angoli che si allargano di 6 px) | 600 ms | `power3.out` | 200 ms dopo l'ultima frase |
| A6 | Uscita intro (overlay opacity 1→0) | 900 ms | `power2.inOut` | |
| A7 | Particelle convergono nella carica (uniform `uGather` 0→1) | 1.600 ms | `expo.out` | parte insieme ad A6 |
| A8 | Titolo dopo l'ingresso: righe in stagger (opacity, y 24→0) | 900 ms, stagger 80 ms | `power3.out` | |
| A9 | Etichetta capitolo: filetto scaleX 0→1, poi testo | 600 ms + 400 ms | `power2.out` | all'ingresso nel viewport, una volta |
| A10 | Testo capitolo: blocchi in stagger (opacity, y 20→0) | 800 ms, stagger 80 ms | `power3.out` | una volta |
| A11 | Polvere di fondo, y ±50 px (parallax) | legata allo scroll | coseno tra i centri dei blocchi | solo narrativa; ferma nel laboratorio |
| A12 | Stato scena tra keyframe | legata allo scroll | smorzamento esponenziale, τ ≈ 170 ms | nel render loop |
| A13 | Flusso particelle lungo le linee | continuo | lineare | velocità ∝ log\|E\| |
| A14 | ~~Respiro dei gusci~~ tolto: una sferetta conduttrice non pulsa | — | — | — |
| A15 | Indicatore capitolo cambia (opacity crossfade) | 300 ms | `power1.out` | |
| A20 | Titoli dei capitoli 01–04: parola per parola, ogni parola da sfocata (6 px) a nitida con una salita di 10 px, opacity 0 → 1 | 700 ms per parola, 75 ms tra una parola e l'altra | `power3.out` | solo narrativa (il titolo del laboratorio compare prima dell'interazione); niente rimbalzi né ingrandimenti; subito visibili con riduci movimento |
| A19 | Laboratorio, 3D → Sezione: le copie del campo ruotate attorno all'asse si richiudono sul piano z = 0 e si dissolvono (`section` 0 → 1) | ~400 ms (95%) | smorzamento esponenziale 7,5/s | istantaneo con riduci movimento; la camera si sposta morbida |
| A16 | HUD: angoli a parentesi del video si disegnano | 400 ms | `power2.out` | all'accensione webcam |
| A17 | HUD: mirino segue la mano | per frame | lerp 0,35 | niente tween |
| A18 | Valori del pannello | istantanei | — | uno strumento non anima i numeri: mostra il valore vero subito |

Niente parallax o stagger dentro il laboratorio (04) e il pannello: lì solo stati istantanei.

**Regole del movimento** (valgono da ora in poi per ogni animazione nuova; quelle esistenti restano come sono):
1. **La direzione di un movimento non si inverte mai.** Niente zoom avanti e poi indietro sullo stesso soggetto, niente rotazioni che si fermano e tornano indietro: ogni movimento è guidato da una sola curva continua.
2. **Titoli dei capitoli: parola per parola.** Ogni parola passa da sfocata a nitida con una piccola salita (8–12 px), 60–90 ms tra una parola e l'altra, senza rimbalzi né ingrandimenti. Solo nelle parti narrative; con riduci movimento i titoli compaiono subito (A20).
3. **Nei passaggi: veloce all'inizio, poi lento più a lungo** (ease-out), e mai un momento del tutto fermo tra due movimenti grandi.

La sfocatura dei titoli è l'unica animazione su una proprietà diversa da `transform` e `opacity` (`filter: blur`, meno di un secondo, poi tolta).

### `prefers-reduced-motion: reduce`

- **Intro:** tutte e 3 le frasi visibili insieme, barra piena, pulsante Entra subito (nessuna temporizzazione).
- **Scroll e testi:** niente Lenis, niente parallax (polvere ferma), reveal istantanei (A8–A10 a 0 ms).
- **Scena:** salta direttamente allo stato del capitolo visibile, senza scrub né smorzamento; particelle ferme lungo le linee (A13 spento).
- **Laboratorio e mani:** restano interattivi.

## 7. Elementi d'interfaccia

- **Pulsanti:** testo mono maiuscolo tra angoli a parentesi (4 filetti di 8 px, `--line-strong`; al focus e all'hover `--text`). Nessun riempimento né raggio.
- **Focus:** outline 1 px `--text` con offset 4 px; mai rimosso.
- **Slider (04, 05):** traccia 1 px `--line-strong`, cursore quadrato 12 px, valore in mono accanto.
- **HUD (05):**
  - angoli a parentesi attorno al video;
  - mirino: cerchio 1 px con 4 tacche, sulla mano;
  - linea sottile tra pollice e indice con la misura di r in mono;
  - griglia di tacche ai bordi.
  - È tutto in `--text`/`--muted`: il colore resta solo alle cariche.
- **Tratteggi:** riquadri tratteggiati da carta stellare (Space Trash) solo nel capitolo 04, per indicare l'area di trascinamento.
- **Taratura dello strumento:** voci `<details>` nello stile di «Più dettagli» del laboratorio (titolo della voce in mono maiuscolo 12 px, filetti `--line` tra le voci, testo serif 16 px); nessuna animazione, si aprono di scatto. **Valori:** quelli tra parentesi quadre nel testo approvato sono calcolati dal codice (`taraturaText.ts`, testato: k, raggio, c / c′ e c′ del cap. 03, ΔF/F dell'induzione con `inducedForceFraction` e le cariche del cap. 02, r_min, particelle da `budget.ts` con `flowCount`, e) o letti da file al momento della build dal plugin `vite.taratura.ts` (modulo `virtual:taratura`): data della build, numero dei test (Vitest eseguito dal plugin; se un test fallisce la build si ferma), dall'ultima misura salvata da `perf.mjs … salva` in `scripts/verify/perf-ultima.json` (versionato, con data e dispositivo): fotogrammi al secondo durante lo scroll di tutta la pagina (1000 / mediana; «60» se li tiene), ms di lavoro per fotogramma (mediana dello stesso scroll in un Chrome senza vsync né limite di fotogrammi: un fotogramma parte appena finito il precedente, quindi è JavaScript + composizione + GPU della pagina intera; la lookdev misurava 4–5 ms perché disegnava solo la scena e leggeva un pixel, senza la composizione del browser) e byte scaricati alla prima visita (cache spenta, caricamento + Entra + scroll di tutta la pagina, compressi come li serve l'anteprima, gzip, solo i file caricati); licenze dai file LICENSE in node_modules (GSAP e MediaPipe Tasks Vision non ne hanno: dal campo `license` del package.json), scritte accanto al nome di ogni libreria; peso della mano dai file della build, MB decimali (10⁶ byte): modello (`hand_landmarker.task`) + motore (wasm di MediaPipe, il suo JS e `vision_bundle`), il totale come somma delle due cifre arrotondate. In sviluppo il peso della mano è quello dell'ultima build in `dist/`. **Link al codice** nella firma in fondo alla pagina e sui percorsi della voce «Il codice»: pronti ma spenti (`CODE_LINK_PUBLIC` in `taratura.ts`).
- **Voce «Il codice»:** quattro pezzi di codice vero (`retardedTime`, `contact`, `openness`, le righe dello shader in cui la luce segue log|E|), letti alla build da `vite.taratura.ts` tra i segnaposto `// codice:inizio <id>` e `// codice:fine <id>` (elenco in `CODE_PIECES`; segnaposto mancante o pezzo oltre 20 righe: errore della build e del test in `vite.taratura.test.ts`). Il blocco di commento iniziale resta fuori: al suo posto una o due righe di spiegazione (Inter 15 px) e il percorso del file (mono 12 px; link a GitHub alla riga giusta quando `CODE_LINK_PUBLIC` è vero). Codice in IBM Plex Mono 12 px, `--muted`, nessun colore della sintassi, filetto a sinistra; una riga di codice per elemento: se non entra va a capo con un rientro di due caratteri oltre il suo, mai scorrimento orizzontale (anche a 360 px). `<figure>` con la didascalia: il lettore di schermo legge il codice come testo, con il nome del file.
- **Selettore di lingua «IT · EN»** (`src/i18n/index.ts`): monospace 12 px maiuscolo come l'indicatore, la lingua scelta in `--text`, l'altra in `--muted`, separate da «·». Due pulsanti con `aria-pressed`, letti nella loro lingua («IT Italiano», «EN English»), gruppo «Lingua». Nella fascia in alto, dopo il nome del capitolo (14 px di distanza; su mobile a destra della banda, che resta alta 41 px); nascosto finché l'intro è aperta, dove ce n'è uno in alto a sinistra, di fronte a «Salta intro», dentro il giro del Tab del dialogo. Italiano di partenza; la scelta si ricorda (localStorage) e `?lang=en` / `?lang=it` la impone per quella visita. Cambiare lingua ricarica la pagina e torna allo stesso punto (stessa sezione, stessa frazione, voci aperte riaperte, focus sul pulsante della lingua): ricaricare è più robusto che riscrivere la pagina aperta, perché markup, trigger e laboratorio nascono una volta sola come alla prima visita. Si perdono lo stato del laboratorio e la webcam. Numeri: italiano 8,99 e 19.404, inglese 8.99 e 19,404; date «8 dicembre 2026» / «8 December 2026».
- **Niente lineette lunghe (—)** nel sito (`noLongDash.test.ts`; nel browser `a11y.mjs`): valori assenti del pannello vuoti (per i lettori di schermo «nessun valore»), epilogo e Taratura senza numero nell'indicatore e nell'etichetta, formula del cap. 01 su due righe, formati con «∞» e «n.d.», HUD della mano senza apertura finché non c'è, grafico del cap. 03 vuoto finché non arriva il primo valore. Restano i trattini medi (Liénard–Wiechert, intervalli).
- **Rimandi «→ come funziona»:** alla fine di ogni capitolo (01 → Le sferette, 02 → Campo e linee, 03 → L'onda, laboratorio → Cosa è semplificato, 05 → Privacy), mono 12 px nel grigio delle etichette. Clic o Invio: apre la voce, salto immediato al paragrafo (come «Torna all'inizio», niente corsa animata) e focus su di esso (`tabindex="-1"`), così tastiera e lettore di schermo continuano da lì. Nome accessibile «Come funziona: …, nella Taratura dello strumento». Senza JavaScript sono link alle ancore.
- **Numeri in notazione scientifica:** non vanno mai a capo: `formatSci` usa spazi che non vanno a capo (U+00A0) tra cifra, ×, 10 e unità; anche le costanti scritte nel testo passano da `formatSci`.

### Cursore "carica di prova"

Il cursore diventa lo strumento dell'osservatorio: una piccola carica di prova positiva che misura il campo **E** dove la punti. Unifica la "sonda luminosa" attuale (le particelle che si accendono attorno al cursore): stesso strumento, stesso punto.

**Quando c'è.** Solo con `@media (hover: hover) and (pointer: fine)`. Su touch nulla cambia (niente cursore, niente sonda, come oggi). Con riduci movimento lo strumento c'è, ma senza alcun ritardo.

**Stati** (uno solo alla volta, in quest'ordine di priorità):

| Stato | Dove | Cosa si vede | Cursore di sistema |
|---|---|---|---|
| (c) controllo | pulsanti a parentesi, slider, "Salta intro", "Entra" | le stesse parentesi a squadra dei pulsanti (4 angoli da 8 px, 1 px `--text`) attorno al controllo, a 4 px dal bordo; il punto centrale resta sul mouse | nascosto |
| (d) testo e interfaccia | colonna di testo, pannello letture, indicatore di capitolo, fascia/overlay dell'intro fuori dai controlli | niente: lo strumento sparisce (e la sonda si spegne) | normale (freccia, o I sul testo) |
| (b) carica trascinabile | nel laboratorio, sopra una sferetta (stesso hit test del trascinamento) e durante il trascinamento | parentesi a squadra attorno alla sferetta, nel colore della carica; nessuna misura | nascosto |
| (a) misura | nello spazio della scena (lo spazio libero, `measureFreeArea`) | anello sottile ~11 px di raggio con 4 tacche (in alto/basso/sinistra/destra, 4 px verso l'esterno) + punto centrale 2 px + **freccia nel verso di E** che parte dal punto + accanto il valore `E 2,31 × 10⁵ N/C` (Plex Mono 12 px, `formatSci`, formato italiano). Tutto in `--particle` (neutro: non è una carica della scena) | nascosto |

**La misura (a).** Il punto del cursore viene proiettato sul **piano delle cariche**: il piano che contiene l'asse delle cariche ed è rivolto alla camera (per la simmetria assiale E sta in quel piano, quindi la freccia disegnata è fedele anche con la camera che gira). Lì si calcola E con `fieldAt` di `src/physics/field.ts`, in SI, con le cariche dello stato **mostrato** (gli stessi numeri del pannello).
- **Freccia:** direzione = E proiettato sullo schermo; lunghezza in scala logaritmica con clamp (`logScale`: 10³–10⁸ N/C → 12–40 px). Solo scala visiva: il numero accanto è quello vero.
- **Valore:** a destra dell'anello, centrato in verticale; se uscirebbe dallo spazio libero si sposta a sinistra (o sopra/sotto), così non tocca mai testo o pannello.
- **E ≈ 0:** si decide con il **rapporto di cancellazione** |E_tot| / Σ|E_i| < 0,03 (`CANCEL_RATIO` in `probe.ts`): la freccia sparisce e si legge `E ≈ 0`. Con una carica sola il rapporto vale 1 e non scatta mai (una soglia assoluta segnerebbe zone di meno di 1 px, una relativa al massimo segnerebbe gli angoli lontani). Tarato perché attorno al punto neutro del capitolo 02 (+2/+2 µC, 20 cm) a 1440×900 la zona sia un'ellisse di 6,5 × 13 px (con 0,08 sarebbe 17,5 × 35,5): il test lo verifica sull'inquadratura vera.
- **Dentro la sferetta:** `E = 0 · dentro il conduttore` (conduttore in equilibrio), anche se la sferetta è scarica; appena fuori dal guscio, il valore vero. Nel laboratorio, sopra una sferetta trascinabile, vale lo stato (b).
- Una sola carica in scena (capitolo 01): stessa misura, con la sola q₁.

**Movimento.** Il punto centrale, la freccia e il valore stanno esattamente sul mouse, senza ritardo. Solo l'anello insegue con smorzamento esponenziale (τ ≈ 50 ms); con riduci movimento nessun inseguimento. Le parentesi (b) e (c) si posizionano subito (niente tween: sono uno strumento, non un'animazione).

**La sonda luminosa.** Resta l'effetto sulle particelle del campo (si accendono attorno al cursore), ma diventa parte dello strumento: stesso punto (il centro del mirino), accesa solo nello stato (a), spenta in (b), (c), (d) e su touch. La rotazione della camera col mouse resta com'è (capitoli sì, laboratorio no).

**Disegno e prestazioni.**
- Un unico SVG `position: fixed; inset: 0; pointer-events: none; aria-hidden="true"`, z-index 12 (sopra anche il velo dell'intro, per le parentesi di "Entra" e "Salta intro"). Non copre mai testo o pannello per due ragioni: misura (a) e parentesi delle cariche (b) sono **ritagliate** sullo spazio libero (`clipPath`), e nello stato (d) lo strumento è nascosto. Le parentesi (c) stanno attorno al controllo, a 4 px.
- Pochi elementi (cerchio, 4 tacche, punto, freccia, testo, 4 parentesi), aggiornati con attributi/transform in **un solo** `requestAnimationFrame`, e solo quando il mouse si è mosso o la scena è cambiata (`scene.onFrame`).
- La zona sotto il mouse si decide con rettangoli misurati a ogni refresh (spazio libero, colonna, pannello), non con `elementFromPoint` a ogni movimento. I controlli (c) si riconoscono con `pointerenter`/`pointerleave`.
- Nessun lavoro durante lo scroll oltre all'aggiornamento nel rAF (la misura cambia anche scorrendo, perché cambia la scena).
- `cursor: none` solo sulle zone (a), (b) e (c) e solo con puntatore fine.

**Codice.**
- `src/scene/framing.ts`: `screenRay`, l'inverso esatto di `toScreen`.
- `src/scene/probe.ts` (puro, testato):
  - proiezione del punto schermo sul piano delle cariche;
  - E nel punto (`fieldAt`), con soglia, bordo della sferetta e lunghezza della freccia.
- `src/ui/cursor.ts`: SVG, macchina a stati, rAF.
- La scena espone `probeAt(x, y)` e accetta la sonda da fuori (`setProbe`); il laboratorio espone `chargeAt` e `dragging` (stesso hit test del trascinamento).

**Verifica.**
- **Test:**
  - E uguale a `fieldAt` nel punto proiettato;
  - verso uscente da una carica positiva ed entrante in una negativa;
  - `E ≈ 0` nel punto neutro di +2/+2;
  - comportamento al bordo della sferetta;
  - proiezione corretta con la camera ruotata.
- **Browser a 1440×900, 1280×720 e 1920×1080:**
  - mouse su una griglia di punti: lo stato giusto per zona e nessun elemento dello strumento sopra testo o pannello;
  - valore mostrato uguale al calcolo di fisica;
  - (b) sulle cariche del laboratorio e (c) su pulsanti e slider.

### Capitolo 05 · Le tue mani

**Idea.** Le dita diventano lo strumento che allontana e avvicina le cariche: aprendo e chiudendo pollice e indice cambi r, e nel pannello vedi F cambiare come 1/r². Estetica HUD (riferimento `references/echo-*.png`: linee sottili, angoli a parentesi, monospace spaziato, monocromo grigio-azzurro), con i soli colori caldo e freddo per le cariche.

**Struttura della sezione.** Come il laboratorio: alta 170 svh, contenuto sticky, `data-scene-hold`. Mentre è ferma (ScrollTrigger da `top top` a `bottom bottom`) lo scroll non guida la scena (`director.pause`): la guidano la mano o gli slider. Testo minimo: titolo parola per parola, due righe e la frase sulla privacy. Stato di partenza: +2/−2 µC a 16 cm, vista frontale (`camYaw` 0, `camPitch` 0, `section` 1, per leggere bene r), `frameRef` 0,16 m e `pairMax` 0,6 come nel laboratorio. Tra il laboratorio e il capitolo 05 c'è più vuoto (`#cap-04 { margin-bottom: 70svh }`, `.lab` 46 svh): il pannello del laboratorio è alto quasi quanto lo schermo a 720 px, e il passaggio della scena deve avere almeno 200 px (oggi 299 px a 1280×720, 533 a 1440×900, 815 a 375×812).

**Che cosa controlla la mano.** Solo **r** (4–50 cm), con la distanza tra pollice e indice. Le cariche q₁ e q₂ restano sugli slider, sempre visibili. Mentre la mano guida r, lo slider di r la segue ma è disattivato. Nel pannello letture l'intestazione mostra `MANO`, oppure `MANUALE` con la webcam spenta o la mano persa.

**Misura del gesto** (`src/hand/gesture.ts`, puro e testato):
- Landmark di MediaPipe: 4 = punta del pollice, 8 = punta dell'indice, 0 = polso, 9 = base del dito medio.
- **Apertura normalizzata** = |L4 − L8| / |L0 − L9|, sulle coordinate dell'immagine, con x moltiplicata per il rapporto d'aspetto del video (la profondità z non si usa, è rumorosa). Avvicinando la mano alla webcam il valore non cambia, perché numeratore e denominatore crescono insieme.
- **Calibrazione** alla prima accensione: "Apri e chiudi le dita due volte". Si prendono il 5° e il 95° percentile dell'apertura, più robusti di minimo e massimo contro i salti.
- **Quali campioni contano** (`SampleGate`, `SAMPLING` in `gesture.ts`). Con la webcam integrata del Mac la calibrazione si rovinava nell'istante in cui la mano entrava (landmark deformati, mezza mano); con la camera dell'iPhone no. Quindi si filtra l'ingresso, non il gesto:
  - la raccolta parte solo dopo **0,5 s di mano buona di fila**: punteggio di MediaPipe ≥ 0,8 (la confidenza destra/sinistra, l'unico punteggio per mano esposto dal JS) e tutti i 21 punti dentro l'immagine con un margine del 2%. Un frame senza mano, con punteggio basso o con la mano che esce fa ripartire l'attesa;
  - si scartano i campioni con punteggio basso e quelli in cui la dimensione della mano (polso–base del medio) cambia di **oltre il 20% rispetto al frame prima**: è un frame con landmark sbagliati. Il salto scarta il solo campione, non azzera l'attesa;
  - il tempo della calibrazione (4 s) conta solo mentre arrivano campioni buoni: un buco vale al più 0,1 s, quindi servono almeno 40 campioni.
- **Controllo finale** (`CALIBRATION`): servono almeno 5 campioni "chiusi" (apertura ≤ 0,35) e 5 "aperti" (≥ 0,7), e un'escursione tra 5° e 95° percentile ≥ 0,3. Se manca qualcosa la calibrazione **non si salva**, l'HUD scrive *"Riprova: apri e chiudi bene le dita"* per 3 s e la raccolta riparte da zero. Le soglie 0,35 e 0,7 sono da verificare con mani vere: in sviluppo, a ogni calibrazione non salvata, la console scrive il motivo e i due percentili.
- **Barra di calibrazione** in alto sul video: si riempie con l'apertura letta (fondo scala 1,4, solo `transform`, nessuna transizione: mostra il valore, come il pannello). Due tacche segnano le soglie "chiuse" e "aperte". Sotto, le etichette `CHIUSE` e `APERTE` diventano `CHIUSE · OK` e `APERTE · OK`, più chiare, quando ci sono abbastanza campioni. La barra è attenuata quando il frame non conta (mano che entra, attesa, salto). Righe dell'HUD in calibrazione: `MOSTRA LA MANO`, `TUTTA LA MANO NELL'INQUADRATURA`, `MANO VISTA · UN ATTIMO…`, `APRI E CHIUDI · 40%`.
- La calibrazione **resta in memoria per la sessione**: una variabile del modulo, niente localStorage. Rientrando nella sezione non va rifatta. Il link "Ricalibra" la rifà.
- **Mappatura:** r = 4 + (a − a₅)/(a₉₅ − a₅) · 46 cm, con clamp a 4–50 cm. Le dita chiuse danno 4 cm, quelle aperte 50.

**Anti-tremolio** (`src/hand/oneEuro.ts`, puro e testato). Filtro One Euro (Casiez et al., 2012) sull'apertura normalizzata. Da fermo il taglio è basso e non c'è tremolio; in movimento il taglio sale con la velocità e il ritardo è poco. Parametri: `minCutoff` 1,2 Hz, `beta` 0,3, `dCutoff` 1 Hz, tarati sul test del gradino (con i valori di partenza 1 / 0,02 la risposta impiegava 0,33 s). **Vanno ritoccati con una mano vera.** I punti disegnati nell'HUD sono quelli grezzi di MediaPipe; il mirino li ammorbidisce con il suo lerp. Test: il gradino arriva entro il tempo dato, il rumore si riduce di almeno metà, senza rumore l'uscita coincide con l'ingresso.

**Mano persa.** Se la mano manca per più di 250 ms, r si **congela** sull'ultimo valore e l'HUD scrive `MANO PERSA · r CONGELATO`; le linee verso le cariche si spengono. Quando la mano torna, il filtro riparte dal valore congelato, così r non salta.

**Webcam, modello, privacy.**
- La webcam si accende solo con il pulsante esplicito `[ ACCENDI LA WEBCAM ]`. Accanto, prima di premere, c'è la frase *"Il riconoscimento della mano avviene nel tuo browser: nessuna immagine lascia il computer."*
- **Prima di premere non si carica niente:** né MediaPipe, né il modello, né la webcam. Alla pressione:
  1. si chiede la webcam (`getUserMedia`, `ideal` 1280×720 a 30 fps, non `exact`: se la webcam non li ha il browser sceglie i più vicini; `facingMode: 'user'`, niente audio);
  2. poi si caricano con `import()` dinamico il modulo (un pezzo separato della build, ~154 kB), i file wasm da `public/mediapipe/wasm/` e il modello `public/mediapipe/hand_landmarker.task`. Tutto è **servito in locale dal progetto, nessun CDN**.
- Il video è **specchiato** (CSS `scaleX(-1)`, e i punti si disegnano specchiati allo stesso modo). Impostazioni: 1 mano, `runningMode: 'VIDEO'`, `minHandDetectionConfidence` e `minTrackingConfidence` 0,6, delegato GPU con ripiego CPU.
- Il ciclo di rilevamento gira **solo** mentre la sezione è ferma sullo schermo, al ritmo dei frame del video (`requestVideoFrameCallback`).
- **Solo in sviluppo:** ogni 2 s si contano i frame in arrivo e quelli riconosciuti. Sotto i 20 fps di riconoscimento la console scrive un avviso (al più ogni 10 s) con fps del video, tempo per riconoscimento, delegato (GPU/CPU) e la sorgente: nome della webcam, risoluzione e fps dichiarati. Così si capisce se il limite è la webcam o il riconoscimento.
- **All'uscita dalla sezione:** `track.stop()` su tutte le tracce, il video si stacca e il ciclo si ferma. Rientrando serve premere di nuovo il pulsante, che ora dice `[ RIACCENDI LA WEBCAM ]`.
- Il modello resta in memoria finché la pagina è aperta, quindi la seconda accensione è immediata.
- **Scelta della webcam.** Con la webcam accesa e più di una collegata (la webcam del Mac, l'iPhone come Camera di Continuità, una esterna) compare accanto a "Ricalibra" il menu `Webcam`, una select nativa con i nomi dei dispositivi. I nomi ci sono solo dopo il permesso, per questo il menu non c'è prima. Il cambio apre la nuova webcam e poi spegne la vecchia (`track.stop()`), senza fermare il riconoscimento. La calibrazione resta, perché è un rapporto e non dipende dalla webcam; filtro e selezione dei campioni ripartono. La scelta vale per la sessione, in una variabile e niente localStorage, quindi "Riaccendi la webcam" riapre quella. Se non c'è più, si apre quella predefinita. Collegando o scollegando un dispositivo il menu si aggiorna (`devicechange`).
- **Webcam occupata o scollegata.** Se la webcam non si apre (`NotReadableError`: di solito la usa un'altra app) il messaggio lo dice: *"La webcam non si apre: forse la sta usando un'altra app (FaceTime, Zoom…). Chiudila e riprova, oppure usa gli slider."* Se la webcam si scollega da sola (l'iPhone si allontana), il riconoscimento si ferma: *"La webcam si è scollegata: riaccendila (si apre quella disponibile) o usa gli slider."*
- **File di MediaPipe:**
  - il modello `hand_landmarker.task` (float16, versione 1, 7,8 MB) è nel repository, in `public/mediapipe/`, con `LICENSE` (Apache 2.0) e `README.md` (URL di provenienza, data, dimensione, SHA-256);
  - i wasm non sono nel repository: li copia da `node_modules` lo script `npm run copy-mediapipe` (`scripts/copy-mediapipe.mjs`), lanciato da solo prima di `dev` e di `build`.

**Ripieghi.**
- **Webcam negata o assente** (`NotAllowedError`, `NotFoundError`, …): messaggio chiaro ("Webcam non autorizzata: usa gli slider…" / "Webcam non disponibile…"). Restano gli slider q₁, q₂ e r, come nel laboratorio, e il pulsante per riprovare.
- **Touch o sotto i 760 px:** il pulsante non c'è. Il messaggio dice *"Su questo dispositivo il riconoscimento della mano è disattivato: usa gli slider."*
- **Modello che non si carica:** messaggio *"Il riconoscimento della mano non si è caricato: usa gli slider."* Alla pressione successiva si riprova da capo.
- **Riduci movimento:** l'HUD c'è, ma senza animazioni. Gli angoli a parentesi compaiono subito (A16 a 0 ms) e il mirino non insegue (A17 senza lerp).

**HUD.**
- **Il video:** largo 240 px, alto quanto chiede il rapporto d'aspetto della webcam (240 × 135 a 16:9, 240 × 180 a 4:3: niente ritaglio, così i punti restano sulla mano), in basso a sinistra dello spazio libero, con quattro angoli a parentesi che si disegnano all'accensione (A16, 400 ms, ease-out). Sopra il video, su un canvas:
  - i 21 punti della mano, piccoli;
  - le ossa, in linee da 1 px grigio-azzurre;
  - un **mirino** sul palmo (anello con quattro tacche, come il cursore "carica di prova"), che segue la mano con lerp 0,35 (A17);
  - le etichette monospace 12 px `POLLICE` e `INDICE`.
- **Collegamenti alla scena:** due linee sottili tratteggiate da 1 px uniscono la punta del pollice alla carica 1 e la punta dell'indice alla carica 2. Partono dal punto sul video, arrivano al centro della sferetta e hanno il colore della carica. Sono ritagliate sullo spazio libero, quindi non passano mai sopra testo o pannello.
- **Stato della mano:** una riga mono sotto il video, per esempio `MANO · r 12,4 cm · apertura 0,62`, `MANO PERSA · r CONGELATO` oppure `CALIBRAZIONE · apri e chiudi le dita · 40%`.
- **Spazio per il video:** con l'HUD acceso, lo spazio libero della scena perde in basso l'altezza del video più 12 px, così l'inquadratura non mette cariche e frecce sotto il video.

**Codice.**
- `src/hand/oneEuro.ts` e `src/hand/gesture.ts`: puri, con 21 test in `gesture.test.ts` (filtro, apertura normalizzata invariata scalando la mano e con il rapporto d'aspetto, selezione dei campioni: attesa di 0,5 s mentre la mano entra, punteggio basso, fuori inquadratura, salto di dimensione, mano che sparisce, sessione completa; calibrazione: percentili, tempo dei soli campioni buoni, dita chiuse o aperte mancanti, escursione piccola; mappatura con clamp, congelamento).
- `src/hand/tracker.ts`: webcam, caricamento di MediaPipe e ciclo.
- `src/hand/chapter05.ts`: markup, HUD (video, canvas, linee), collegamento con scena e director, riduzione dello spazio libero.
- `src/hand/hand.css`.

**Verifica.**
- **Chrome automatico con webcam finta** (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`):
  - prima del pulsante: nessuna richiesta di rete per MediaPipe o per il modello, nessuna webcam aperta;
  - dopo il pulsante: le richieste vanno solo a `localhost`;
  - uscendo dalla sezione: tutte le tracce passano a `ended`;
  - con il permesso negato: compaiono gli slider;
  - a 375 px: compare il messaggio per touch e mobile.
- **Con una mano vera:** solo tu. La webcam finta non mostra una mano, quindi riconoscimento, calibrazione e anti-tremolio si provano a mano.

### Accessibilità (Fase E)

- **Struttura:** `lang="it"`, un `h1` (titolo), un `h2` per capitolo e un `h3` per blocco, in ordine. Ogni sezione ha `aria-labelledby`. Il pannello letture è un `aside` con etichetta e **non** è `aria-live`: cambia di continuo con lo scroll e annuncerebbe numeri senza sosta.
- **Scena e decorazioni** (`canvas`, etichette delle frecce, cursore "carica di prova", indicatore di capitolo, HUD della mano, linee verso le cariche): `aria-hidden`. Il contenuto lo porta il testo dei capitoli; la formula ha `role="math"` con `aria-label`.
- **Intro:** `role="dialog"` modale, pagina sotto `inert`. Il Tab gira tra i pulsanti visibili del dialogo e non ne esce. Uscendo, il focus va al titolo.
- **Slider** (`src/ui/range.ts`, laboratorio e capitolo 05): a schermo l'etichetta resta corta (q₁, r). Ai lettori di schermo arrivano il nome completo ("q₁ · carica 1, in microcoulomb") e il valore con l'unità per esteso in `aria-valuetext` ("meno 2,0 microcoulomb"), non il numero grezzo. Il valore a schermo (`output`) è `aria-hidden`, così non si legge due volte.
- **Tastiera:** tutto quello che si fa con il mouse ha un controllo da tastiera. Il trascinamento delle cariche corrisponde allo slider r, l'orbita della vista 3D al pulsante Sezione/3D. Il giro con il Tab raggiunge laboratorio, capitolo 05 ed epilogo, e ogni elemento col focus scorre sullo schermo con il suo contorno.
- **Contrasto:** tutti i testi sopra 4,5:1 (minimo misurato 6,2:1, `--muted` su `--bg`). `--faint` si usa solo per linee, mai per testo.
- **Senza JavaScript:** un messaggio in `<noscript>`. Lo sfondo scuro è già sull'elemento `html`, quindi niente lampo bianco prima del CSS.
- **Riduci movimento:** come nel §6 (niente smooth scroll, parallax né flusso; reveal e intro istantanei).
- **Smooth scroll (Lenis) solo con mouse o trackpad** (`(hover: hover) and (pointer: fine)`, come il cursore «carica di prova»): sui dispositivi touch Lenis lascia comunque lo scroll nativo, quindi lì non si crea e non si scarica (import() dinamico, pezzo `lenis` a parte: circa 6 kB compressi e 2 file in meno sul telefono). Senza Lenis la pagina usa lo stesso percorso di riduci movimento (scroll del browser).

### Prestazioni (Fase E)

Misure su Chrome headless con la GPU vera (Apple M1, ANGLE Metal), sulla build di produzione:
- **Caricamento:** 10 file, 515 kB trasferiti, FCP ~260 ms in locale. MediaPipe non si scarica (0 file) finché non si preme il pulsante del capitolo 05.
- **Build in pezzi** (`vite.config.ts`):

  | Pezzo | Minificato | Compresso |
  |---|---|---|
  | Codice del sito | 86 kB | 33 kB |
  | GSAP + Lenis | 132 kB | 49 kB |
  | Three.js | 530 kB | 131 kB |
  | MediaPipe (solo al pulsante) | 154 kB | 45 kB |

  Le librerie cambiano di rado, quindi dopo un aggiornamento del sito restano in cache.
- **Scroll di tutta la pagina** a 1440×900 DPR 2, con la rotella (passa da Lenis): 60 fps, p95 16,8 ms, 0,4% dei frame sopra i 25 ms, nessun task lungo. A 375×812 DPR 3: 60 fps, nessun frame lento.
- **Laboratorio con le cariche libere** (il caso peggiore: le linee si ritracciano a ogni frame): 9,4 ms per frame di thread principale prima, **4,3 ms** dopo il passo adattivo del tracciamento (`maxStep` in `traceFieldLines`: lontano dalle cariche il passo cresce fino a 2 cm). Tracciare costa da 2 a 4 volte meno e le linee restano entro 1,5 mm da quelle a passo fisso (test). |E| lungo le linee si calcola senza allocare (`fieldMagnitudeXY`).
- **Buffer della scena:** misurato sul canvas, non sulla finestra, e ricalcolato con un ResizeObserver. Con una barra di scorrimento classica il buffer era più largo del canvas (DPR effettivo 1,52 invece di 1,5, immagine schiacciata dell'1%).
- **Dopo la grafica del lookdev (fase 1: bloom, ACES/sRGB, profondità, comete)**, stessa misura sulla build: 1440×900 DPR 2, scroll di tutta la pagina a 60 fps, p95 16,7 ms, 0,1% dei frame sopra i 25 ms, nessun task lungo; laboratorio con le cariche libere e scena ferma a 60 fps senza frame lenti. 375×812 DPR 3: 60 fps, nessun frame lento. Codice del sito 97 kB (36 kB compresso), Three.js con i passaggi del bloom 547 kB (135 kB). Nella lookdev, senza vsync, il frame intero costa ~6 ms su desktop e ~2 ms alla risoluzione di un telefono (GPU Apple M1).
- **Limite della misura:** con la CPU rallentata 4× (per simulare un telefono) Chrome produce frame da 33 ms anche quando il thread principale è fermo al 75%. Quel numero dice poco: per i telefoni serve una prova su un telefono vero.

### Verifica su Safari (da fare a mano)

Safari non si può pilotare da qui senza "Consenti automazione remota", e l'utente ha scelto di non attivarla. Prove con `npm run dev`, console aperta (Sviluppo → Mostra console JavaScript):
1. **All'apertura** la console scrive `[scena] WebGL2 · <GPU>`. Scorrere tutta la pagina: la scena deve essere uguale a Chrome (punti, frecce, linee, sezione del laboratorio).
2. **Capitolo 05, "Accendi la webcam":** Safari chiede il permesso, probabilmente a ogni visita. Poi la console scrive `[mano] modello pronto in … ms · delegato GPU`. È il punto più incerto: se c'è "ripiego sulla CPU" o `[mano] riconoscimento a … fps`, annotare la riga.
3. **Calibrazione, menu Webcam, Ricalibra** come in Chrome. Uscendo dalla sezione la spia verde della webcam si spegne.
4. **A batteria con Risparmio energia** Safari limita la pagina a 30 fps: è normale.

Cosa ci si aspetta dal codice: scena, scroll e caricamento uguali, perché tutte le API usate esistono in Safari ≥ 16.4:
- WebGL2, `requestVideoFrameCallback`, `inert`, `svh`, `overflow-x: clip`;
- wasm SIMD, che serve a MediaPipe (questa versione non ha la variante senza SIMD).

Diversi, probabilmente: il permesso della webcam chiesto più spesso e il delegato del modello. Il ripiego automatico sulla CPU c'è solo se la creazione con GPU fallisce, non se la GPU è lenta.

### Deploy (Vercel)

Scelta dell'utente: Vercel, indirizzo gratuito `*.vercel.app`, nessun dominio; repository pubblico dal 16 dicembre 2026 (MIT). Configurazione in `vercel.json` (header qui sotto) e Node 22.x in package.json; come si pubblica e cosa controllare dopo: CLAUDE.md, «Deploy».

Requisiti del sito:
- **HTTPS** (obbligatorio per la webcam; `localhost` va bene solo in sviluppo).
- **Tipi MIME:** `.wasm` come `application/wasm` (altrimenti niente compilazione in streaming) e `.task` come `application/octet-stream`.
- **Cache:** `assets/*` hanno l'hash nel nome, quindi `immutable` per un anno. `index.html` senza cache. `mediapipe/*` non ha hash: cache breve, oppure versione nel percorso se si aggiorna il modello.
- **Dimensioni:** `dist` è circa 23 MB, di cui 22 MB `mediapipe/` (wasm 14,7 MB + modello 7,8 MB), scaricati solo al pulsante del capitolo 05. Attenzione ai limiti per file degli host gratuiti.
- **Base:** se il sito non sta alla radice del dominio, impostare `base` in `vite.config.ts`. Tracker e wasm usano già `import.meta.env.BASE_URL`.
- **Niente COOP/COEP:** MediaPipe qui non usa SharedArrayBuffer. Header utile: `Permissions-Policy: camera=(self)`.
- **Incorporamento:** `Content-Security-Policy: frame-ancestors *` (oggi chiunque può mettere il sito in un iframe, come prima). Quando c'è il dominio del portfolio diventa `frame-ancestors 'self' https://<dominio>` (più l'indirizzo locale del portfolio, se lo si vuole provare in sviluppo con il sito pubblico dentro).
- **Solo il laboratorio** (`?anteprima=laboratorio`, `src/lab/labOnly.ts`): per un riquadro del portfolio di circa 864×540 (provato anche a 768×480 e 1100×690). Si monta solo il capitolo 04: niente intro, altri capitoli, indicatore, testi (il titolo resta per i lettori di schermo), nota della luce rallentata, selettore di lingua, webcam. La scena sopra, in tutta la larghezza; in basso una fascia piena (fondo del sito) con le letture in una riga (q₁, q₂, r, F, filetti sopra e sotto), i tre slider in fila e i pulsanti 3D, Sezione, Lascia libere, Ripristina; la scena si inquadra nello spazio sopra la fascia. La pagina non scorre: rotella e trackpad passano alla pagina esterna. Trascinare le cariche e girare la vista come nel sito. Quando è pronta manda alla pagina esterna `postMessage('lab-pronto')`, senza dati; il disegno si ferma quando l'iframe non si vede.
- **Modo anteprima** (`?anteprima=1`, `src/preview.ts`): per l'iframe del portfolio. Niente intro (particelle già raccolte), si parte a metà del primo blocco del capitolo 02 (le due cariche, +2 e +2 µC) con la scena già nel suo stato (`director.snap()`), il testo compare solo dopo il salto; dopo un cambio di lingua si torna invece dove si era. Niente Lenis (scroll del browser: in cima e in fondo all'iframe passa alla pagina esterna). Capitolo 05 senza pulsante della webcam, con la riga «In questa anteprima la webcam è spenta: usa gli slider, oppure apri il sito intero» (link al sito senza anteprima, `#cap-05`). Link esterni in una scheda nuova. Il sito non ha audio. Il resto (laboratorio, cursore, Taratura, riduci movimento) come sempre. Verifica: `scripts/verify/iframe.mjs`.
- **Dopo il deploy:** ripetere `perf.mjs` e `hand.mjs` puntando all'indirizzo pubblico (`COULOMB_URL`, `COULOMB_PREVIEW_URL`) e provare la webcam su HTTPS.

## 8. Cosa cambia nel codice esistente

| Cosa | Destino |
|---|---|
| `src/physics/` + 37 test | resta identico; serve solo una funzione di rotazione delle linee attorno all'asse (con test) |
| `src/sim2d/` | la sua logica (trascinamento, moto libero, etichette) è confluita nel capitolo 04; la cartella, non più montata, è stata rimossa nella Fase E. Il fallback senza WebGL è `src/scene/fallback2d.ts`. |
| `src/sections/hero, concepts, formula, closing` | riscritti. Le card dei concetti spariscono (vietate) e il contenuto diventa testo dei capitoli 01–02. La formula e il grafico F(r) passano nel 03. |
| `src/motion/` | resta (Lenis, matchMedia, ScrollTrigger); si aggiunge il driver di scroll → `SceneState` |
| nuovo `src/scene/` | renderer, particelle, shader, keyframe dei capitoli |
| `CLAUDE.md` | da aggiornare: struttura, design, fasi nuove |

### Nuove fasi

| Fase | Contenuto |
|---|---|
| **A** | Intro + capitolo 01 + scena fissa (cariche e linee a particelle, pannello letture) ✓ |
| **B** | Capitoli 02–03 ✓ |
| **C** | Capitolo 04 laboratorio (assorbe la 2D e il 3D) ✓ |
| **D** | Capitolo 05 hand tracking HUD ✓ |
| **E** | Epilogo, accessibilità, prestazioni ✓ · deploy ← *dopo la prova delle soglie con un'altra persona* |
