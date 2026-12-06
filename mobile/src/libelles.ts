/** Libellés français (règles d'affichage du HANDOFF, section 5). Les listes elles-mêmes viennent de l'API (/sante). */
import type { Categorie } from './api/types';

export const LIBELLES_CATEGORIES: Record<Categorie, string> = {
  alimentation: 'Alimentation',
  logement: 'Logement',
  transport: 'Transport',
  ecole: 'École',
  sante: 'Santé',
  communication: 'Communication',
  shopping: 'Shopping',
  epargne: 'Épargne',
  autres: 'Autres',
};

export function libelleCategorie(c: string): string {
  return LIBELLES_CATEGORIES[c as Categorie] ?? c;
}

export const NOMS_MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];
export const MOIS_COURTS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

export function nomMois(m: number): string {
  const n = NOMS_MOIS[m - 1] ?? String(m);
  return n.charAt(0).toUpperCase() + n.slice(1);
}

/** Les villes de l'API sont sans accents (« Fes ») : on les affiche avec. */
const VILLES_AFFICHEES: Record<string, string> = { Fes: 'Fès', Meknes: 'Meknès', Autre: 'Autre ville' };
export function libelleVille(v: string): string {
  return VILLES_AFFICHEES[v] ?? v;
}

export function libelleStatut(p: string): string {
  return p === 'etudiant' ? 'Étudiant(e)' : 'Salarié(e)';
}

export const MENTION_INDICATIF =
  'Indicatif, appris sur des données marocaines 2026 simulées et calibrées sur le HCP et un formulaire ; ' +
  "ce n'est pas un conseil financier personnalisé.";
