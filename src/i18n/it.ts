/**
 * Tutti i testi del sito, in italiano (lingua di partenza). Le stesse chiavi
 * stanno in en.ts: dove l'inglese è null si usa l'italiano. Test: i18n.test.ts.
 *
 * Regole per chi traduce:
 * - {nome}: segnaposto per un valore calcolato dal codice (numeri già nel
 *   formato della lingua, con l'unità quando serve). Nella traduzione restano
 *   tutti, con lo stesso nome, in qualunque ordine.
 * - I tag HTML dentro un testo (<strong>, <i>, <sub>, <br>…) restano: danno
 *   colore (class="pos" caldo, class="neg" freddo), corsivo delle grandezze,
 *   pedici. Il test controlla che siano gli stessi.
 * -   è uno spazio che non va a capo (tra numero e unità).
 * - Niente lineette lunghe; i trattini medi (Liénard–Wiechert, 4–50 cm) sì.
 * - «max N»: lunghezza massima consigliata, dove lo spazio è poco
 *   (etichette monospace maiuscole, pulsanti, pannello, HUD).
 * Una chiave per riga: en.ts si confronta riga per riga.
 * Restano fuori solo i messaggi di console per lo sviluppo e il codice
 * mostrato nella voce «Il codice» della Taratura.
 */
