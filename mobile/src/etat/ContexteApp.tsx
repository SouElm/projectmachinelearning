/** État partagé : profil, adresse de l'API, état de l'API (/sante), dernière analyse et historique. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { adresseParDefaut } from '../api/adresse';
import { creerClientApi, type ClientApi } from '../api/client';
import { messageErreur } from '../api/erreurs';
import type { Sante } from '../api/types';
import {
  signatureProfil,
  stockage,
  type AnalyseEnregistree,
  type EntreeHistorique,
  type ProfilUtilisateur,
} from '../stockage';

type EtatSante =
  | { etat: 'chargement' }
  | { etat: 'ok'; donnees: Sante }
  | { etat: 'erreur'; message: string };

type Contexte = {
  pret: boolean;
  profil: ProfilUtilisateur | null;
  enregistrerProfil: (p: ProfilUtilisateur) => Promise<void>;
  adresse: string;
  adresseEstParDefaut: boolean;
  changerAdresse: (a: string | null) => Promise<void>;
  api: ClientApi;
  sante: EtatSante;
  verifierSante: () => Promise<void>;
  /** Dernière analyse si elle correspond au profil et au mois actuels. */
  analyseCourante: AnalyseEnregistree | null;
  enregistrerAnalyse: (a: Omit<AnalyseEnregistree, 'signature'>) => Promise<void>;
  historique: EntreeHistorique[];
  ajouterHistorique: (e: EntreeHistorique) => Promise<void>;
  supprimerHistorique: (mois: number) => Promise<void>;
  viderHistorique: () => Promise<void>;
};

const ContexteReact = createContext<Contexte | null>(null);

export function FournisseurApp({ children }: { children: ReactNode }) {
  const [pret, setPret] = useState(false);
  const [profil, setProfil] = useState<ProfilUtilisateur | null>(null);
  const [adresseSaisie, setAdresseSaisie] = useState<string | null>(null);
  const [sante, setSante] = useState<EtatSante>({ etat: 'chargement' });
  const [analyse, setAnalyse] = useState<AnalyseEnregistree | null>(null);
  const [historique, setHistorique] = useState<EntreeHistorique[]>([]);

  const adresse = adresseSaisie ?? adresseParDefaut();
  const api = useMemo(() => creerClientApi(adresse), [adresse]);

  useEffect(() => {
    (async () => {
      const [p, a, an, h] = await Promise.all([
        stockage.lireProfil(),
        stockage.lireAdresse(),
        stockage.lireAnalyse(),
        stockage.lireHistorique(),
      ]);
      setProfil(p);
      setAdresseSaisie(a);
      setAnalyse(an);
      setHistorique(h);
      setPret(true);
    })();
  }, []);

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

  const enregistrerProfil = useCallback(async (p: ProfilUtilisateur) => {
    await stockage.ecrireProfil(p);
    setProfil(p);
  }, []);

  const changerAdresse = useCallback(async (a: string | null) => {
    if (a) await stockage.ecrireAdresse(a);
    else await stockage.effacerAdresse();
    setAdresseSaisie(a);
  }, []);

  const enregistrerAnalyse = useCallback(
    async (a: Omit<AnalyseEnregistree, 'signature'>) => {
      if (!profil) return;
      const complete = { ...a, signature: signatureProfil(profil) };
      await stockage.ecrireAnalyse(complete);
      setAnalyse(complete);
    },
    [profil],
  );

  const analyseCourante =
    analyse && profil && analyse.signature === signatureProfil(profil) && analyse.mois === profil.mois ? analyse : null;

  const majHistorique = useCallback(async (h: EntreeHistorique[]) => {
    await stockage.ecrireHistorique(h);
    setHistorique(h);
  }, []);

  const valeur: Contexte = {
    pret,
    profil,
    enregistrerProfil,
    adresse,
    adresseEstParDefaut: adresseSaisie === null,
    changerAdresse,
    api,
    sante,
    verifierSante,
    analyseCourante,
    enregistrerAnalyse,
    historique,
    // Un seul enregistrement par mois : le plus récent remplace l'ancien.
    ajouterHistorique: (e) => majHistorique([...historique.filter((x) => x.mois !== e.mois), e].sort((a, b) => a.mois - b.mois)),
    supprimerHistorique: (mois) => majHistorique(historique.filter((x) => x.mois !== mois)),
    viderHistorique: () => majHistorique([]),
  };

  return <ContexteReact.Provider value={valeur}>{children}</ContexteReact.Provider>;
}

export function useApp(): Contexte {
  const c = useContext(ContexteReact);
  if (!c) throw new Error('useApp doit être utilisé dans FournisseurApp');
  return c;
}
