/** Alias lisibles des types générés depuis application/docs/openapi.json (npm run generer:api). */
import type { components } from './schema';

type S = components['schemas'];

export type Sante = S['Sante'];
export type FicheProfil = S['FicheProfil'];
export type Groupe = S['Groupe'];
export type ConseilMois = S['ConseilMois'];
export type ReponsePredire = S['ReponsePredire'];
export type ReponseAnnee = S['ReponseAnnee'];
export type ReponseAnalyse = S['ReponseAnalyse'];
export type ReponseRisquePerso = S['ReponseRisquePerso'];
export type RisqueMois = S['RisqueMois'];
export type LigneAnalyse = S['LigneAnalyse'];
export type PartsPct = S['PartsPct'];
export type MontantsDh = S['MontantsDh'];

export type Profil = S['Profil'];
export type DemandeMois = S['DemandeMois'];
export type DemandeAnalyse = S['DemandeAnalyse'];
export type DemandeRisquePerso = S['DemandeRisquePerso'];
export type Depenses = S['Depenses'];
export type Budgets = S['Budgets'];
export type ErreurValidation = S['ValidationError'];

/** Les 9 catégories (clés des parts et des montants). */
export type Categorie = keyof PartsPct;
/** Les 8 dépenses saisies (l'épargne est calculée par l'API). */
export type CategorieDepense = keyof Depenses;
