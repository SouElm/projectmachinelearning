import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, Text } from 'react-native';

import { useApp } from '../../src/etat/ContexteApp';
import { Logo } from '../../src/ui/Logo';
import { couleurs } from '../../src/ui/theme';

type NomIcone = ComponentProps<typeof Ionicons>['name'];

/** Onglets dans l'ordre du parcours : saisir le réel, le visualiser, puis les trois modèles et les conseils. */
const ONGLETS: { nom: string; titre: string; libelle: string; icone: NomIcone }[] = [
  { nom: 'tableau-de-bord', titre: 'Tableau de bord', libelle: 'Accueil', icone: 'grid-outline' },
  { nom: 'depenses', titre: 'Mes dépenses', libelle: 'Dépenses', icone: 'receipt-outline' },
  { nom: 'prediction', titre: 'Répartition estimée', libelle: 'Prédiction', icone: 'pie-chart-outline' },
  { nom: 'risque', titre: "Risque d'épargne", libelle: 'Risque', icone: 'warning-outline' },
  { nom: 'groupe', titre: 'Profil de dépense', libelle: 'Profil type', icone: 'people-outline' },
  { nom: 'conseils', titre: 'Conseils', libelle: 'Conseils', icone: 'bulb-outline' },
];

function BoutonCompte() {
  const { utilisateur } = useApp();
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.navigate('/profil')}
      accessibilityRole="button"
      accessibilityLabel="Mon profil financier et mon compte"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 14 }}
    >
      <Text style={{ color: couleurs.bleu, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
        {utilisateur?.nom.split(' ')[0]}
      </Text>
      <Ionicons name="person-circle-outline" size={26} color={couleurs.bleu} />
    </Pressable>
  );
}

export default function DispositionOnglets() {
  const { utilisateur } = useApp();
  const router = useRouter();
  if (!utilisateur) return <Redirect href="/connexion" />;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: couleurs.bleu,
        tabBarInactiveTintColor: couleurs.texteSecondaire,
        headerTitleStyle: { color: couleurs.texte },
        headerRight: () => <BoutonCompte />,
        headerLeft: () => (
          <Pressable
            onPress={() => router.navigate('/tableau-de-bord')}
            accessibilityRole="button"
            accessibilityLabel="Mon budget, retour à l'accueil"
            style={{ marginLeft: 14, marginRight: 2 }}
          >
            <Logo taille={30} />
          </Pressable>
        ),
      }}
    >
      {ONGLETS.map((o) => (
        <Tabs.Screen
          key={o.nom}
          name={o.nom}
          options={{
            title: o.titre,
            tabBarLabel: o.libelle,
            tabBarIcon: ({ color, size }) => <Ionicons name={o.icone} color={String(color)} size={size} />,
          }}
        />
      ))}
      {/* Ouvert depuis l'icône du compte : présent dans la navigation, mais sans bouton dans la barre
          (href: null le retirerait de la navigation dans cette version d'expo-router). */}
      <Tabs.Screen name="profil" options={{ title: 'Mon profil financier', tabBarItemStyle: { display: 'none' } }} />
    </Tabs>
  );
}
