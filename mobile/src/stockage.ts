/** Stockage local (AsyncStorage) : rien ne quitte l'appareil, à part les appels à l'API. */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Categorie, CategorieDepense, DemandeMois, ReponseAnalyse } from './api/types';

const CLES = {
  profil: 'monbudget:profil',
  adresse: 'monbudget:adresse',
  saisie: (mois: number) => `monbudget:saisie:${mois}`,
  analyse: 'monbudget:analyse',
  historique: 'monbudget:historique',
};

/** Profil saisi + mois choisi (corps de /predire). */
export type ProfilUtilisateur = DemandeMois & {
  enfants: number;
  loge_famille: boolean;
  /** Nom de la ville quand « Autre ville » est choisie (affichage seulement : l'API reçoit « Autre »). */
  ville_precise?: string;
};

/** Saisie de l'écran Dépenses, gardée telle que tapée (texte). */
export type Saisie = {
  depenses: Partial<Record<CategorieDepense, string>>;
  budgets: Partial<Record<Categorie, string>>;
};

/** Dernière analyse, avec le profil pour lequel elle a été calculée. */
export type AnalyseEnregistree = { signature: string; mois: number; reponse: ReponseAnalyse };

export type EntreeHistorique = {
  mois: number;
  nomMois: string;
  enregistreLe: string;
  salaire: number;
  profil: string;
  totalDepensesDh: number;
  epargneReelleDh: number;
  epargneReellePct: number;
  moisARisqueReel: boolean;
  depassementSalaire: boolean;
  reelDh: Record<string, number>;
  conseilleDh: Record<string, number>;
  budgetsDh: Record<string, number>;
  groupeSelonDepenses: string;
};

async function lire<T>(cle: string): Promise<T | null> {
  try {
    const brut = await AsyncStorage.getItem(cle);
    return brut ? (JSON.parse(brut) as T) : null;
  } catch {
    return null; // donnée illisible : on repart de zéro plutôt que de planter
  }
}

async function ecrire(cle: string, valeur: unknown): Promise<void> {
  await AsyncStorage.setItem(cle, JSON.stringify(valeur));
}

export const stockage = {
  lireProfil: () => lire<ProfilUtilisateur>(CLES.profil),
  ecrireProfil: (p: ProfilUtilisateur) => ecrire(CLES.profil, p),

  lireAdresse: () => lire<string>(CLES.adresse),
  ecrireAdresse: (a: string) => ecrire(CLES.adresse, a),
  effacerAdresse: () => AsyncStorage.removeItem(CLES.adresse),

  lireSaisie: (mois: number) => lire<Saisie>(CLES.saisie(mois)),
  ecrireSaisie: (mois: number, s: Saisie) => ecrire(CLES.saisie(mois), s),

  lireAnalyse: () => lire<AnalyseEnregistree>(CLES.analyse),
  ecrireAnalyse: (a: AnalyseEnregistree) => ecrire(CLES.analyse, a),

  lireHistorique: async () => (await lire<EntreeHistorique[]>(CLES.historique)) ?? [],
  ecrireHistorique: (h: EntreeHistorique[]) => ecrire(CLES.historique, h),
};

/** Identifie un profil (hors mois) : une analyse n'est réutilisée que pour le même profil. */
export function signatureProfil(p: ProfilUtilisateur): string {
  return JSON.stringify([p.salaire, p.profil, p.enfants, p.ville, p.loge_famille]);
}

/** Corps de /predire_annee (le profil sans le mois). */
export function corpsProfil(p: ProfilUtilisateur) {
  return { salaire: p.salaire, profil: p.profil, enfants: p.enfants, ville: p.ville, loge_famille: p.loge_famille };
}
