/**
 * Étape 6 — Risque d'épargne inférieure à 5 % du revenu, sous deux angles :
 * - « Profils comme le vôtre » : forêt aléatoire du notebook 03 (/predire_annee), profil seul ;
 * - « D'après vos dépenses » : réel pour un mois saisi, modèle du notebook 05
 *   (/risque_personnalise) pour les autres mois, dès qu'au moins un mois est saisi.
 */
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { RisqueMois } from '../../src/api/types';
import { useApp, useSeuil } from '../../src/etat/ContexteApp';
import { useRequete } from '../../src/etat/useRequete';
import { pct, pctSimple, probabilite } from '../../src/format';
import { MOIS_COURTS, nomMois } from '../../src/libelles';
import { corpsProfil } from '../../src/stockage';
import { Carte, Chargement, Ecran, ErreurAvecReessai, Message, ProfilRequis } from '../../src/ui/composants';
import { couleurs } from '../../src/ui/theme';

const SEUIL_ALERTE = 0.5;

/** Compare l'alerte prévue d'après le profil au résultat réel du mois. */
function verdict(alertePrevue: boolean, risqueReel: boolean, seuil: number): string {
  const s = pctSimple(seuil);
  if (alertePrevue && !risqueReel) return `Au-dessus de ${s} : pas de risque ce mois-ci. L'alerte des profils comme le vôtre ne s'est pas vérifiée pour vous.`;
  if (alertePrevue && risqueReel) return `Sous ${s} : l'alerte des profils comme le vôtre s'est vérifiée.`;
  if (!alertePrevue && risqueReel) return `Sous ${s} : mois à risque, alors que les profils comme le vôtre ne l'étaient pas.`;
  return `Au-dessus de ${s} : pas de risque, comme pour les profils comme le vôtre.`;
}

