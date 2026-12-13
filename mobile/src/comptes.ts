/**
 * Comptes locaux : inscription et connexion sur cet appareil, sans serveur.
 * Le mot de passe n'est jamais enregistré : seulement une empreinte SHA-256 salée et répétée.
 * Cela sépare les données de plusieurs personnes sur un même appareil ; ce n'est pas un coffre-fort.
 */
import * as Crypto from 'expo-crypto';

import { stockage, type Compte } from './stockage';

const ITERATIONS = 500;
export const MOT_DE_PASSE_MIN = 8;

export type Utilisateur = Pick<Compte, 'id' | 'nom' | 'email'>;

export class ErreurCompte extends Error {}

const normaliserEmail = (e: string) => e.trim().toLowerCase();

export function erreurEmail(email: string): string | null {
  if (!email.trim()) return 'Saisissez votre adresse e-mail.';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? null : 'Adresse e-mail invalide.';
}

export function erreurMotDePasse(mdp: string): string | null {
  return mdp.length >= MOT_DE_PASSE_MIN ? null : `Au moins ${MOT_DE_PASSE_MIN} caractères.`;
}

async function empreinte(motDePasse: string, sel: string): Promise<string> {
  let h = `${sel}:${motDePasse}`;
  for (let i = 0; i < ITERATIONS; i++) {
    h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${sel}${h}`);
  }
  return h;
}

const versUtilisateur = (c: Compte): Utilisateur => ({ id: c.id, nom: c.nom, email: c.email });

export async function inscrire(nom: string, email: string, motDePasse: string): Promise<Utilisateur> {
  const e = normaliserEmail(email);
  const comptes = await stockage.lireComptes();
  if (comptes.some((c) => c.email === e)) throw new ErreurCompte('Un compte existe déjà avec cette adresse sur cet appareil.');
  const sel = Crypto.randomUUID();
  const compte: Compte = {
    id: Crypto.randomUUID(),
    nom: nom.trim(),
    email: e,
    sel,
    empreinte: await empreinte(motDePasse, sel),
    creeLe: new Date().toISOString(),
  };
  await stockage.ecrireComptes([...comptes, compte]);
  // Le tout premier compte reprend le profil et les dépenses saisis avant l'arrivée des comptes.
  if (comptes.length === 0) await stockage.reprendreAnciennesDonnees(compte.id);
  await stockage.ecrireSession(compte.id);
  return versUtilisateur(compte);
}

export async function connecter(email: string, motDePasse: string): Promise<Utilisateur> {
  const e = normaliserEmail(email);
  const compte = (await stockage.lireComptes()).find((c) => c.email === e);
  // Même message dans les deux cas : on ne révèle pas quelles adresses ont un compte.
  if (!compte || (await empreinte(motDePasse, compte.sel)) !== compte.empreinte) {
    throw new ErreurCompte('Adresse e-mail ou mot de passe incorrect.');
  }
  await stockage.ecrireSession(compte.id);
  return versUtilisateur(compte);
}

export async function utilisateurConnecte(): Promise<Utilisateur | null> {
  const id = await stockage.lireSession();
  if (!id) return null;
  const compte = (await stockage.lireComptes()).find((c) => c.id === id);
  return compte ? versUtilisateur(compte) : null;
}

export async function deconnecter(): Promise<void> {
  await stockage.effacerSession();
}

/** Supprime le compte et toutes ses données de l'appareil. */
export async function supprimerCompte(id: string): Promise<void> {
  await stockage.ecrireComptes((await stockage.lireComptes()).filter((c) => c.id !== id));
  await stockage.effacerUtilisateur(id);
  await stockage.effacerSession();
}
