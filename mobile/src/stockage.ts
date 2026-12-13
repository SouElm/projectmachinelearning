/**
 * Stockage local (AsyncStorage) : rien ne quitte l'appareil, à part les appels à l'API.
 * Les données de chaque compte sont rangées sous sa propre clé (monbudget:u:<id>:…).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Depenses, ReponseAnalyse } from './api/types';
import type { ProfilUtilisateur } from './profil';

export { corpsProfil, signatureProfil, type ProfilUtilisateur } from './profil';

const CLES = {
  adresse: 'monbudget:adresse',
  comptes: 'monbudget:comptes',
  session: 'monbudget:session',
  profil: (u: string) => `monbudget:u:${u}:profil`,
  mois: (u: string) => `monbudget:u:${u}:mois`,
  // Anciennes clés (avant les comptes) : reprises par le premier compte créé.
  ancienProfil: 'monbudget:profil',
  ancienHistorique: 'monbudget:historique',
};

/**
 * Dépenses réelles d'un mois, telles que saisies, et l'analyse de l'API calculée pour ce profil.
 * `analyse` vaut null tant qu'elle n'a pas pu être calculée (API injoignable, profil modifié…).
 */
export type MoisEnregistre = {
  mois: number;
  depenses: Required<{ [K in keyof Depenses]: number }>;
  enregistreLe: string;
  signature: string | null;
  /** Version des modèles (/sante) qui a produit l'analyse : si elle change, l'analyse est recalculée. */
  versionModeles?: string;
  analyse: ReponseAnalyse | null;
};

export type MoisEnregistres = Record<number, MoisEnregistre>;

export type Compte = { id: string; nom: string; email: string; sel: string; empreinte: string; creeLe: string };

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
  lireAdresse: () => lire<string>(CLES.adresse),
  ecrireAdresse: (a: string) => ecrire(CLES.adresse, a),
  effacerAdresse: () => AsyncStorage.removeItem(CLES.adresse),

  lireComptes: async () => (await lire<Compte[]>(CLES.comptes)) ?? [],
  ecrireComptes: (c: Compte[]) => ecrire(CLES.comptes, c),
  lireSession: () => lire<string>(CLES.session),
  ecrireSession: (id: string) => ecrire(CLES.session, id),
  effacerSession: () => AsyncStorage.removeItem(CLES.session),

  lireProfil: async (u: string) => nettoyerProfil(await lire<ProfilUtilisateur & { mois?: number }>(CLES.profil(u))),
  ecrireProfil: (u: string, p: ProfilUtilisateur) => ecrire(CLES.profil(u), p),

  lireMois: async (u: string) => (await lire<MoisEnregistres>(CLES.mois(u))) ?? {},
  ecrireMois: (u: string, m: MoisEnregistres) => ecrire(CLES.mois(u), m),

  effacerUtilisateur: (u: string) => AsyncStorage.multiRemove([CLES.profil(u), CLES.mois(u)]),

  /** Reprend le profil et les dépenses enregistrés avant l'arrivée des comptes, puis efface les anciennes clés. */
  async reprendreAnciennesDonnees(u: string): Promise<void> {
    const profil = nettoyerProfil(await lire<ProfilUtilisateur & { mois?: number }>(CLES.ancienProfil));
    const historique = (await lire<{ mois: number; enregistreLe: string; reelDh: Record<string, number> }[]>(CLES.ancienHistorique)) ?? [];
    if (profil) await ecrire(CLES.profil(u), profil);
    if (historique.length) {
      const mois: MoisEnregistres = {};
      for (const h of historique) {
        const r = h.reelDh ?? {};
        mois[h.mois] = {
          mois: h.mois,
          depenses: {
            alimentation: r.alimentation ?? 0,
            logement: r.logement ?? 0,
            transport: r.transport ?? 0,
            ecole: r.ecole ?? 0,
            sante: r.sante ?? 0,
            communication: r.communication ?? 0,
            shopping: r.shopping ?? 0,
            autres: r.autres ?? 0,
          },
          enregistreLe: h.enregistreLe,
          signature: null, // l'analyse sera recalculée avec le profil actuel
          analyse: null,
        };
      }
      await ecrire(CLES.mois(u), mois);
    }
    const anciennes = (await AsyncStorage.getAllKeys()).filter(
      (k) => k === CLES.ancienProfil || k === CLES.ancienHistorique || k === 'monbudget:analyse' || k.startsWith('monbudget:saisie:'),
    );
    if (anciennes.length) await AsyncStorage.multiRemove(anciennes);
  },
};

/** Ne garde que les variables du profil (un ancien profil contenait aussi le mois). */
function nettoyerProfil(p: (ProfilUtilisateur & { mois?: number }) | null): ProfilUtilisateur | null {
  if (!p) return null;
  return {
    salaire: p.salaire,
    profil: p.profil,
    enfants: p.enfants,
    ville: p.ville,
    loge_famille: p.loge_famille,
    ...(p.ville_precise ? { ville_precise: p.ville_precise } : {}),
  };
}
