/**
 * Étape 6 — Risque d'épargne inférieure à 5 % du revenu.
 * Estimation : probabilité donnée par la forêt aléatoire (/predire_annee), alerte à partir de 50 %.
 * Réel : épargne réellement inférieure au seuil dans les mois enregistrés (/analyser).
 */
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useApp, useSeuil } from '../../src/etat/ContexteApp';
import { useRequete } from '../../src/etat/useRequete';
import { pct, pctSimple, probabilite } from '../../src/format';
import { MOIS_COURTS, nomMois } from '../../src/libelles';
import { corpsProfil } from '../../src/stockage';
import { Carte, Chargement, Ecran, ErreurAvecReessai, Message, ProfilRequis } from '../../src/ui/composants';
import { couleurs } from '../../src/ui/theme';

const SEUIL_ALERTE = 0.5;

/** Compare l'alerte prévue (profil seul) au résultat réel du mois. */
function verdict(alertePrevue: boolean, risqueReel: boolean, seuil: number): string {
  const s = pctSimple(seuil);
  if (alertePrevue && !risqueReel) return `Au-dessus de ${s} : pas de risque ce mois-ci. L'alerte prévue ne s'est pas vérifiée.`;
  if (alertePrevue && risqueReel) return `Sous ${s} : l'alerte prévue s'est vérifiée.`;
  if (!alertePrevue && risqueReel) return `Sous ${s} : mois à risque, alors que le modèle ne prévoyait pas d'alerte.`;
  return `Au-dessus de ${s} : pas de risque, comme prévu.`;
}

