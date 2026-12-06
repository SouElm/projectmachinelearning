/**
 * Adresse de l'API par défaut, selon l'endroit où tourne l'application :
 * 1. EXPO_PUBLIC_API_URL si elle est définie (ex. http://10.0.2.2:8000 pour l'émulateur Android) ;
 * 2. en développement avec Expo, l'adresse IP du PC qui sert l'application (même Wi-Fi), port 8000 ;
 * 3. sur le web, la machine de la page ; sinon localhost.
 * L'utilisateur peut toujours la changer dans l'écran Profil (elle est alors enregistrée sur l'appareil).
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export const PORT_API = 8000;

export function adresseParDefaut(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env;

  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
    return `http://${window.location.hostname}:${PORT_API}`;
  }

  // hostUri vaut par exemple « 192.168.1.20:8081 » (le serveur Expo sur le PC).
  const hote = Constants.expoConfig?.hostUri?.split(':')[0];
  if (hote) return `http://${hote}:${PORT_API}`;

  return Platform.OS === 'android' ? `http://10.0.2.2:${PORT_API}` : `http://localhost:${PORT_API}`;
}
