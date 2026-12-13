/** Libellés français (règles d'affichage du HANDOFF, section 5). Les listes elles-mêmes viennent de l'API (/sante). */
import type { Categorie, CategorieDepense } from './api/types';

/**
 * Les 9 catégories, dans l'ordre de l'API (service.py) : la même liste partout dans l'application.
 * Le script de vérification contrôle qu'elle est identique à celle renvoyée par /sante.
 */
export const CATEGORIES: readonly Categorie[] = [
  'alimentation', 'logement', 'transport', 'ecole', 'sante', 'communication', 'shopping', 'epargne', 'autres',
];
/** Les 8 dépenses saisies : l'épargne n'est jamais saisie, elle vaut revenu − dépenses. */
export const CATEGORIES_DEPENSES: readonly CategorieDepense[] = CATEGORIES.filter((c): c is CategorieDepense => c !== 'epargne');

export const LIBELLES_CATEGORIES: Record<Categorie, string> = {
  alimentation: 'Alimentation',
  logement: 'Logement',
  transport: 'Transport',
  ecole: 'École et formation',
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
/** Autres villes du Maroc, proposées quand on choisit « Autre ville ». */
export const AUTRES_VILLES: readonly string[] = [
  'Al Hoceïma', 'Asilah', 'Azrou', 'Béni Mellal', 'Ben Guerir', 'Berkane', 'Berrechid', 'Chefchaouen', 'Dakhla',
  'El Jadida', 'Errachidia', 'Essaouira', 'Fnideq', 'Fquih Ben Salah', 'Guelmim', 'Guercif', 'Ifrane', 'Inezgane',
  'Kelaat Sraghna', 'Kénitra', 'Khémisset', 'Khénifra', 'Khouribga', 'Ksar El Kébir', 'Laâyoune', 'Larache',
  'Martil', "M'diq", 'Midelt', 'Mohammédia', 'Nador', 'Ouarzazate', 'Oued Zem', 'Safi', 'Salé', 'Sefrou', 'Settat',
  'Sidi Kacem', 'Sidi Slimane', 'Skhirat', 'Tan-Tan', 'Taourirt', 'Taroudant', 'Taza', 'Témara', 'Tétouan',
  'Tinghir', 'Tiznit', 'Youssoufia', 'Zagora',
].sort((a, b) => a.localeCompare(b, 'fr'));

/** Ville affichée pour un profil : le nom précis si « Autre ville » a été complétée. */
export function libelleVilleProfil(p: { ville: string; ville_precise?: string }): string {
  return p.ville === 'Autre' && p.ville_precise ? p.ville_precise : libelleVille(p.ville);
}

export function libelleVille(v: string): string {
  return VILLES_AFFICHEES[v] ?? v;
}

export function libelleStatut(p: string): string {
  return p === 'etudiant' ? 'Étudiant(e)' : 'Salarié(e)';
}
