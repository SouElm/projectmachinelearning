/** Mise en page commune aux écrans d'inscription et de connexion. */
import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { couleurs, espace } from './theme';

export function EcranCompte({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: couleurs.fond }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
        <View style={s.marque}>
          <Ionicons name="wallet-outline" size={40} color={couleurs.bleu} />
          <Text style={s.nomApp}>Mon budget</Text>
          <Text style={s.slogan}>Vos dépenses, la répartition estimée par le modèle et votre risque d'épargne.</Text>
        </View>
        <View style={s.carte}>
          <Text style={s.titre}>{titre}</Text>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  contenu: { flexGrow: 1, justifyContent: 'center', padding: espace.l, maxWidth: 460, width: '100%', alignSelf: 'center' },
  marque: { alignItems: 'center', marginBottom: espace.l, gap: 4 },
  nomApp: { fontSize: 26, fontWeight: '800', color: couleurs.texte },
  slogan: { fontSize: 14, color: couleurs.texteSecondaire, textAlign: 'center' },
  carte: { backgroundColor: couleurs.carte, borderRadius: 14, padding: espace.l, borderWidth: 1, borderColor: couleurs.bordure },
  titre: { fontSize: 20, fontWeight: '700', color: couleurs.texte, marginBottom: espace.m },
});
