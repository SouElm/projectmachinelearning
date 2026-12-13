/** Profil financier : les variables lues par les modèles. Sans import React Native (testé sous Node). */
import type { Profil } from './api/types';

/** Variables du profil financier : exactement les entrées des modèles (le mois est choisi à part). */
export type ProfilUtilisateur = Profil & {
  enfants: number;
  loge_famille: boolean;
  /** Nom de la ville quand « Autre ville » est choisie (affichage seulement : l'API reçoit « Autre »). */
  ville_precise?: string;
};

/** Identifie un profil : une analyse n'est valable que pour le profil avec lequel elle a été calculée. */
export function signatureProfil(p: ProfilUtilisateur): string {
  return JSON.stringify([p.salaire, p.profil, p.enfants, p.ville, p.loge_famille]);
}

/** Corps commun des requêtes : les seules variables lues par les modèles (sans le nom précis de la ville). */
export function corpsProfil(p: ProfilUtilisateur): Profil {
  return { salaire: p.salaire, profil: p.profil, enfants: p.enfants, ville: p.ville, loge_famille: p.loge_famille };
}
