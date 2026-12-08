import data from 'virtual:taratura';
import { NBSP } from '../physics';
import { ScrollTrigger, scrollToElement } from '../motion/motion';
import { taraturaValues } from './taraturaText';

/**
 * "Taratura dello strumento" (dopo l'epilogo): il registro dell'osservatorio.
 * Testi approvati in .verifiche/taratura-testi.md, riprodotti parola per
 * parola; i valori tra [parentesi quadre] sono calcolati dal codice
 * (taraturaText.ts) o letti da file al momento della build (vite.taratura.ts).
 * Cinque voci <details>, chiuse all'inizio, nello stile di «Più dettagli» del
 * laboratorio; nessuna animazione (si aprono di scatto, anche con riduci
 * movimento). Titolo e sottotitolo sono un blocco della scena (l'ultimo: il
 * suo stato vale fino in fondo alla pagina): lì la coppia dell'epilogo si
 * attenua di più (dim 0,75), perché il testo lungo le passa sopra. Su mobile
 * la colonna copre tutta la scena: dim 0,96, il valore minimo per cui, con
 * tutte le voci aperte, nessuna riga ha più del 2% dei suoi pixel sopra una
 * parte della scena su cui il suo colore scende sotto 4,5:1 di contrasto
 * (scripts/verify/tarDim.mjs, rimisurato con Inter: a 0,94 nessuna a 375×812, 2 a 360×740).
 */

/**
 * Link al codice nella firma in fondo alla pagina e sui percorsi dei pezzi della
 * voce «Il codice»: pronti ma spenti finché il repository è privato. Quando
 * diventa pubblico basta mettere true (CLAUDE.md).
 * Firma e «Torna all'inizio» chiudono la pagina, dopo la Taratura.
 */
export const CODE_LINK_PUBLIC = false;
const CODE_URL = 'https://github.com/aClavd/coulomb-law';

const v = taraturaValues();
/** Valore letto alla build che manca (per esempio in sviluppo senza dist/): «n.d.». */
const ND = 'n.d.';
const or = (x: string | number | null | undefined) => (x === null || x === undefined ? ND : String(x));
const P = data.perf;
/** MB decimali (10⁶ byte), come nel README della cartella mediapipe. */
const mb = (bytes: number) => (bytes / 1e6).toFixed(1).replace('.', ',');
const W = data.weight;
const L = data.licenses;
const fonts = L.inter === L.plexMono && L.inter === L.noto ? L.inter : `Inter ${L.inter}, IBM Plex Mono ${L.plexMono}, Noto ${L.noto}`;
/** Spazio che non va a capo tra numero e unità. */
const u = (n: string, unit: string) => `${n}${NBSP}${unit}`;

/**
 * Voce «Il codice»: pezzi letti dai file alla build (vite.taratura.ts, CODE_PIECES), senza il
 * blocco di commento iniziale; sopra ognuno la spiegazione (al posto di quel commento) e il
 * percorso del file. Una riga di codice per elemento, con il rientro di seconda riga: su una
 * colonna stretta le righe vanno a capo, niente scorrimento orizzontale.
 */