export default function EcranRisque() {
  const { profil, api, mois, choisirMois, moisEnregistres, analyseDuMois } = useApp();
  const seuil = useSeuil();
  const { donnees, erreur, chargement, recharger } = useRequete(
    profil ? () => api.predireAnnee(corpsProfil(profil)) : null,
    [api, profil],
  );

  if (!profil) return <ProfilRequis />;

  const annee = donnees?.mois ?? [];
  const choisi = annee.find((m) => m.mois === mois);
  const enAlerte = annee.filter((m) => m.probabilite_risque >= SEUIL_ALERTE);
  const reelChoisi = analyseDuMois(mois);
  const reels = Object.keys(moisEnregistres)
    .map(Number)
    .sort((a, b) => a - b)
    .map((m) => ({ m, a: analyseDuMois(m) }))
    .filter((x) => x.a);

  return (
    <Ecran onActualiser={recharger} actualisation={chargement && !!donnees}>
      {erreur ? <ErreurAvecReessai message={erreur} onReessayer={recharger} /> : null}
      {!donnees && chargement ? <Chargement texte="Calcul des 12 mois…" /> : null}

      {choisi ? (
        <Carte titre={`${nomMois(mois)} 2026`} nature={reelChoisi ? 'comparaison' : 'estimation'}>
          <Message
            type={choisi.alerte_epargne ? 'alerte' : 'succes'}
            icone={choisi.alerte_epargne ? 'warning-outline' : 'checkmark-circle-outline'}
            titre={`${choisi.alerte_epargne ? 'Alerte' : 'Pas d’alerte'} : risque estimé à ${probabilite(choisi.probabilite_risque)}`}
            texte={`Probabilité que l'épargne passe sous ${pctSimple(seuil)} du revenu ce mois-ci, estimée à partir de votre profil seul.${choisi.evenement ? ` ${choisi.evenement}.` : ''}`}
          />
          {reelChoisi ? (
            <Message
              type={reelChoisi.mois_a_risque_reel ? 'alerte' : 'succes'}
              icone={reelChoisi.mois_a_risque_reel ? 'warning-outline' : 'checkmark-circle-outline'}
              titre={`Réel : épargne de ${pct(reelChoisi.epargne_reelle_pct)} du revenu`}
              texte={verdict(choisi.alerte_epargne, reelChoisi.mois_a_risque_reel, seuil)}
            />
          ) : null}
        </Carte>
      ) : null}

      {donnees ? (
        <Carte titre={`Risque estimé par mois — ${enAlerte.length} mois en alerte`} nature="estimation">
          <View style={s.grille}>
            {annee.map((m) => {
              const alerte = m.probabilite_risque >= SEUIL_ALERTE;
              return (
                <Pressable
                  key={m.mois}
                  onPress={() => choisirMois(m.mois)}
                  accessibilityRole="button"
                  accessibilityLabel={`${nomMois(m.mois)} : risque ${probabilite(m.probabilite_risque)}${alerte ? ', alerte' : ''}`}
                  style={[s.case, alerte ? s.caseAlerte : s.caseOk, m.mois === mois && s.caseChoisie]}
                >
                  <View style={s.enteteCase}>
                    <Text style={s.nomCase}>{MOIS_COURTS[m.mois - 1]}</Text>
                    <Ionicons name={alerte ? 'warning' : 'checkmark-circle'} size={15} color={alerte ? couleurs.orange : couleurs.succes} />
                  </View>
                  <Text style={[s.proba, { color: alerte ? couleurs.alerte : couleurs.succes }]}>{probabilite(m.probabilite_risque)}</Text>
                  {analyseDuMois(m.mois) ? (
                    <Text style={s.reelCase} numberOfLines={1}>
                      Réel : {pct(analyseDuMois(m.mois)!.epargne_reelle_pct)}
                    </Text>
                  ) : null}
                  {m.evenement ? (
                    <Text style={s.evenement} numberOfLines={1}>
                      {m.evenement}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </Carte>
      ) : null}

      <Carte titre="Ce qui s'est réellement passé" nature="comparaison">
        {reels.length === 0 ? (
          <Text style={s.texte}>Enregistrez vos dépenses d'un mois pour comparer l'estimation à votre épargne réelle.</Text>
        ) : (
          <>
            <Text style={[s.texte, { marginBottom: 6 }]}>
              Le risque est prévu à partir du profil, avant de connaître vos dépenses. Pour un mois enregistré, c'est votre
              épargne réelle qui compte : la dernière colonne indique si la prévision s'est vérifiée.
            </Text>
            <View style={[s.ligne, s.entete]}>
              <Text style={[s.colMois, s.texteEntete]}>Mois</Text>
              <Text style={[s.col, s.texteEntete]}>Épargne réelle</Text>
              <Text style={[s.col, s.texteEntete]}>Risque prévu</Text>
              <Text style={[s.col, s.texteEntete]}>Prévision</Text>
            </View>
            {reels.map(({ m, a }) => (
              <View key={m} style={s.ligne}>
                <Text style={[s.colMois, { fontWeight: '600' }]}>{nomMois(m)}</Text>
                <Text style={[s.col, { color: a!.mois_a_risque_reel ? couleurs.alerte : couleurs.succes }]}>
                  {a!.mois_a_risque_reel ? '⚠ ' : '✓ '}
                  {pct(a!.epargne_reelle_pct)}
                </Text>
                <Text style={s.col}>
                  {probabilite(a!.probabilite_risque_prevue)}
                  {a!.probabilite_risque_prevue >= SEUIL_ALERTE ? ' (alerte)' : ''}
                </Text>
                <Text style={[s.col, { fontWeight: '600' }]}>
                  {a!.probabilite_risque_prevue >= SEUIL_ALERTE === a!.mois_a_risque_reel ? 'Vérifiée' : 'Démentie'}
                </Text>
              </View>
            ))}
          </>
        )}
      </Carte>
    </Ecran>
  );
}

const s = StyleSheet.create({
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  case: { width: '30%', flexGrow: 1, borderRadius: 10, padding: 8, borderWidth: 1, minHeight: 70 },
  caseAlerte: { backgroundColor: couleurs.alerteFond, borderColor: couleurs.orange },
  caseOk: { backgroundColor: couleurs.succesFond, borderColor: '#bfe6d6' },
  caseChoisie: { borderWidth: 3, borderColor: couleurs.texte },
  enteteCase: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nomCase: { fontSize: 14, fontWeight: '700', color: couleurs.texte },
  proba: { fontSize: 19, fontWeight: '700', marginTop: 2 },
  reelCase: { fontSize: 11, fontWeight: '600', color: couleurs.texte, marginTop: 2 },
  evenement: { fontSize: 10.5, color: couleurs.info, marginTop: 2 },
  texte: { fontSize: 14, color: couleurs.texte, lineHeight: 20 },
  ligne: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: couleurs.fond },
  entete: { borderBottomColor: couleurs.bordure },
  texteEntete: { fontSize: 12, fontWeight: '700', color: couleurs.texteSecondaire },
  colMois: { flex: 1, fontSize: 14, color: couleurs.texte },
  col: { flex: 1, fontSize: 14, color: couleurs.texte, textAlign: 'right' },
});
