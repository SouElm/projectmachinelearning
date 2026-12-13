/**
 * État partagé : compte connecté, profil financier, mois choisi, dépenses réelles enregistrées,
 * adresse et état de l'API (/sante).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { adresseParDefaut } from '../api/adresse';
import { creerClientApi, type ClientApi } from '../api/client';
import { messageErreur } from '../api/erreurs';
import type { ReponseAnalyse, Sante } from '../api/types';
import * as comptes from '../comptes';
import type { Utilisateur } from '../comptes';
import {
  corpsProfil,
  signatureProfil,
  stockage,
  type MoisEnregistre,
  type MoisEnregistres,
  type ProfilUtilisateur,
} from '../stockage';

type EtatSante =
  | { etat: 'chargement' }
  | { etat: 'ok'; donnees: Sante }
  | { etat: 'erreur'; message: string };

type Contexte = {
  pret: boolean;
  utilisateur: Utilisateur | null;
  inscrire: (nom: string, email: string, motDePasse: string) => Promise<void>;
  connecter: (email: string, motDePasse: string) => Promise<void>;
  deconnecter: () => Promise<void>;
  supprimerCompte: () => Promise<void>;

  profil: ProfilUtilisateur | null;
  enregistrerProfil: (p: ProfilUtilisateur) => Promise<void>;

  /** Mois étudié dans tous les écrans (1 à 12, année 2026). */
  mois: number;
  choisirMois: (m: number) => void;

  /** Dépenses réelles enregistrées, par mois. */
  moisEnregistres: MoisEnregistres;
  /** Enregistre les dépenses réelles d'un mois et renvoie leur analyse par l'API. */
  enregistrerDepenses: (mois: number, depenses: MoisEnregistre['depenses']) => Promise<ReponseAnalyse>;
  supprimerDepenses: (mois: number) => Promise<void>;
  /** Analyse du mois si elle correspond au profil actuel, sinon null. */
  analyseDuMois: (mois: number) => ReponseAnalyse | null;

  adresse: string;
  adresseEstParDefaut: boolean;
  changerAdresse: (a: string | null) => Promise<void>;
  api: ClientApi;
  sante: EtatSante;
  verifierSante: () => Promise<void>;
};

const ContexteReact = createContext<Contexte | null>(null);

