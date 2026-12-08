/**
 * Contatto tra due sferette conduttrici UGUALI (stesso raggio): toccandosi
 * diventano un solo conduttore e, per simmetria, si dividono la carica a
 * metà: q₁′ = q₂′ = (q₁ + q₂)/2. La carica totale si conserva.
 *
 * L'urto è completamente anelastico (le sferette restano a contatto): tutte e
 * due prendono la velocità del centro di massa, così la quantità di moto si
 * conserva. Partite da ferme con forze uguali e opposte, quella velocità è 0.
 * Dopo il contatto agiscono le forze delle cariche nuove (con +2 e −2 µC
 * restano ferme e scariche; con +3 e −1 diventano +1 e +1 e si respingono).
 */
export interface ContactResult {
  /** Cariche dopo il contatto (stessa unità di quelle date). */
  q1: number;
  q2: number;
  /** Velocità comune dopo l'urto (m/s). */
  v: number;
}

// codice:inizio contatto (mostrato nella Taratura, voce «Il codice»: al massimo 20 righe)
export function contact(q1: number, q2: number, m1: number, v1: number, m2: number, v2: number): ContactResult {
  const q = (q1 + q2) / 2;
  return { q1: q, q2: q, v: (m1 * v1 + m2 * v2) / (m1 + m2) };
}
// codice:fine contatto
