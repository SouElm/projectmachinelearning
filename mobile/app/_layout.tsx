import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { FournisseurApp, useApp } from '../src/etat/ContexteApp';
import { Chargement } from '../src/ui/composants';
import { couleurs } from '../src/ui/theme';

function Navigation() {
  const { pret } = useApp();
  // On attend la lecture du stockage local (session, profil…) avant d'afficher un écran.
  if (!pret) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: couleurs.fond }}>
        <Chargement />
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.fond } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="connexion" />
      <Stack.Screen name="inscription" />
      <Stack.Screen name="(onglets)" />
    </Stack>
  );
}

export default function Disposition() {
  return (
    <FournisseurApp>
      <StatusBar style="dark" />
      <Navigation />
    </FournisseurApp>
  );
}