export const it = {
  meta: {
    /** <title>: scheda del browser. Nome del sito, di solito uguale. */
    title: 'Coulomb LAW',
    /** <meta name="description">: anteprime dei link e motori di ricerca. Meglio sotto i 220 caratteri. */
    description: 'Coulomb LAW: un osservatorio sulla forza tra due cariche elettriche. Una scena 3D che segue la lettura, un laboratorio da provare e un finale in cui r si controlla con le dita, via webcam e tutto nel browser.',
    /** <noscript> di index.html, solo senza JavaScript: senza JavaScript non si sceglie la lingua, quindi compaiono tutte e due, prima l'italiano e sotto l'inglese. */
    noscript: 'Coulomb LAW è un osservatorio interattivo: la scena, il pannello delle letture e il laboratorio funzionano con JavaScript. Attivalo per vedere la pagina.',
    /** og:image:alt e twitter:image:alt (index.html): descrizione dell'immagine di anteprima dei link (public/og.jpg), letta da chi non la vede. Solo in italiano: le anteprime non eseguono JavaScript. Meglio sotto i 200 caratteri. */
    imageAlt: 'Una carica positiva, calda, e una negativa, fredda, con le linee del campo elettrico che le uniscono e le frecce della forza; a sinistra il titolo Coulomb LAW.',
  },

  lang: {
    /** Selettore «IT · EN» (intro e fascia in alto): nome del gruppo per i lettori di schermo. */
    group: 'Lingua',
    /** Pulsante IT, letto «IT Italiano»: il nome della lingua nella lingua stessa, di solito non si traduce. */
    nameIt: 'Italiano',
    /** Pulsante EN, letto «EN English»: come sopra. */
    nameEn: 'English',
  },

  intro: {
    /** Titolo del dialogo dell'intro, solo per i lettori di schermo. */
    dialogTitle: 'Introduzione',
    /** Pulsante in alto a destra dell'intro, monospace maiuscolo. Max 16. */
    skip: 'Salta intro',
    /** Le tre frasi dell'intro, una alla volta al centro. Max 60 ciascuna. */
    phrase1: 'Due cariche. Nessun contatto.',
    phrase2: 'Eppure si spingono, o si attirano.',
    phrase3: 'Questo è un osservatorio: qui quella forza si misura.',
    /** Pulsante per entrare, tra parentesi a squadra. Max 12. */
    enter: 'Entra',
  },

  title: {
    /** Indicatore di capitolo in alto (monospace maiuscolo) prima del capitolo 01. Max 16. */
    chapterName: 'Osservatorio',
    /** Riga sopra il titolo, monospace maiuscolo. Max 45. */
    kicker: 'Un osservatorio per la legge di Coulomb',
    /** Titolo del sito (h1): nome, di solito uguale. */
    h1: 'Coulomb <em>LAW</em>',
    /** Sottotitolo sotto il titolo. */
    sub: 'La forza tra due cariche elettriche, osservata e misurata. Le letture del pannello sono sempre quelle vere.',
    /** Invito a scorrere, monospace maiuscolo. Max 12. */
    scrollCue: 'Scorri',
  },

  common: {
    /** Rimando «→ come funziona» alla fine dei capitoli, monospace. Max 20. */
    how: 'come funziona',
    /** Nome per i lettori di schermo di un rimando: {what} è la voce (ch01.howWhat…). */
    howName: 'Come funziona: {what}',
    /** Nome completo di un rimando: {name} è howName (o epilogue.howName). */
    howAria: '{name}, nella Taratura dello strumento',
    /** Valore che manca (numero non calcolabile, misura non ancora fatta). Max 6. */
    nd: 'n.d.',
  },

  ch01: {
    /** Nome del capitolo: etichetta «01 ── LA CARICA» e indicatore in alto, monospace maiuscolo. Max 16. */
    name: 'La carica',
    title: 'Una carica riempie lo spazio',
    /** {elementary}: quante cariche elementari in 1 µC (6,24 × 10¹²). */
    lead: 'Quella che vedi è una sferetta di metallo carica, sospesa nel vuoto: +1 µC, cioè circa {elementary} cariche elementari. Con piccole sfere cariche appese a una bilancia di torsione, nel 1785, Charles-Augustin de Coulomb pubblicò la prima misura precisa di questa forza.',
    p1: "La sferetta è un conduttore: la carica sta tutta sulla superficie, e ogni punto acceso ne mostra un po'. Attorno, in ogni punto dello spazio, c'è un campo elettrico <i>E</i>. Le particelle che scorrono lungo le linee sono una visualizzazione del campo: nel campo, in realtà, non si muove niente.",
    h3More: 'Più carica, più linee',
    pMore: 'La sferetta resta la stessa, ma da +1 µC a +4 µC la superficie si riempie: i punti accesi diventano quattro volte tanti. E anche le linee che escono diventano circa quattro volte tante: a parità di distanza il campo è quattro volte più intenso.',
    /** Formula a margine, monospace, due righe. */
    asideMore: 'E = k · q / r²<br>q × 4 → E × 4',
    h3Sign: 'Il segno decide il verso',
    pSign1: 'Il campo esce dalle cariche <strong class="pos">positive</strong> ed entra in quelle <strong class="neg">negative</strong>. Scorrendo la carica passa per lo zero (la sferetta resta lì, scarica) e torna negativa: il flusso disegnato si inverte e ora va verso il centro.',
    pSign2: 'Da sola, però, una carica non sente nessuna forza: nel pannello q₂, r e F sono vuoti. Serve una seconda carica.',
    /** Voce del rimando, in common.howName. */
    howWhat: 'le sferette',
  },

  ch02: {
    /** Nome del capitolo (etichetta e indicatore). Max 16. */
    name: 'Due segni',
    title: 'Arriva la seconda carica',
    lead: "Due cariche positive da +2 µC, a 20 cm l'una dall'altra. Le loro linee si piegano e si evitano: a metà strada c'è un punto in cui il campo è nullo.",
    p1: "Ora c'è qualcosa da misurare. Ogni carica sente una forza che la spinge lontano dall'altra: le due frecce hanno la <strong>stessa lunghezza</strong> e versi opposti. È la terza legge di Newton, F₁ = −F₂, e nel pannello trovi il loro modulo comune.",
    h3: 'Segni opposti si attirano',
    p2: 'Scorrendo, q₂ attraversa lo zero e diventa <strong class="neg">negativa</strong>. Le linee non si evitano più: escono dalla carica positiva ed entrano in quella negativa, collegandole.',
    p3: "Le forze cambiano verso e ora tirano le cariche l'una verso l'altra. Il modulo invece non cambia: dipende da |q₁ · q₂|, non dai segni.",
    /** Riga a margine, monospace. */
    aside: 'q₁q₂ &gt; 0 → repulsione  ·  q₁q₂ &lt; 0 → attrazione',
    howWhat: 'campo e linee',
  },

  ch03: {
    /** Nome del capitolo (etichetta e indicatore). Max 16. */
    name: 'La legge',
    title: 'Una riga per la forza',
    /** La formula letta dai lettori di schermo. */
    formulaAria: 'F uguale k per il valore assoluto di q1 per q2, diviso r al quadrato',
    /** Spiegazione dei termini, monospace. {k}: 8,99 × 10⁹. */
    termK: '{k} N·m²/C², la costante di Coulomb',
    termQ: 'il prodotto delle cariche, in C²: raddoppi una carica, raddoppia F',
    termR: 'il quadrato della distanza, in m²',
    /** {force}: la forza a 30 cm, con l'unità. */
    p1: 'Due cariche da +2 µC a 30 cm: la forza vale {force}. Qui le frecce sono in scala lineare: la parte fuori dalla carica è proporzionale alla forza, e il trattino chiaro ne segna la lunghezza a 30 cm. Ora avviciniamo le cariche.',
    h3: 'Metà distanza, quattro volte la forza',
    p2: 'Da 30 a 15 cm la forza non raddoppia: diventa <strong>quattro</strong> volte più grande, perché r compare al quadrato. Dimezza ancora, a 7,5 cm, e si moltiplica di nuovo per quattro: sedici volte in tutto. Le frecce, rispetto al trattino chiaro, fanno lo stesso.',
    howWhat: "l'onda",
    /** Grafico F(r): etichette degli assi, monospace. Max 8. */
    axisR: 'r (cm)',
    axisF: 'F (N)',
    /** Sotto il grafico: rapporto con la forza a {ref} cm. Max 14. */
    ratio: 'F / F({ref} cm)',
  },

  lab: {
    /** Nome del capitolo 04 (etichetta e indicatore). Max 16. */
    name: 'Il laboratorio',
    title: 'Ora prova tu',
    hint: "Trascina le cariche lungo l'asse. In 3D trascina il vuoto per girare attorno al campo.",
    /** Voce chiusa sotto l'invito, monospace maiuscolo. Max 20. */
    more: 'Più dettagli',
    more1: "Il campo è simmetrico attorno all'asse: la vista Sezione ne mostra una fetta, come la figura di un libro.",
    more2: "Avvicinandole, la carica sulle sferette si sposta: verso l'altra se i segni sono opposti, dalla parte opposta se sono uguali (induzione).",
    more3: "La forza non arriva subito: spostando una carica, l'altra la sente solo quando la raggiunge il fronte del campo, con la luce rallentata come nel capitolo 03. Nel frattempo le due forze non sono uguali e opposte: la quantità di moto che manca è nel campo.",
    howWhat: 'cosa è semplificato',
    /** Pulsanti (monospace maiuscolo, tra parentesi a squadra). Max 14 ciascuno. */
    viewGroup: 'Vista',
    view3d: '3D',
    viewSection: 'Sezione',
    free: 'Lascia libere',
    reset: 'Ripristina',
    /** Messaggi sotto i pulsanti (monospace, letti dai lettori di schermo). */
    msgNull: 'Una carica è nulla: nessuna forza, nessun moto.',
    /** {slowdown}: quante volte è rallentato il moto (50). */
    msgFree: 'Cariche libere: massa 10 g ciascuna, moto rallentato {slowdown}×.',
    msgAway: 'Le cariche sono uscite dalla vista: nel vuoto niente le ferma, e si allontanerebbero per sempre. Premi Ripristina.',
    msgFast: "Troppo veloce per la luce rallentata: l'onda si dissolve e il campo torna istantaneo.",
    msgTouchSame: 'Le sferette si sono toccate: avevano già la stessa carica.',
    msgTouchZero: 'Le sferette si sono toccate e si sono divise la carica: ora sono tutte e due scariche.',
    /** {q}: la carica di ciascuna, con µC. */
    msgTouchSplit: 'Le sferette si sono toccate e si sono divise la carica: ora q₁ = q₂ = {q}.',
  },

  range: {
    /** Slider q₁, q₂, r (laboratorio e capitolo 05): nome completo per i lettori di schermo. */
    q1: 'carica 1, in microcoulomb',
    q2: 'carica 2, in microcoulomb',
    r: 'distanza, in centimetri',
    /** Unità scritte per esteso, nel valore letto dai lettori di schermo. */
    unitMicro: 'microcoulomb',
    unitCm: 'centimetri',
    /** Valore letto: {value} senza segno, {unit} per esteso. */
    valuePos: 'più {value} {unit}',
    valueNeg: 'meno {value} {unit}',
    value: '{value} {unit}',
  },

  readings: {
    /** Pannello letture (monospace): nome per i lettori di schermo. */
    aria: 'Letture dello strumento',
    /** Intestazione del pannello, maiuscolo. Max 10. */
    head: 'Letture',
    /** Modo del pannello, accanto all'intestazione, maiuscolo. Max 12 ciascuno. */
    modeLive: 'tempo reale',
    modeLab: 'laboratorio',
    modeHand: 'mano',
    modeManual: 'manuale',
    /** Nomi delle righe accanto ai simboli (q₁ carica 1…). Su telefono stanno in 4 colonne: max 9. */
    q1: 'carica 1',
    q2: 'carica 2',
    r: 'distanza',
    F: 'forza',
    /** Valore vuoto, solo per i lettori di schermo. */
    empty: 'nessun valore',
    /** Nota sotto le letture. */
    noteNone: 'Nessuna forza.',
    noteSingle: 'Una sola carica: nessuna forza da misurare.',
    noteRepulsion: 'Repulsione: F₁ = −F₂.',
    noteAttraction: 'Attrazione: F₁ = −F₂.',
    /** Durante l'onda: {f1} e {f2} sono i due moduli, con N. */
    noteTransit: 'In transito: F₁ = {f1}, F₂ = {f2}. La quantità di moto mancante è nel campo.',
  },

  slowLight: {
    /** Nota in alto a destra durante l'onda, monospace minuscolo. {factor}: 4 × 10⁸. Max 45. */
    text: 'luce rallentata di circa {factor} volte',
  },

  cursor: {
    /** Valore accanto al cursore «carica di prova», monospace. Max 30. */
    inside: 'E = 0 · dentro il conduttore',
    zero: 'E ≈ 0',
    /** {value}: il campo con l'unità (N/C). */
    field: 'E {value}',
  },

  hand: {
    /** Nome del capitolo 05 (etichetta e indicatore). Max 16. */
    name: 'Le tue mani',
    title: 'Le tue mani',
    /** Invito, monospace. */
    hint: 'Apri e chiudi pollice e indice: r segue le tue dita, da 4 a 50 cm, e nel pannello F cambia come 1/r².',
    privacy: 'Il riconoscimento della mano avviene nel tuo browser: nessuna immagine lascia il computer.',
    /** Al posto della riga sopra, su telefono e schermi stretti. */
    privacyOff: 'Su questo dispositivo il riconoscimento della mano è disattivato: usa gli slider.',
    /** Al posto della riga sopra nel modo anteprima (?anteprima=1, sito dentro un iframe). {link}: previewLink. */
    privacyPreview: 'In questa anteprima la webcam è spenta: usa gli slider, oppure {link}.',
    /** Testo del link al sito intero (si apre in una scheda nuova), nella riga sopra. */
    previewLink: 'apri il sito intero',
    /** Pulsante tra parentesi a squadra. Max 22. */
    start: 'Accendi la webcam',
    restart: 'Riaccendi la webcam',
    /** Link sotto il pulsante, monospace. Max 12. */
    recal: 'Ricalibra',
    /** Etichetta del menu delle webcam, monospace. Max 8. */
    camera: 'Webcam',
    /** Webcam senza nome nel menu ({n} = 1, 2…). */
    cameraN: 'Webcam {n}',
    /** Webcam senza nome nei messaggi. */
    cameraAny: 'webcam',
    howWhat: 'la privacy',
    /** Messaggi sotto i pulsanti (monospace, letti dai lettori di schermo). */
    msgCalibrate: 'Calibrazione: apri e chiudi le dita due volte.',
    msgReady: 'Pronto: r segue le tue dita.',
    msgCamera: 'Accendo la webcam…',
    msgModel: 'Carico il riconoscimento della mano (dal sito, non da internet)…',
    msgCalibrated: 'Calibrazione già fatta in questa sessione. "Ricalibra" per rifarla.',
    /** {label}: nome della webcam. */
    msgSwitching: 'Passo a «{label}»…',
    msgSwitched: 'Webcam: «{label}».',
    msgUnplugged: 'La webcam si è scollegata: riaccendila (si apre quella disponibile) o usa gli slider.',
    msgDenied: 'Webcam non autorizzata: usa gli slider. Puoi riprovare dalle impostazioni del browser.',
    msgBusy: "La webcam non si apre: forse la sta usando un'altra app (FaceTime, Zoom…). Chiudila e riprova, oppure usa gli slider.",
    msgModelFailed: 'Il riconoscimento della mano non si è caricato: usa gli slider.',
    msgNoCamera: 'Webcam non disponibile: usa gli slider.',
    /** Calibrazione non riuscita: nell'HUD sotto il video (max 36)… */
    retry: 'Riprova: apri e chiudi bene le dita',
    /** …e nei messaggi sotto i pulsanti. */
    msgRetry: 'Riprova: apri e chiudi bene le dita.',
    /** HUD sotto il video (240 px), monospace maiuscolo. Max 32. */
    hudShow: 'MOSTRA LA MANO',
    hudWhole: "TUTTA LA MANO NELL'INQUADRATURA",
    hudSeen: 'MANO VISTA · UN ATTIMO…',
    /** {p}: avanzamento della calibrazione (0–100). */
    hudOpenClose: 'APRI E CHIUDI · {p}%',
    hudLost: 'MANO PERSA · r CONGELATO',
    /** {r}: distanza in cm; {a}: apertura delle dita (0,00–1,40). */
    hudTracking: 'MANO · r {r} cm',
    hudTrackingOpen: 'MANO · r {r} cm · apertura {a}',
    /** Tacche della barra di calibrazione, monospace maiuscolo. Max 12. */
    hudClosed: 'CHIUSE',
    hudOpen: 'APERTE',
    hudClosedOk: 'CHIUSE · OK',
    hudOpenOk: 'APERTE · OK',
    /** Etichette sulle dita nel video, monospace maiuscolo. Max 10. */
    hudThumb: 'POLLICE',
    hudIndex: 'INDICE',
  },

  epilogue: {
    /** Etichetta e indicatore (senza numero). Max 16. */
    name: 'Epilogo',
    title: 'Quello che hai misurato',
    lead: 'Due cariche si attirano o si respingono con una forza che dipende solo da quanto sono cariche e da quanto sono lontane.',
    /** Riepilogo: etichetta (monospace maiuscolo, max 12) e valore. */
    sumLaw: 'Legge',
    sumLawValue: '<i>F</i> = <i>k</i> · |<i>q</i><sub>1</sub><i>q</i><sub>2</sub>| / <i>r</i><sup>2</sup>',
    sumConstant: 'Costante',
    /** {k}: la costante con l'unità. */
    sumConstantValue: '<i>k</i> = {k}',
    sumDirection: 'Verso',
    sumDirectionValue: 'segni uguali si respingono, segni opposti si attirano',
    sumThird: 'Terza legge',
    sumThirdValue: 'F₁ = −F₂: stesso modulo, versi opposti',
    sumDistance: 'Distanza',
    sumDistanceValue: 'r dimezzata → F × 4',
    sumCharge: 'Carica',
    sumChargeValue: 'q₁ raddoppiata → F × 2',
    sumConductor: 'Conduttore',
    sumConductorValue: 'la carica sta sulla superficie; dentro la sferetta E = 0',
    h3: 'Il modello, onestamente',
    /** {k}: la costante con cinque cifre e l'unità. */
    p1: 'Due sferette conduttrici nel vuoto, trattate come cariche puntiformi per la forza. I numeri del pannello sono calcolati in unità SI con k = {k}; la lunghezza delle frecce, invece, è in una scala scelta per stare sullo schermo.',
    /** {factor}: quante volte è rallentata la luce (4 × 10⁸). */
    p2: 'Nel capitolo 03, quando una carica si sposta, il campo è quello di Liénard–Wiechert, con la luce rallentata di circa {factor} volte perché il fronte si veda. La piega che il fronte lascia nelle linee è radiazione.',
    p3: 'Anche nel laboratorio la forza aspetta il fronte del campo: finché è in viaggio le due forze non sono uguali e opposte, e la quantità di moto che manca è nel campo.',
    p4: 'Il riconoscimento della mano gira nel tuo browser: nessuna immagine lascia il computer.',
    /** Rimando alla voce «Fonti e crediti», monospace. Max 20. */
    how: 'fonti e crediti',
    /** Nome del rimando per i lettori di schermo, in common.howAria. */
    howName: 'Fonti e crediti',
  },

  taratura: {
    /** Indicatore in alto (senza numero), monospace maiuscolo. Max 16. */
    name: 'Taratura',
    title: 'Taratura dello strumento',
    lead: "Il registro dell'osservatorio: come è fatto quello che hai visto.",
    /** Titoli delle voci <details>, monospace maiuscolo. Max 28. */
    model: 'Il modello fisico',
    /** {k}: la costante con l'unità. */
    force: '<strong>Forza.</strong> Legge di Coulomb tra due cariche puntiformi, F = k·|q₁q₂|/r², con k = {k}. I numeri del pannello sono calcolati in unità SI e convertiti in µC e cm solo per mostrarli.',
    field: '<strong>Campo e linee.</strong> Il campo è la somma dei campi delle due cariche. Le linee partono dalla superficie di una sferetta e vengono tracciate seguendo la direzione di E. La luce delle particelle cresce con il logaritmo di |E|, non con |E|: altrimenti, vicino alle cariche, sarebbe tutto bianco.',
    /** {radius}: il raggio in cm, senza unità. */
    spheres: "<strong>Le sferette.</strong> Conduttori di raggio {radius} cm: la carica sta solo in superficie, e dentro E = 0. Quando c'è l'altra carica, la carica sulla superficie si sposta (induzione). La calcoliamo al primo ordine: σ ∝ 1 + a·cos θ, con a = −3(q′/q)(R/r)².",
    /** {slowdown}, {slowdownLab}: quante volte è rallentata la luce (4 × 10⁸, 9 × 10⁸); {cPrime}, {cPrimeLab}: c′ in cm/s, senza unità. */
    wave: "<strong>L'onda.</strong> Quando una carica si sposta, il campo lontano non lo sa subito. Calcoliamo il campo di Liénard–Wiechert dalla posizione ritardata: fuori dal fronte resta il campo vecchio, dentro c'è quello nuovo, e nel guscio in mezzo le linee si piegano. Quella piega è radiazione. La luce è rallentata di circa {slowdown} volte nel capitolo 03 (c′ = {cPrime} cm/s) e di circa {slowdownLab} volte nel laboratorio (c′ = {cPrimeLab} cm/s), altrimenti il fronte attraverserebbe lo schermo in un miliardesimo di secondo.",
    /** {induced10}, {induced20}, {inducedMin}: percentuali calcolate; in italiano con l'articolo («il 2%», «lo 0,3%»), in inglese solo il numero («2%»). {rMin}: distanza minima in cm, senza unità. */
    simplified: "<strong>Cosa è semplificato.</strong> Per la forza, le sferette contano come punti: la carica indotta aggiungerebbe circa {induced10} a 10 cm e {induced20} a 20 cm, ma alla distanza minima di {rMin} cm sarebbe oltre {inducedMin} (è una stima). L'induzione si ferma al primo ordine. Al contatto l'urto tra le sferette è istantaneo e anelastico, e la radiazione che produrrebbe non è mostrata. Nel laboratorio, se le cariche vanno più veloci di 0,8·c′, l'onda si dissolve e le forze tornano istantanee. Le frecce hanno lunghezza in scala logaritmica. Non ci sono gravità, aria né supporti.",
    numbers: 'Lo strumento in numeri',
    /**
     * Riga in corsivo sopra l'elenco, due fonti con due date (nel formato della lingua, 8 dicembre 2026).
     * measuredBuild: {date} giorno della build (sull'host del sito). measuredPerf: {date} giorno della
     * misura di perf.mjs, {device} taratura.device; manca se non c'è una misura salvata.
     */
    measuredBuild: 'Dalla build del {date}: particelle, test e peso del riconoscimento della mano.',
    measuredPerf: 'Dalla misura del {date}, su {device}: tempo per fotogramma e peso della pagina alla prima visita.',
    /** {desktop}, {mobile}: numero di particelle, con il separatore delle migliaia. */
    particles: 'Particelle nella scena: {desktop} su computer, {mobile} su telefono.',
    /** {n}: numero dei test, o n.d. */
    tests: 'Test automatici: {n}.',
    /** {fps}: fotogrammi al secondo; {ms}: millisecondi di lavoro (il dispositivo è in measuredPerf). */
    frame: 'Tempo per fotogramma: {fps} fotogrammi al secondo, con circa {ms} ms di lavoro per fotogramma.',
    /** Senza misura salvata. */
    frameNd: 'Tempo per fotogramma: n.d..',
    /** Il computer della misura: {gpu} scheda grafica, {chrome} versione, {w}×{h} finestra, {dpr} densità dei pixel del canvas. */
    device: '{gpu}, Chrome {chrome}, finestra {w}×{h}, DPR del canvas {dpr}',
    /** Come sopra, con la CPU rallentata {cpu} volte. */
    deviceCpu: '{gpu}, Chrome {chrome}, finestra {w}×{h}, DPR del canvas {dpr}, CPU ×{cpu}',
    /** {page}, {hand}, {model}, {engine}: pesi con «MB», o n.d. */
    weight: 'Peso della pagina: circa {page} scaricati alla prima visita, più {hand} per il riconoscimento della mano (modello {model}, motore {engine}), che si scarica solo se accendi la webcam.',
    built: 'Come è costruito',
    stack: '<strong>Stack.</strong> TypeScript senza framework, Three.js per la scena, GSAP e Lenis per lo scorrimento, MediaPipe per la mano. Gira tutto nel browser, senza server.',
    observatory: "<strong>Un osservatorio, non una presentazione.</strong> C'è una sola scena fissa, e il testo le scorre sopra. Le cariche non cambiano posto quando scorri: cambia quello che guardi.",
    colors: "<strong>Due colori soltanto.</strong> Caldo è positivo, freddo è negativo. Tutto il resto è grigio-blu, così il colore porta sempre un'informazione.",
    physics: '<strong>La fisica separata dalla grafica.</strong> I calcoli stanno in un modulo senza grafica, verificato dai test. La scala dello schermo può cambiare, i numeri no.',
    code: 'Il codice',
    codeIntro: 'Quattro pezzi del codice che fa funzionare questa pagina, copiati dai file a ogni build: quello che leggi è quello che gira.',
    /** Spiegazioni sopra i pezzi di codice (il codice resta com'è). */
    codeRetarded: "Il campo che arriva in un punto è partito dalla carica un po' prima, quando la luce rallentata ha cominciato il viaggio. Questa funzione trova quell'istante t_r, che risolve t − t_r = |P − x(t_r)| / c, con il metodo di Newton.",
    codeContact: "Quando le due sferette si toccano diventano un solo conduttore e si dividono la carica a metà. L'urto è anelastico: tutte e due prendono la velocità del centro di massa.",
    codeOpenness: 'La distanza tra pollice e indice, divisa per la grandezza della mano (dal polso alla base del medio): così il valore non cambia se avvicini la mano alla webcam.',
    codeLight: 'Un pezzo dello shader delle particelle, che gira sulla scheda grafica: la luce segue il logaritmo di |E| (aLogE), tra un minimo e un massimo.',
    sources: 'Fonti e crediti',
    srcCoulomb: "C.-A. de Coulomb, <i>Premier mémoire sur l'électricité et le magnétisme</i>, Académie Royale des Sciences, 1785.",
    srcPurcell: 'E. M. Purcell, D. J. Morin, <i>Electricity and Magnetism</i>, 3ª ed., 2013: induzione, e la piega delle linee di una carica che si sposta.',
    /** {e}: la carica elementare con l'unità. */
    srcConstants: 'Costanti: CODATA 2018, con e = {e}, esatta.',
    /** {licenses}: le licenze dei caratteri (SIL OFL 1.1). */
    srcFonts: 'Caratteri: Inter e IBM Plex Mono, con alcuni segni matematici da Noto Sans Mono e Noto Sans Math ({licenses}).',
    /** {three}, {gsap}, {lenis}, {mediapipe}: nomi delle licenze (MIT, Apache 2.0). */
    srcLibraries: 'Librerie: Three.js ({three}), GSAP ({gsap}), Lenis ({lenis}), MediaPipe Tasks Vision ({mediapipe}). Il modello Hand Landmarker è sotto Apache 2.0.',
    /** Nome della licenza di GSAP, in srcLibraries al posto di {gsap} (le altre sono sigle: MIT, Apache 2.0). */
    licenseNoCharge: 'licenza Standard “no charge”',
    privacy: 'Privacy: la webcam si accende solo con il pulsante e si spegne quando esci dal capitolo. Il riconoscimento gira nel tuo browser, e nessuna immagine lascia il computer. La calibrazione resta solo nella pagina aperta.',
  },

  foot: {
    /** Firma in fondo alla pagina, monospace. {github}: link al profilo. */
    sign: 'Progettato da aclavd · {github}',
    /** Come sopra, quando il codice è pubblico: {code} link al repository. */
    signCode: 'Progettato da aclavd · {github} · codice: {code}',
    /** Pulsante in fondo alla pagina, tra parentesi a squadra. Max 20. */
    top: "Torna all'inizio",
  },
};

export type Messages = typeof it;
