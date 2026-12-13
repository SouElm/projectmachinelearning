/** Étape 1 — Connexion à un compte de cet appareil. */
import { Redirect, useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { ErreurCompte, erreurEmail } from '../src/comptes';
import { useApp } from '../src/etat/ContexteApp';
import { Bouton, Champ, Message } from '../src/ui/composants';
import { EcranCompte } from '../src/ui/EcranCompte';

export default function EcranConnexion() {
  const { utilisateur, connecter } = useApp();
  const router = useRouter();
  const dejaConnecte = useRef(!!utilisateur).current;
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [tentative, setTentative] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  // Déjà connecté en arrivant sur l'écran : on va à l'accueil. (Après validation, c'est valider() qui navigue.)
  if (dejaConnecte) return <Redirect href="/" />;

  const erreurMail = erreurEmail(email);
  const erreurMdp = motDePasse ? null : 'Saisissez votre mot de passe.';

  async function valider() {
    setTentative(true);
    setErreur(null);
    if (erreurMail || erreurMdp) return;
    setEnCours(true);
    try {
      await connecter(email, motDePasse);
      router.replace('/');
    } catch (e) {
      setErreur(e instanceof ErreurCompte ? e.message : 'La connexion a échoué. Réessayez.');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <EcranCompte titre="Connexion">
      <Champ
        libelle="Adresse e-mail"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        inputMode="email"
        autoComplete="email"
        erreur={tentative ? erreurMail : null}
      />
      <Champ
        libelle="Mot de passe"
        value={motDePasse}
        onChangeText={setMotDePasse}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={valider}
        erreur={tentative ? erreurMdp : null}
      />
      {erreur ? <Message type="danger" icone="alert-circle-outline" titre={erreur} /> : null}
      <Bouton titre={enCours ? 'Connexion…' : 'Se connecter'} icone="log-in-outline" desactive={enCours} onPress={valider} />
      <Bouton titre="Créer un compte" icone="person-add-outline" variante="secondaire" onPress={() => router.replace('/inscription')} />
    </EcranCompte>
  );
}
