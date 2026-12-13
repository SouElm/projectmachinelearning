/** Étape 4 — Tableau de bord : uniquement les dépenses réellement saisies, et le parcours. */
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useApp, useSeuil } from '../../src/etat/ContexteApp';
import { dh, pct, pctSimple } from '../../src/format';
import { MOIS_COURTS, libelleStatut, libelleVilleProfil, nomMois } from '../../src/libelles';
import {
  Bouton,
  Carte,
  Ecran,
  Indicateur,
  LigneIndicateurs,
  Message,
  ProfilRequis,
  SelecteurMois,
} from '../../src/ui/composants';
import { BarresHorizontales, Courbes } from '../../src/ui/graphiques';
import { couleurs } from '../../src/ui/theme';

export default function EcranTableauDeBord() {
  const { profil, mois, moisEnregistres, analyseDuMois } = useApp();
  const seuil = useSeuil();
  const router = useRouter();

  if (!profil) return <ProfilRequis />;

  const nom = nomMois(mois).toLowerCase();
  const analyse = analyseDuMois(mois);
  const suivis = Object.values(moisEnregistres)
    .filter((e) => e.analyse)
    .sort((a, b) => a.mois - b.mois);

  // Numéros des étapes du parcours (1 = compte, 4 = ce tableau de bord).
  const etapes: { n: number; titre: string; fait: boolean; ecran: Href }[] = [
    { n: 2, titre: 'Profil financier', fait: true, ecran: '/profil' },
    { n: 3, titre: `Dépenses de ${nom}`, fait: !!moisEnregistres[mois], ecran: '/depenses' },
    { n: 5, titre: 'Répartition estimée', fait: false, ecran: '/prediction' },
    { n: 6, titre: "Risque d'épargne", fait: false, ecran: '/risque' },
    { n: 7, titre: 'Profil de dépense', fait: false, ecran: '/groupe' },
    { n: 8, titre: 'Conseils', fait: false, ecran: '/conseils' },
  ];

  return (
    <Ecran>
      <Carte titre="Votre parcours">
        <Text style={s.resume}>
          {libelleStatut(profil.profil)} · {libelleVilleProfil(profil)} · {dh(profil.salaire)} · {profil.enfants} enfant
          {profil.enfants > 1 ? 's' : ''}
          {profil.loge_famille ? ' · chez la famille' : ''}
        </Text>
        {etapes.map((e) => (
          <Pressable key={e.titre} onPress={() => router.navigate(e.ecran)} accessibilityRole="button" style={s.etape}>
            <View style={[s.numero, e.fait && { backgroundColor: couleurs.succes }]}>
              {e.fait ? <Ionicons name="checkmark" size={14} color="#fff" /> : <Text style={s.texteNumero}>{e.n}</Text>}
            </View>
            <Text style={s.titreEtape}>{e.titre}</Text>
            <Ionicons name="chevron-forward" size={16} color={couleurs.texteSecondaire} />
          </Pressable>
        ))}
      </Carte>

      <SelecteurMois marques={Object.keys(moisEnregistres).map(Number)} />

      {analyse ? (
        <>
          <Carte titre={`${nomMois(mois)} 2026`} nature="reel">
            <LigneIndicateurs>
              <Indicateur libelle="Revenu" valeur={dh(profil.salaire)} />
              <Indicateur libelle="Dépenses" valeur={dh(analyse.total_depenses_dh)} />
              <Indicateur libelle="Épargne réelle" valeur={dh(analyse.epargne_reelle_dh)} detail={`${pct(analyse.epargne_reelle_pct)} du revenu`} />
            </LigneIndicateurs>
            {analyse.depassement_salaire ? (
              <Message type="danger" icone="alert-circle-outline" titre="Dépenses supérieures au revenu" />
            ) : analyse.mois_a_risque_reel ? (
              <Message type="alerte" icone="warning-outline" titre={`Épargne réelle sous ${pctSimple(seuil)} du revenu`} />
            ) : (
              <Message type="succes" icone="checkmark-circle-outline" titre={`Épargne réelle au-dessus de ${pctSimple(seuil)} du revenu`} />
            )}
          </Carte>

          <Carte titre="Répartition de vos dépenses par catégorie" nature="reel">
            <BarresHorizontales
              barres={[...analyse.detail]
                .sort((a, b) => b.reel_dh - a.reel_dh)
                .map((l) => ({
                  cle: l.categorie,
                  libelle: l.categorie === 'epargne' ? 'Épargne (revenu − dépenses)' : l.libelle,
                  valeur: l.reel_dh,
                  texte: `${dh(l.reel_dh)} · ${pct(l.reel_pct)}`,
                  couleur: l.categorie === 'epargne' ? couleurs.aqua : couleurs.succes,
                }))}
            />
          </Carte>
        </>
      ) : (
        <Message type="info" icone="receipt-outline" titre={`Aucune dépense enregistrée pour ${nom}`}>
          <Bouton titre="Saisir mes dépenses" icone="create-outline" onPress={() => router.navigate('/depenses')} />
        </Message>
      )}

      {suivis.length >= 2 ? (
        <Carte titre="Évolution de l'épargne réelle (% du revenu)" nature="reel">
          <Courbes
            etiquettes={suivis.map((e) => MOIS_COURTS[e.mois - 1])}
            series={[{ cle: 'epargne', libelle: 'Épargne réelle', couleur: couleurs.succes, valeurs: suivis.map((e) => e.analyse!.epargne_reelle_pct) }]}
            ligneRepere={{ valeur: seuil, libelle: `Seuil de risque (${pctSimple(seuil)})` }}
            formatY={(v) => `${v} %`}
            hauteur={200}
          />
        </Carte>
      ) : null}
    </Ecran>
  );
}

const s = StyleSheet.create({
  resume: { fontSize: 13, color: couleurs.texteSecondaire, marginBottom: 8 },
  etape: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  numero: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.bordure,
  },
  texteNumero: { fontSize: 12, fontWeight: '700', color: couleurs.texte },
  titreEtape: { flex: 1, fontSize: 14, color: couleurs.texte },
});
