/** Étape 8 — Conseils construits à partir des résultats des modèles et des dépenses réelles (src/conseils.ts). */
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { construireRecommandations, type Recommandation } from '../../src/conseils';
import { useApp, useSeuil } from '../../src/etat/ContexteApp';
import { useRequete } from '../../src/etat/useRequete';
import { nomMois } from '../../src/libelles';
import { corpsProfil } from '../../src/stockage';
import { Chargement, Ecran, ErreurAvecReessai, Etiquette, ProfilRequis, SelecteurMois } from '../../src/ui/composants';
import { couleurs } from '../../src/ui/theme';

const STYLE_TYPE = {
  danger: { icone: 'alert-circle' as const, couleur: couleurs.danger },
  alerte: { icone: 'warning' as const, couleur: couleurs.alerte },
  succes: { icone: 'checkmark-circle' as const, couleur: couleurs.succes },
  info: { icone: 'information-circle' as const, couleur: couleurs.info },
};

export default function EcranConseils() {
  const { profil, api, mois, moisEnregistres, analyseDuMois } = useApp();
  const seuil = useSeuil();
  const conseil = useRequete(profil ? () => api.predire({ ...corpsProfil(profil), mois }) : null, [api, profil, mois]);
  const annee = useRequete(profil ? () => api.predireAnnee(corpsProfil(profil)) : null, [api, profil]);
  const saisis = Object.values(moisEnregistres);
  const perso = useRequete(
    profil && saisis.length
      ? () => api.risquePersonnalise({ ...corpsProfil(profil), mois_saisis: saisis.map((e) => ({ mois: e.mois, depenses: e.depenses })) })
      : null,
    [api, profil, moisEnregistres],
  );

  if (!profil) return <ProfilRequis />;

  const recommandations = conseil.donnees
    ? construireRecommandations({
        conseil: conseil.donnees,
        annee: annee.donnees,
        analyse: analyseDuMois(mois),
        seuil,
        perso: saisis.length ? perso.donnees : null,
      })
    : [];

  return (
    <Ecran
      onActualiser={() => {
        conseil.recharger();
        annee.recharger();
        perso.recharger();
      }}
      actualisation={conseil.chargement && !!conseil.donnees}
    >
      <SelecteurMois marques={Object.keys(moisEnregistres).map(Number)} />
      <Text style={s.titre}>Conseils pour {nomMois(mois).toLowerCase()} 2026</Text>
      {conseil.erreur ? <ErreurAvecReessai message={conseil.erreur} onReessayer={conseil.recharger} /> : null}
      {!conseil.donnees && conseil.chargement ? <Chargement texte="Préparation des conseils…" /> : null}
      {recommandations.map((r) => (
        <CarteRecommandation key={r.id} r={r} />
      ))}
    </Ecran>
  );
}

function CarteRecommandation({ r }: { r: Recommandation }) {
  const router = useRouter();
  const t = STYLE_TYPE[r.type];
  return (
    <View style={[s.carte, { borderLeftColor: t.couleur }]}>
      <Etiquette nature={r.source} />
      <View style={s.entete}>
        <Ionicons name={t.icone} size={20} color={t.couleur} />
        <Text style={[s.titreCarte, { color: t.couleur }]}>{r.titre}</Text>
      </View>
      <Text style={s.texte}>{r.texte}</Text>
      {r.ecran ? (
        <Pressable onPress={() => router.navigate(r.ecran!)} accessibilityRole="link" style={s.lien}>
          <Text style={s.texteLien}>Voir le détail</Text>
          <Ionicons name="chevron-forward" size={14} color={couleurs.bleu} />
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  titre: { fontSize: 18, fontWeight: '700', color: couleurs.texte },
  carte: {
    backgroundColor: couleurs.carte,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderLeftWidth: 4,
  },
  entete: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: 4 },
  titreCarte: { flex: 1, fontSize: 15, fontWeight: '700' },
  texte: { fontSize: 14, color: couleurs.texte, lineHeight: 20 },
  lien: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 6, gap: 2 },
  texteLien: { fontSize: 13, fontWeight: '600', color: couleurs.bleu },
});