const CODE_TEXT: Record<string, string> = {
  'tempo-ritardato': "Il campo che arriva in un punto è partito dalla carica un po' prima, quando la luce rallentata ha cominciato il viaggio. Questa funzione trova quell'istante t_r, che risolve t − t_r = |P − x(t_r)| / c, con il metodo di Newton.",
  contatto: "Quando le due sferette si toccano diventano un solo conduttore e si dividono la carica a metà. L'urto è anelastico: tutte e due prendono la velocità del centro di massa.",
  apertura: 'La distanza tra pollice e indice, divisa per la grandezza della mano (dal polso alla base del medio): così il valore non cambia se avvicini la mano alla webcam.',
  luce: "Un pezzo dello shader delle particelle, che gira sulla scheda grafica: la luce segue il logaritmo di |E| (aLogE), tra un minimo e un massimo.",
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const codeLine = (l: string) => `<span class="cl" style="--i:${l.length - l.trimStart().length}">${esc(l)}</span>`;
const codePiece = (c: (typeof data.code)[number]) => {
  const text = CODE_TEXT[c.id];
  if (!text) throw new Error(`[taratura] manca la spiegazione del pezzo «${c.id}»`);
  const file = CODE_LINK_PUBLIC ? `<a href="${CODE_URL}/blob/main/${c.file}#L${c.from}-L${c.to}">${c.file}</a>` : c.file;
  return `
        <figure class="tar-code" id="tar-code-${c.id}">
          <figcaption><p>${text}</p><p class="tar-code-file mono">${file}</p></figcaption>
          <pre class="mono" translate="no"><code>${c.lines.map(codeLine).join('')}</code></pre>
        </figure>`;
};

export const taraturaMarkup = `
  <section class="chapter taratura" id="taratura" data-chapter="" data-chapter-name="Taratura" aria-labelledby="tar-title">
    <div class="chapter-col">
      <div class="tar-head" data-scene='{"dim":0.75}' data-scene-mobile='{"dim":0.96}'>
        <h2 id="tar-title">Taratura dello strumento</h2>
        <p class="lead"><em>Il registro dell'osservatorio: come è fatto quello che hai visto.</em></p>
      </div>

      <details class="tar-item" id="tar-modello">
        <summary>Il modello fisico</summary>
        <p id="tar-forza"><strong>Forza.</strong> Legge di Coulomb tra due cariche puntiformi, F = k·|q₁q₂|/r², con k = ${v.k}. I numeri del pannello sono calcolati in unità SI e convertiti in µC e cm solo per mostrarli.</p>
        <p id="tar-campo" class="tar-target" tabindex="-1"><strong>Campo e linee.</strong> Il campo è la somma dei campi delle due cariche. Le linee partono dalla superficie di una sferetta e vengono tracciate seguendo la direzione di E. La luce delle particelle cresce con il logaritmo di |E|, non con |E|: altrimenti, vicino alle cariche, sarebbe tutto bianco.</p>
        <p id="tar-sferette" class="tar-target" tabindex="-1"><strong>Le sferette.</strong> Conduttori di raggio ${u(v.radiusCm, 'cm')}: la carica sta solo in superficie, e dentro E = 0. Quando c'è l'altra carica, la carica sulla superficie si sposta (induzione). La calcoliamo al primo ordine: σ ∝ 1 + a·cos θ, con a = −3(q′/q)(R/r)².</p>
        <p id="tar-onda" class="tar-target" tabindex="-1"><strong>L'onda.</strong> Quando una carica si sposta, il campo lontano non lo sa subito. Calcoliamo il campo di Liénard–Wiechert dalla posizione ritardata: fuori dal fronte resta il campo vecchio, dentro c'è quello nuovo, e nel guscio in mezzo le linee si piegano. Quella piega è radiazione. La luce è rallentata di circa ${v.slowdown} volte nel capitolo 03 (c′ = ${u(v.cPrimeCm, 'cm/s')}) e di circa ${v.slowdownLab} volte nel laboratorio (c′ = ${u(v.cPrimeLabCm, 'cm/s')}), altrimenti il fronte attraverserebbe lo schermo in un miliardesimo di secondo.</p>
        <p id="tar-semplificato" class="tar-target" tabindex="-1"><strong>Cosa è semplificato.</strong> Per la forza, le sferette contano come punti: la carica indotta aggiungerebbe circa ${v.induced10} a ${u('10', 'cm')} e ${v.induced20} a ${u('20', 'cm')}, ma alla distanza minima di ${u(v.rMinCm, 'cm')} sarebbe ${v.inducedMin} (è una stima). L'induzione si ferma al primo ordine. Al contatto l'urto tra le sferette è istantaneo e anelastico, e la radiazione che produrrebbe non è mostrata. Nel laboratorio, se le cariche vanno più veloci di 0,8·c′, l'onda si dissolve e le forze tornano istantanee. Le frecce hanno lunghezza in scala logaritmica. Non ci sono gravità, aria né supporti.</p>
      </details>

      <details class="tar-item" id="tar-numeri">
        <summary>Lo strumento in numeri</summary>
        <p><em>Misurati all'ultima build, ${data.date}.</em></p>
        <ul class="tar-list">
          <li>Particelle nella scena: ${v.pointsDesktop} su computer, ${v.pointsMobile} su telefono.</li>
          <li>Test automatici: ${or(data.tests)}.</li>
          <li>Tempo per fotogramma: ${P ? `${u(String(P.fps), 'fotogrammi')} al secondo, con circa ${u(P.workMs.toFixed(1).replace('.', ','), 'ms')} di lavoro per fotogramma su ${P.device}` : ND}.</li>
          <li>Peso della pagina: circa ${P ? u(mb(P.firstVisitBytes), 'MB') : ND} scaricati alla prima visita, più ${W ? u(W.hand, 'MB') : ND} per il riconoscimento della mano (modello ${W ? u(W.model, 'MB') : ND}, motore ${W ? u(W.engine, 'MB') : ND}), che si scarica solo se accendi la webcam.</li>
        </ul>
      </details>

      <details class="tar-item" id="tar-costruito">
        <summary>Come è costruito</summary>
        <p><strong>Stack.</strong> TypeScript senza framework, Three.js per la scena, GSAP e Lenis per lo scorrimento, MediaPipe per la mano. Gira tutto nel browser, senza server.</p>
        <p><strong>Un osservatorio, non una presentazione.</strong> C'è una sola scena fissa, e il testo le scorre sopra. Le cariche non cambiano posto quando scorri: cambia quello che guardi.</p>
        <p><strong>Due colori soltanto.</strong> Caldo è positivo, freddo è negativo. Tutto il resto è grigio-blu, così il colore porta sempre un'informazione.</p>
        <p><strong>La fisica separata dalla grafica.</strong> I calcoli stanno in un modulo senza grafica, verificato dai test. La scala dello schermo può cambiare, i numeri no.</p>
      </details>

      <details class="tar-item" id="tar-codice">
        <summary>Il codice</summary>
        <p>Quattro pezzi del codice che fa funzionare questa pagina, copiati dai file a ogni build: quello che leggi è quello che gira.</p>${data.code.map(codePiece).join('')}
      </details>

      <details class="tar-item" id="tar-fonti">
        <summary>Fonti e crediti</summary>
        <ul class="tar-list">
          <li>C.-A. de Coulomb, <i>Premier mémoire sur l'électricité et le magnétisme</i>, Académie Royale des Sciences, 1785.</li>
          <li>E. M. Purcell, D. J. Morin, <i>Electricity and Magnetism</i>, 3ª ed., 2013: induzione, e la piega delle linee di una carica che si sposta.</li>
          <li>Costanti: CODATA 2018, con e = ${v.elementaryCharge}, esatta.</li>
          <li>Caratteri: Inter e IBM Plex Mono, con alcuni segni matematici da Noto Sans Mono e Noto Sans Math (${fonts}).</li>
          <li>Librerie: Three.js (${L.three}), GSAP (${L.gsap}), Lenis (${L.lenis}), MediaPipe Tasks Vision (${L.mediapipe}). Il modello Hand Landmarker è sotto Apache 2.0.</li>
          <li id="tar-privacy" class="tar-target" tabindex="-1">Privacy: la webcam si accende solo con il pulsante e si spegne quando esci dal capitolo. Il riconoscimento gira nel tuo browser, e nessuna immagine lascia il computer. La calibrazione resta solo nella pagina aperta.</li>
        </ul>
      </details>

      <footer class="site-foot">
        <p class="site-sign mono">Progettato da aclavd · <a href="https://github.com/aClavd">github.com/aClavd</a>${CODE_LINK_PUBLIC ? ` · codice: <a href="${CODE_URL}">github.com/aClavd/coulomb-law</a>` : ''}</p>
        <button type="button" class="btn-bracket" data-epilogue="top"><span class="br"></span>Torna all'inizio</button>
      </footer>
    </div>
  </section>
`;

export function initTaratura(): void {
  // Una voce aperta o chiusa allunga o accorcia la pagina: i trigger (indicatore di capitolo) si rimisurano.
  document.querySelectorAll('#taratura details').forEach((d) => d.addEventListener('toggle', () => ScrollTrigger.refresh()));
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[data-how]');
    if (!a) return;
    const target = document.getElementById(a.hash.slice(1));
    if (!target) return;
    e.preventDefault();
    const details = target.closest('details');
    if (details && !details.open) {
      details.open = true;
      ScrollTrigger.refresh();
    }
    scrollToElement(target);
    // Una voce intera (rimando «→ fonti e crediti» dell'epilogo): il focus va sul suo titolo.
    const focus = target instanceof HTMLDetailsElement ? target.querySelector('summary') : target;
    focus?.focus({ preventScroll: true });
  });
}