function listeMois(mois: number[]): string {
  const noms = mois.map((m) => nomMois(m).toLowerCase());
  return noms.length <= 1 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`;
}

export default function EcranRisque() {
  const { profil, api, mois, choisirMois, moisEnregistres, analyseDuMois } = useApp();
  const seuil = useSeuil();
  const profilSeul = useRequete(profil ? () => api.predireAnnee(corpsProfil(profil)) : null, [api, profil]);

  const saisis = Object.values(moisEnregistres).sort((a, b) => a.mois - b.mois);
  const perso = useRequete(
    profil && saisis.length
      ? () => api.risquePersonnalise({ ...corpsProfil(profil), mois_saisis: saisis.map((e) => ({ mois: e.mois, depenses: e.depenses })) })
      : null,
    [api, profil, moisEnregistres],
  );

  if (!profil) return <ProfilRequis />;

  const annee = profilSeul.donnees?.mois ?? [];
  const vous: Record<number, RisqueMois> = {};
  if (saisis.length && perso.donnees) for (const m of perso.donnees.mois) vous[m.mois] = m;
  const aVous = Object.keys(vous).length > 0;

  const choisi = annee.find((m) => m.mois === mois);
  const vousChoisi = vous[mois];
  const reelChoisi = analyseDuMois(mois);
  const enAlerteVous = Object.values(vous).filter((m) => m.a_risque).length;
  const enAlerteProfil = annee.filter((m) => m.probabilite_risque >= SEUIL_ALERTE).length;
  const reels = saisis.map((e) => ({ m: e.mois, a: analyseDuMois(e.mois) })).filter((x) => x.a);
  const recharger = () => {
    profilSeul.recharger();
    perso.recharger();
  };
  const erreur = profilSeul.erreur ?? (saisis.length ? perso.erreur : null);

  return (
    <Ecran onActualiser={recharger} actualisation={(profilSeul.chargement && !!profilSeul.donnees) || perso.chargement}>
      {erreur ? <ErreurAvecReessai message={erreur} onReessayer={recharger} /> : null}
      {!profilSeul.donnees && profilSeul.chargement ? <Chargement texte="Calcul des 12 mois…" /> : null}

      {choisi ? (
        <Carte titre={`${nomMois(mois)} 2026`} nature={saisis.length ? 'comparaison' : 'estimation'}>
          <Message
            type={choisi.alerte_epargne ? 'alerte' : 'succes'}
            icone={choisi.alerte_epargne ? 'warning-outline' : 'checkmark-circle-outline'}
            titre={`Profils comme le vôtre : risque ${probabilite(choisi.probabilite_risque)}`}
            texte={`Probabilité que l'épargne passe sous ${pctSimple(seuil)} du revenu, estimée à partir du profil seul (revenu, statut, ville, enfants, logement).${choisi.evenement ? ` ${choisi.evenement}.` : ''}`}
          />
          {reelChoisi ? (
            <Message
              type={reelChoisi.mois_a_risque_reel ? 'alerte' : 'succes'}
              icone={reelChoisi.mois_a_risque_reel ? 'warning-outline' : 'checkmark-circle-outline'}
              titre={`Vous (réel) : épargne de ${pct(reelChoisi.epargne_reelle_pct)} du revenu`}
              texte={verdict(choisi.alerte_epargne, reelChoisi.mois_a_risque_reel, seuil)}
            />
          ) : vousChoisi && vousChoisi.probabilite_risque !== null ? (
            <Message
              type={vousChoisi.a_risque ? 'alerte' : 'succes'}
              icone={vousChoisi.a_risque ? 'warning-outline' : 'checkmark-circle-outline'}
              titre={`D'après vos dépenses : risque ${probabilite(vousChoisi.probabilite_risque)}`}
              texte={`Estimé à partir de vos dépenses réelles de ${listeMois(perso.donnees!.mois_saisis)}, en tenant compte des effets de ce mois.`}
            />
          ) : (
            <Message
              type="info"
              icone="create-outline"
              titre="D'après vos dépenses : pas encore disponible"
              texte="Enregistrez les dépenses d'un mois pour obtenir un risque calculé d'après vos propres dépenses."
            />
          )}
        </Carte>
      ) : null}

      {profilSeul.donnees ? (
        <Carte
          titre={
            aVous
              ? `Risque par mois — ${enAlerteVous} mois en alerte d'après vos dépenses`
              : `Risque par mois — ${enAlerteProfil} mois en alerte pour les profils comme le vôtre`
          }
          nature={aVous ? 'comparaison' : 'estimation'}
        >
          {aVous ? (
            <Text style={[s.texte, { marginBottom: 8 }]}>
              Grand chiffre : vous (épargne réelle d'un mois saisi, sinon risque d'après vos dépenses). « Profils » : risque
              des profils comme le vôtre.
            </Text>
          ) : null}
          <View style={s.grille}>
            {annee.map((m) => {
              const v = vous[m.mois];
              const alerte = v ? v.a_risque : m.probabilite_risque >= SEUIL_ALERTE;
              const couleur = alerte ? couleurs.alerte : couleurs.succes;
              const principal = v
                ? v.source === 'reel'
                  ? `${v.a_risque ? '⚠' : '✓'} ${pct(v.epargne_pct)}`
                  : probabilite(v.probabilite_risque ?? 0)
                : probabilite(m.probabilite_risque);
              const description = v
                ? v.source === 'reel'
                  ? `épargne réelle ${pct(v.epargne_pct)}`
                  : `risque d'après vos dépenses ${probabilite(v.probabilite_risque ?? 0)}`
                : '';
              return (
                <Pressable
                  key={m.mois}
                  onPress={() => choisirMois(m.mois)}
                  accessibilityRole="button"
                  accessibilityLabel={`${nomMois(m.mois)} : profils comme le vôtre ${probabilite(m.probabilite_risque)}${
                    description ? `, ${description}` : ''
                  }${alerte ? ', alerte' : ''}`}
                  style={[s.case, alerte ? s.caseAlerte : s.caseOk, m.mois === mois && s.caseChoisie]}
                >
                  <View style={s.enteteCase}>
                    <Text style={s.nomCase}>{MOIS_COURTS[m.mois - 1]}</Text>
                    <Ionicons name={alerte ? 'warning' : 'checkmark-circle'} size={15} color={alerte ? couleurs.orange : couleurs.succes} />
                  </View>
                  <Text style={[s.proba, { color: couleur }]} numberOfLines={1}>
                    {principal}
                  </Text>
                  {v?.source === 'reel' ? <Text style={s.secondaire}>épargne réelle</Text> : null}
                  {v ? (
                    <Text style={s.secondaire} numberOfLines={1}>
                      Profils : {probabilite(m.probabilite_risque)}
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
              Pour un mois enregistré, c'est votre épargne réelle qui compte. La dernière colonne indique si le risque des
              profils comme le vôtre s'est vérifié pour vous.
            </Text>
            <View style={[s.ligne, s.entete]}>
              <Text style={[s.colMois, s.texteEntete]}>Mois</Text>
              <Text style={[s.col, s.texteEntete]}>Épargne réelle</Text>
              <Text style={[s.col, s.texteEntete]}>Profils comme le vôtre</Text>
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
  secondaire: { fontSize: 11, color: couleurs.texteSecondaire, marginTop: 2 },
  evenement: { fontSize: 10.5, color: couleurs.info, marginTop: 2 },
  texte: { fontSize: 14, color: couleurs.texte, lineHeight: 20 },
  ligne: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: couleurs.fond },
  entete: { borderBottomColor: couleurs.bordure },
  texteEntete: { fontSize: 12, fontWeight: '700', color: couleurs.texteSecondaire },
  colMois: { flex: 1, fontSize: 14, color: couleurs.texte },
  col: { flex: 1, fontSize: 14, color: couleurs.texte, textAlign: 'right' },
});
