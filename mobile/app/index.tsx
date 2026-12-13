import { Redirect } from 'expo-router';

import { useApp } from '../src/etat/ContexteApp';

/** Au lancement : connexion, puis profil financier s'il manque, sinon tableau de bord. */
export default function Accueil() {
  const { utilisateur, profil } = useApp();
  if (!utilisateur) return <Redirect href="/connexion" />;
  return <Redirect href={profil ? '/tableau-de-bord' : '/profil'} />;
}
