import { Redirect } from 'expo-router';

import { useApp } from '../src/etat/ContexteApp';

/** Au lancement : conseil du mois si un profil est déjà enregistré, sinon saisie du profil. */
export default function Accueil() {
  const { profil } = useApp();
  return <Redirect href={profil ? '/conseil' : '/profil'} />;
}
