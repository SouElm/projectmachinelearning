/** Étape 1 — Inscription : le compte est créé sur cet appareil uniquement. */
import { Redirect, useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { ErreurCompte, erreurEmail, erreurMotDePasse } from '../src/comptes';
import { useApp } from '../src/etat/ContexteApp';
import { Bouton, Champ, Message } from '../src/ui/composants';
import { EcranCompte } from '../src/ui/EcranCompte';

export default function EcranInscription() {
  const { utilisateur, inscrire } = useApp();
  const router = useRouter();
  const dejaConnecte = useRef(!!utilisateur).current;
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [tentative, setTentative] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  // Déjà connecté en arrivant sur l'écran : on va à l'accueil. (Après validation, c'est valider() qui navigue.)
  if (dejaConnecte) return <Redirect href="/" />;

  const erreurs = {
    nom: nom.trim() ? null : 'Saisissez votre nom.',
    email: erreurEmail(email),
    motDePasse: erreurMotDePasse(motDePasse),
    confirmation: confirmation === motDePasse ? null : 'Les mots de passe ne correspondent pas.',
  };

  async function valider() {
    setTentative(true);
    setErreur(null);
    if (Object.values(erreurs).some(Boolean)) return;
    setEnCours(true);
    try {
      await inscrire(nom, email, motDePasse);
      router.replace('/profil');
    } catch (e) {
      setErreur(e instanceof ErreurCompte ? e.message : "L'inscription a échoué. Réessayez.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <EcranCompte titre="Créer un compte">
      <Champ libelle="Nom" value={nom} onChangeText={setNom} autoComplete="name" erreur={tentative ? erreurs.nom : null} />
      <Champ
        libelle="Adresse e-mail"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        inputMode="email"
        autoComplete="email"
        erreur={tentative ? erreurs.email : null}
      />
      <Champ
        libelle="Mot de passe"
        value={motDePasse}
        onChangeText={setMotDePasse}
        secureTextEntry
        autoComplete="new-password"
        aide="8 caractères minimum."
        erreur={tentative ? erreurs.motDePasse : null}
      />
      <Champ
        libelle="Confirmer le mot de passe"
        value={confirmation}
        onChangeText={setConfirmation}
        secureTextEntry
        autoComplete="new-password"
        onSubmitEditing={valider}
        erreur={tentative ? erreurs.confirmation : null}
      />
      {erreur ? <Message type="danger" icone="alert-circle-outline" titre={erreur} /> : null}
      <Bouton titre={enCours ? 'Création…' : 'Créer mon compte'} icone="person-add-outline" desactive={enCours} onPress={valider} />
      <Bouton titre="J'ai déjà un compte" icone="log-in-outline" variante="secondaire" onPress={() => router.replace('/connexion')} />
    </EcranCompte>
  );
}
