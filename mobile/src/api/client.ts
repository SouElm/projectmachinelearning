/**
 * Client typé de l'API, généré à partir de application/docs/openapi.json (openapi-typescript + openapi-fetch).
 * Aucun calcul de modèle ici : chaque fonction appelle l'API.
 * Ce module n'importe rien de React Native : le script de vérification l'utilise aussi sous Node.
 */
import createClient from 'openapi-fetch';

import { ErreurApi, erreurInjoignable, traduireErreur422 } from './erreurs';
import type { paths } from './schema';
import type {
  DemandeAnalyse,
  DemandeRisquePerso,
  DemandeMois,
  FicheProfil,
  Profil,
  ReponseAnalyse,
  ReponseAnnee,
  ReponseRisquePerso,
  ReponsePredire,
  Sante,
} from './types';

const DELAI_MS = 10_000;

export function normaliserAdresse(adresse: string): string {
  let a = adresse.trim().replace(/\/+$/, '');
  if (a && !/^https?:\/\//i.test(a)) a = `http://${a}`;
  return a;
}

export function creerClientApi(adresse: string, delaiMs = DELAI_MS) {
  const baseUrl = normaliserAdresse(adresse);

  const client = createClient<paths>({
    baseUrl,
    // Délai maximal : sans réponse, on considère l'API injoignable au lieu d'attendre indéfiniment.
    fetch: async (requete: Request) => {
      const controleur = new AbortController();
      const minuteur = setTimeout(() => controleur.abort(), delaiMs);
      try {
        return await globalThis.fetch(requete, { signal: controleur.signal });
      } finally {
        clearTimeout(minuteur);
      }
    },
  });

  /** Exécute un appel et transforme les échecs en ErreurApi avec un message en français. */
  async function executer<T>(
    appel: () => Promise<{ data?: T; error?: unknown; response: Response }>,
  ): Promise<T> {
    let resultat: { data?: T; error?: unknown; response: Response };
    try {
      resultat = await appel();
    } catch {
      throw erreurInjoignable(baseUrl);
    }
    const { data, error, response } = resultat;
    if (response.status === 422) {
      const details = traduireErreur422(error);
      throw new ErreurApi('validation', `Saisie refusée :\n${details.map((d) => `• ${d}`).join('\n')}`, details);
    }
    if (!response.ok || data === undefined) {
      throw new ErreurApi('serveur', 'Le service a rencontré une erreur. Réessayez plus tard.');
    }
    return data;
  }

  return {
    adresse: baseUrl,
    sante: (): Promise<Sante> => executer(() => client.GET('/sante')),
    profils: (): Promise<FicheProfil[]> => executer(() => client.GET('/profils')),
    predire: (corps: DemandeMois): Promise<ReponsePredire> => executer(() => client.POST('/predire', { body: corps })),
    predireAnnee: (corps: Profil): Promise<ReponseAnnee> => executer(() => client.POST('/predire_annee', { body: corps })),
    analyser: (corps: DemandeAnalyse): Promise<ReponseAnalyse> => executer(() => client.POST('/analyser', { body: corps })),
    risquePersonnalise: (corps: DemandeRisquePerso): Promise<ReponseRisquePerso> =>
      executer(() => client.POST('/risque_personnalise', { body: corps })),
  };
}

export type ClientApi = ReturnType<typeof creerClientApi>;