export function FournisseurApp({ children }: { children: ReactNode }) {
  const [pret, setPret] = useState(false);
  const [utilisateur, setUtilisateur] = useState<Utilisateur | null>(null);
  const [profil, setProfil] = useState<ProfilUtilisateur | null>(null);
  const [mois, setMois] = useState(new Date().getMonth() + 1);
  const [moisEnregistres, setMoisEnregistres] = useState<MoisEnregistres>({});
  const [adresseSaisie, setAdresseSaisie] = useState<string | null>(null);
  const [sante, setSante] = useState<EtatSante>({ etat: 'chargement' });

  const adresse = adresseSaisie ?? adresseParDefaut();
  const api = useMemo(() => creerClientApi(adresse), [adresse]);

  /** Charge les données d'un compte (ou les vide à la déconnexion). */
  const chargerUtilisateur = useCallback(async (u: Utilisateur | null) => {
    setUtilisateur(u);
    if (!u) {
      setProfil(null);
      setMoisEnregistres({});
      return;
    }
    const [p, m] = await Promise.all([stockage.lireProfil(u.id), stockage.lireMois(u.id)]);
    setProfil(p);
    setMoisEnregistres(m);
  }, []);

  useEffect(() => {
    (async () => {
      const [a, u] = await Promise.all([stockage.lireAdresse(), comptes.utilisateurConnecte()]);
      setAdresseSaisie(a);
      await chargerUtilisateur(u);
      setPret(true);
    })();
  }, [chargerUtilisateur]);

  const verifierSante = useCallback(async () => {
    setSante({ etat: 'chargement' });
    try {
      setSante({ etat: 'ok', donnees: await api.sante() });
    } catch (e) {
      setSante({ etat: 'erreur', message: messageErreur(e) });
    }
  }, [api]);

  // Au démarrage et à chaque changement d'adresse : vérifier que l'API répond.
  useEffect(() => {
    if (pret) verifierSante();
  }, [pret, verifierSante]);

  const majMois = useCallback(
    async (f: (m: MoisEnregistres) => MoisEnregistres) => {
      if (!utilisateur) return;
      // Relu depuis le stockage : deux mises à jour rapprochées ne s'écrasent pas.
      const suivant = f(await stockage.lireMois(utilisateur.id));
      await stockage.ecrireMois(utilisateur.id, suivant);
      setMoisEnregistres(suivant);
    },
    [utilisateur],
  );

  const analyser = useCallback(
    (p: ProfilUtilisateur, m: number, depenses: MoisEnregistre['depenses']) =>
      api.analyser({ ...corpsProfil(p), mois: m, depenses }),
    [api],
  );

  // Version des modèles servis par l'API (connue une fois /sante lu).
  const versionModeles = sante.etat === 'ok' ? sante.donnees.version_modeles : undefined;
  const analyseAJour = useCallback(
    (e: MoisEnregistre, p: ProfilUtilisateur) =>
      e.signature === signatureProfil(p) && (versionModeles === undefined || e.versionModeles === versionModeles),
    [versionModeles],
  );

  // Profil modifié, modèles réentraînés (ou données reprises d'une ancienne version) :
  // on recalcule les analyses périmées.
  const recalculEnCours = useRef(false);
  useEffect(() => {
    if (!profil || sante.etat !== 'ok' || recalculEnCours.current) return;
    const sig = signatureProfil(profil);
    const perimes = Object.values(moisEnregistres).filter((e) => !analyseAJour(e, profil));
    if (perimes.length === 0) return;
    recalculEnCours.current = true;
    (async () => {
      const recalcules: MoisEnregistre[] = [];
      for (const e of perimes) {
        try {
          recalcules.push({ ...e, signature: sig, versionModeles, analyse: await analyser(profil, e.mois, e.depenses) });
        } catch {
          // API indisponible : on réessaiera au prochain changement.
        }
      }
      if (recalcules.length) {
        await majMois((m) => {
          const suivant = { ...m };
          for (const r of recalcules) if (suivant[r.mois]) suivant[r.mois] = { ...suivant[r.mois], signature: r.signature, versionModeles: r.versionModeles, analyse: r.analyse };
          return suivant;
        });
      }
      recalculEnCours.current = false;
    })();
  }, [profil, sante.etat, versionModeles, moisEnregistres, analyser, analyseAJour, majMois]);

  const valeur: Contexte = {
    pret,
    utilisateur,
    inscrire: async (nom, email, mdp) => chargerUtilisateur(await comptes.inscrire(nom, email, mdp)),
    connecter: async (email, mdp) => chargerUtilisateur(await comptes.connecter(email, mdp)),
    deconnecter: async () => {
      await comptes.deconnecter();
      await chargerUtilisateur(null);
    },
    supprimerCompte: async () => {
      if (utilisateur) await comptes.supprimerCompte(utilisateur.id);
      await chargerUtilisateur(null);
    },

    profil,
    enregistrerProfil: async (p) => {
      if (!utilisateur) return;
      await stockage.ecrireProfil(utilisateur.id, p);
      setProfil(p);
    },

    mois,
    choisirMois: setMois,

    moisEnregistres,
    enregistrerDepenses: async (m, depenses) => {
      if (!profil) throw new Error('Profil manquant');
      const analyse = await analyser(profil, m, depenses);
      await majMois((tous) => ({
        ...tous,
        [m]: { mois: m, depenses, enregistreLe: new Date().toISOString(), signature: signatureProfil(profil), versionModeles, analyse },
      }));
      return analyse;
    },
    supprimerDepenses: (m) =>
      majMois((tous) => {
        const { [m]: _, ...reste } = tous;
        return reste;
      }),
    analyseDuMois: (m) => {
      const e = moisEnregistres[m];
      return e?.analyse && profil && analyseAJour(e, profil) ? e.analyse : null;
    },

    adresse,
    adresseEstParDefaut: adresseSaisie === null,
    changerAdresse: async (a) => {
      if (a) await stockage.ecrireAdresse(a);
      else await stockage.effacerAdresse();
      setAdresseSaisie(a);
    },
    api,
    sante,
    verifierSante,
  };

  return <ContexteReact.Provider value={valeur}>{children}</ContexteReact.Provider>;
}

export function useApp(): Contexte {
  const c = useContext(ContexteReact);
  if (!c) throw new Error('useApp doit être utilisé dans FournisseurApp');
  return c;
}

/** Seuil de risque d'épargne (5 % du revenu), lu dans /sante. */
export function useSeuil(): number {
  const { sante } = useApp();
  return sante.etat === 'ok' ? sante.donnees.seuil_risque_pct : 5;
}
