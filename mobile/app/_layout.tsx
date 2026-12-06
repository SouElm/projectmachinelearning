import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentProps } from 'react';

import { couleurs } from '../src/ui/theme';

type NomIcone = ComponentProps<typeof Ionicons>['name'];

const onglets: { nom: string; titre: string; libelle: string; icone: NomIcone }[] = [
  { nom: 'profil', titre: 'Profil', libelle: 'Profil', icone: 'person-circle-outline' },
  { nom: 'conseil', titre: 'Conseil du mois', libelle: 'Conseil', icone: 'pie-chart-outline' },
  { nom: 'depenses', titre: 'Mes dépenses et budgets', libelle: 'Dépenses', icone: 'receipt-outline' },
  { nom: 'calendrier', titre: 'Calendrier 2026', libelle: 'Calendrier', icone: 'calendar-outline' },
  { nom: 'groupe', titre: 'Mon profil (K-Means)', libelle: 'Groupe', icone: 'people-outline' },
  { nom: 'historique', titre: 'Historique', libelle: 'Historique', icone: 'time-outline' },
];

export default function Disposition() {
  return (
    <>
      <StatusBar style="dark" />
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: couleurs.bleu,
          tabBarInactiveTintColor: couleurs.texteSecondaire,
          headerTitleStyle: { color: couleurs.texte },
        }}
      >
        <Tabs.Screen name="index" options={{ href: null, headerShown: false }} />
        {onglets.map((o) => (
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
      </Tabs>
    </>
  );
}
