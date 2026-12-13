import data from 'virtual:taratura';
import { NBSP, formatFixed, formatInt } from '../physics';
import { LANG, M, fmt } from '../i18n';
import { formatDate } from '../i18n/messages';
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

const v = taraturaValues(LANG);
const T = M.taratura;
const ND = M.common.nd;
const P = data.perf;
const W = data.weight;
/** Licenze lette alla build; «no-charge» (GSAP) ha un nome da tradurre, gli altri sono sigle. */
const L = Object.fromEntries(Object.entries(data.licenses).map(([k, x]) => [k, x === 'no-charge' ? T.licenseNoCharge : x])) as typeof data.licenses;
const fonts = L.inter === L.plexMono && L.inter === L.noto ? L.inter : `Inter ${L.inter}, IBM Plex Mono ${L.plexMono}, Noto ${L.noto}`;
/** Valore con l'unità, separati da uno spazio che non va a capo; «n.d.» se manca. */
const u = (n: number | null | undefined, unit: string, decimals = 1) =>
  n === null || n === undefined || Number.isNaN(n) ? ND : `${formatFixed(LANG, n, decimals)}${NBSP}${unit}`;
/** Pesi letti alla build: MB con il punto decimale ("23.0"). */
const mbOf = (s: string | undefined) => (s === undefined ? null : Number(s));
const device = P?.device
  ? fmt(P.device.cpu > 1 ? T.deviceCpu : T.device, { ...P.device, dpr: formatFixed(LANG, P.device.dpr, 1) })
  : ND;
const frame = P
  ? fmt(T.frame, { fps: Number.isInteger(P.fps) ? String(P.fps) : formatFixed(LANG, P.fps, 1), ms: formatFixed(LANG, P.workMs, 1) })
  : T.frameNd;
/**
 * Due fonti, due date: la build (sull'host: particelle, test, peso della mano dai file) e l'ultima
 * misura di perf.mjs sul computer di chi sviluppa (tempo per fotogramma, peso della prima visita).
 */
const measured = [
  fmt(T.measuredBuild, { date: formatDate(LANG, data.date) }),
  ...(P ? [fmt(T.measuredPerf, { date: formatDate(LANG, P.date), device })] : []),
].join(' ');

/**
 * Voce «Il codice»: pezzi letti dai file alla build (vite.taratura.ts, CODE_PIECES), senza il
 * blocco di commento iniziale; sopra ognuno la spiegazione (al posto di quel commento) e il
 * percorso del file. Una riga di codice per elemento, con il rientro di seconda riga: su una
 * colonna stretta le righe vanno a capo, niente scorrimento orizzontale.
 */
const CODE_TEXT: Record<string, string> = {
  'tempo-ritardato': T.codeRetarded,
  contatto: T.codeContact,
  apertura: T.codeOpenness,
  luce: T.codeLight,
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

const github = '<a href="https://github.com/aClavd">github.com/aClavd</a>';
const codeLink = `<a href="${CODE_URL}">github.com/aClavd/coulomb-law</a>`;

export const taraturaMarkup = `
  <section class="chapter taratura" id="taratura" data-chapter="" data-chapter-name="${T.name}" aria-labelledby="tar-title">
    <div class="chapter-col">
      <div class="tar-head" data-scene='{"dim":0.75}' data-scene-mobile='{"dim":0.96}'>
        <h2 id="tar-title">${T.title}</h2>
        <p class="lead"><em>${T.lead}</em></p>
      </div>

      <details class="tar-item" id="tar-modello">
        <summary>${T.model}</summary>
        <p id="tar-forza">${fmt(T.force, { k: v.k })}</p>
        <p id="tar-campo" class="tar-target" tabindex="-1">${T.field}</p>
        <p id="tar-sferette" class="tar-target" tabindex="-1">${fmt(T.spheres, { radius: v.radiusCm })}</p>
        <p id="tar-onda" class="tar-target" tabindex="-1">${fmt(T.wave, { slowdown: v.slowdown, cPrime: v.cPrimeCm, slowdownLab: v.slowdownLab, cPrimeLab: v.cPrimeLabCm })}</p>
        <p id="tar-semplificato" class="tar-target" tabindex="-1">${fmt(T.simplified, { induced10: v.induced10, induced20: v.induced20, rMin: v.rMinCm, inducedMin: v.inducedMin })}</p>
      </details>

      <details class="tar-item" id="tar-numeri">
        <summary>${T.numbers}</summary>
        <p><em>${measured}</em></p>
        <ul class="tar-list">
          <li>${fmt(T.particles, { desktop: v.pointsDesktop, mobile: v.pointsMobile })}</li>
          <li>${fmt(T.tests, { n: data.tests === null ? ND : formatInt(LANG, data.tests) })}</li>
          <li>${frame}</li>
          <li>${fmt(T.weight, {
            page: u(P ? P.firstVisitBytes / 1e6 : null, 'MB'),
            hand: u(mbOf(W?.hand), 'MB'),
            model: u(mbOf(W?.model), 'MB'),
            engine: u(mbOf(W?.engine), 'MB'),
          })}</li>
        </ul>
      </details>

      <details class="tar-item" id="tar-costruito">
        <summary>${T.built}</summary>
        <p>${T.stack}</p>
        <p>${T.observatory}</p>
        <p>${T.colors}</p>
        <p>${T.physics}</p>
      </details>

      <details class="tar-item" id="tar-codice">
        <summary>${T.code}</summary>
        <p>${T.codeIntro}</p>${data.code.map(codePiece).join('')}
      </details>

      <details class="tar-item" id="tar-fonti">
        <summary>${T.sources}</summary>
        <ul class="tar-list">
          <li>${T.srcCoulomb}</li>
          <li>${T.srcPurcell}</li>
          <li>${fmt(T.srcConstants, { e: v.elementaryCharge })}</li>
          <li>${fmt(T.srcFonts, { licenses: fonts })}</li>
          <li>${fmt(T.srcLibraries, { three: L.three, gsap: L.gsap, lenis: L.lenis, mediapipe: L.mediapipe })}</li>
          <li id="tar-privacy" class="tar-target" tabindex="-1">${T.privacy}</li>
        </ul>
      </details>

      <footer class="site-foot">
        <p class="site-sign mono">${fmt(CODE_LINK_PUBLIC ? M.foot.signCode : M.foot.sign, { github, code: codeLink })}</p>
        <button type="button" class="btn-bracket" data-epilogue="top"><span class="br"></span>${M.foot.top}</button>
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
