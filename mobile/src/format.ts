/** Formats d'affichage en français : « 6 000 DH », « 59,9 % ». */

/** Espace insécable : « 6 000 DH » ne se coupe jamais en fin de ligne. */
const ESPACE = ' ';

/** 6000 → « 6 000 » (arrondi à l'unité, séparateur de milliers = espace). */
export function nombre(n: number): string {
  const arrondi = Math.round(n);
  const signe = arrondi < 0 ? '−' : '';
  const chiffres = Math.abs(arrondi).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE);
  return signe + chiffres;
}

/** Montant arrondi au DH : 6000 → « 6 000 DH ». Avec signe : 708 → « +708 DH ». */
export function dh(n: number, options: { signe?: boolean } = {}): string {
  const plus = options.signe && Math.round(n) > 0 ? '+' : '';
  return `${plus}${nombre(n)}${ESPACE}DH`;
}

/** Part en % avec une décimale : 59.9 → « 59,9 % ». */
export function pct(n: number): string {
  return `${n.toFixed(1).replace('.', ',')}${ESPACE}%`;
}

/** Probabilité (0 à 1) en % entier : 0.952 → « 95 % ». */
export function probabilite(p: number): string {
  return `${Math.round(p * 100)}${ESPACE}%`;
}

/** Saisie utilisateur → nombre (accepte « 6 000 », « 6000,5 »). Renvoie null si vide ou invalide. */
export function lireNombre(texte: string): number | null {
  const propre = texte.replace(/[\s  ]/g, '').replace(',', '.');
  if (propre === '') return null;
  const n = Number(propre);
  return Number.isFinite(n) ? n : null;
}

/** Pourcentage sans décimale inutile : 5 → « 5 % », 7.5 → « 7,5 % ». */
export function pctSimple(n: number): string {
  return `${String(n).replace('.', ',')}${ESPACE}%`;
}
