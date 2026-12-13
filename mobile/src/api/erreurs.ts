/** Erreurs de l'API traduites en messages clairs pour l'utilisateur. */
import { nombre } from '../format';
import { libelleCategorie } from '../libelles';
import type { ErreurValidation } from './types';

export type TypeErreur = 'injoignable' | 'validation' | 'serveur';

export class ErreurApi extends Error {
  constructor(
    public readonly type: TypeErreur,
    message: string,
    /** Une ligne par champ refusé (erreurs 422). */
    public readonly details: string[] = [],
  ) {
    super(message);
    this.name = 'ErreurApi';
  }
}

const CHAMPS: Record<string, string> = {
  salaire: 'Revenu mensuel',
  profil: 'Statut',
  enfants: "Nombre d'enfants",
  ville: 'Ville',
  loge_famille: 'Je vis chez ma famille',
  mois: 'Mois',
  depenses: 'Dépenses',
  budgets: 'Budgets',
};

function nomChamp(loc: (string | number)[]): string {
  const parties = loc.filter((p) => p !== 'body').map(String);
  if (parties.length === 0) return 'Requête';
  const [premier, second] = parties;
  if ((premier === 'depenses' || premier === 'budgets') && second) {
    return `${premier === 'depenses' ? 'Dépense' : 'Budget'} « ${libelleCategorie(second)} »`;
  }
  return CHAMPS[premier] ?? premier;
}

function valeur(v: unknown): string {
  return typeof v === 'number' ? nombre(v) : String(v);
}

function raison(e: ErreurValidation): string {
  const ctx = (e.ctx ?? {}) as Record<string, unknown>;
  switch (e.type) {
    case 'missing':
      return 'est obligatoire';
    case 'less_than_equal':
      return `doit être inférieur ou égal à ${valeur(ctx.le)}`;
    case 'less_than':
      return `doit être inférieur à ${valeur(ctx.lt)}`;
    case 'greater_than':
      return `doit être supérieur à ${valeur(ctx.gt)}`;
    case 'greater_than_equal':
      return `doit être supérieur ou égal à ${valeur(ctx.ge)}`;
    case 'literal_error':
      return 'valeur non autorisée';
    case 'int_parsing':
    case 'int_type':
    case 'int_from_float':
      return 'doit être un nombre entier';
    case 'float_parsing':
    case 'float_type':
      return 'doit être un nombre';
    case 'bool_parsing':
    case 'bool_type':
      return 'doit valoir oui ou non';
    case 'string_type':
      return 'doit être un texte';
    default:
      return e.msg;
  }
}

/** Corps d'une erreur 422 FastAPI → lignes lisibles (« Mois : doit être inférieur ou égal à 12 »). */
export function traduireErreur422(corps: unknown): string[] {
  const detail = (corps as { detail?: unknown })?.detail;
  if (!Array.isArray(detail)) return ['Saisie invalide.'];
  return (detail as ErreurValidation[]).map((e) => `${nomChamp(e.loc ?? [])} : ${raison(e)}`);
}

export function erreurInjoignable(adresse: string): ErreurApi {
  // Sur le site (navigateur), un message simple pour les visiteurs.
  if (typeof document !== 'undefined') {
    return new ErreurApi('injoignable', 'Le service est momentanément indisponible. Réessayez dans un instant.');
  }
  return new ErreurApi(
    'injoignable',
    `Impossible de joindre l'API (${adresse}). Vérifiez qu'elle est lancée avec --host 0.0.0.0, ` +
      "que le téléphone est sur le même Wi-Fi que le PC, et l'adresse dans l'écran Profil.",
  );
}

/** Message à afficher pour n'importe quelle erreur levée pendant un appel. */
export function messageErreur(e: unknown): string {
  if (e instanceof ErreurApi) return e.message;
  return 'Erreur inattendue. Réessayez.';
}
