/** Écran 4 — Calendrier 2026 (/predire_annee). */
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useApp } from '../src/etat/ContexteApp';
import { useRequete } from '../src/etat/useRequete';
import { dh, probabilite } from '../src/format';
import { MOIS_COURTS, nomMois } from '../src/libelles';
import { corpsProfil } from '../src/stockage';
import {
  Carte,
  Chargement,
  Ecran,
  ErreurAvecReessai,
  MentionIndicatif,
  Message,
  ProfilRequis,
  Texte,
} from '../src/ui/composants';
import { Courbes } from '../src/ui/graphiques';
import { couleurs } from '../src/ui/theme';

const SEUIL_ALERTE = 0.5;
// Postes qui varient le plus d'un mois à l'autre (HANDOFF §4).
const POSTES = [
  { cle: 'alimentation', libelle: 'Alimentation', couleur: couleurs.bleu },
  { cle: 'shopping', libelle: 'Shopping', couleur: couleurs.orange },
  { cle: 'ecole', libelle: 'École', couleur: couleurs.aqua },
  { cle: 'epargne', libelle: 'Épargne', couleur: couleurs.jaune },
] as const;

export default function EcranCalendrier() {
  const { profil, api, enregistrerProfil } = useApp();
  const router = useRouter();
  const { donnees, erreur, chargement, recharger } = useRequete(
    profil ? () => api.predireAnnee(corpsProfil(profil)) : null,
    // Le mois choisi ne change pas l'année : on ne recharge que si le profil lui-même change.
    [api, profil?.salaire, profil?.profil, profil?.enfants, profil?.ville, profil?.loge_famille],
  );

  if (!profil) return <ProfilRequis />;

  const mois = donnees?.mois ?? [];
  const enAlerte = mois.filter((m) => m.probabilite_risque >= SEUIL_ALERTE);

  async function voirMois(m: number) {
    await enregistrerProfil({ ...profil!, mois: m });
    router.navigate('/conseil');
  }

  return (
    <Ecran onActualiser={recharger} actualisation={chargement && !!donnees}>
      <Texte secondaire>
        Effet du Ramadan, de l'Aïd, de la rentrée et de l'été sur votre budget. Touchez un mois pour voir son conseil détaillé.
      </Texte>
      <MentionIndicatif />
      {erreur ? <ErreurAvecReessai message={erreur} onReessayer={recharger} /> : null}
      {!donnees && chargement ? <Chargement texte="Calcul des 12 mois…" /> : null}

      {donnees ? (
        <>
          <Message
            type={enAlerte.length ? 'alerte' : 'succes'}
            icone={enAlerte.length ? 'warning-outline' : 'checkmark-circle-outline'}
            titre={`${enAlerte.length} mois sur 12 avec une probabilité de risque d'au moins 50 %`}
            texte="Probabilité que l'épargne passe sous 5 % du revenu. C'est un indicateur, peu fiable sur les données réelles."
          />

          <Carte titre="Probabilité de mois à risque">
            <View style={s.grille}>
              {mois.map((m) => {
                const alerte = m.probabilite_risque >= SEUIL_ALERTE;
                const choisi = m.mois === profil.mois;
                return (
                  <Pressable
                    key={m.mois}
                    onPress={() => voirMois(m.mois)}
                    accessibilityRole="button"
                    accessibilityLabel={`${nomMois(m.mois)} : risque ${probabilite(m.probabilite_risque)}${alerte ? ', alerte' : ''}${m.evenement ? `, ${m.evenement}` : ''}`}
                    style={[s.case, alerte ? s.caseAlerte : s.caseOk, choisi && s.caseChoisie]}
                  >
                    <View style={s.enteteCase}>
                      <Text style={s.nomCase}>{MOIS_COURTS[m.mois - 1]}</Text>
                      <Ionicons
                        name={alerte ? 'warning' : 'checkmark-circle'}
                        size={16}
                        color={alerte ? couleurs.orange : couleurs.succes}
                      />
                    </View>
                    <Text style={[s.proba, { color: alerte ? couleurs.alerte : couleurs.succes }]}>
                      {probabilite(m.probabilite_risque)}
                    </Text>
                    <Text style={s.etat}>{alerte ? 'Alerte' : 'Sans alerte'}</Text>
                    {m.evenement ? (
                      <Text style={s.evenement} numberOfLines={2}>
                        {m.evenement}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.note}>Cadre épais : mois choisi dans votre profil ({nomMois(profil.mois)}).</Text>
          </Carte>

          <Carte titre="Postes qui varient le plus (DH par mois)" sousTitre="Montants typiques conseillés pour votre profil, mois par mois.">
            <Courbes
              etiquettes={MOIS_COURTS}
              formatY={(v) => (v >= 1000 ? `${(v / 1000).toString().replace('.', ',')}k` : String(v))}
              series={POSTES.map((p) => ({
                cle: p.cle,
                libelle: p.libelle,
                couleur: p.couleur,
                valeurs: mois.map((m) => m.montants_dh[p.cle]),
              }))}
            />
          </Carte>

          <Carte titre="Mois avec un événement">
            {mois
              .filter((m) => m.evenement)
              .map((m) => (
                <View key={m.mois} style={s.ligneEvenement}>
                  <Text style={s.titreEvenement}>
                    {nomMois(m.mois)} — {m.evenement}
                  </Text>
                  <Text style={s.detailEvenement}>
                    Risque {probabilite(m.probabilite_risque)} · Alimentation {dh(m.montants_dh.alimentation)} · Shopping{' '}
                    {dh(m.montants_dh.shopping)} · École {dh(m.montants_dh.ecole)} · Épargne {dh(m.montants_dh.epargne)}
                  </Text>
                </View>
              ))}
          </Carte>
        </>
      ) : null}
    </Ecran>
  );
}

const s = StyleSheet.create({
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  case: { width: '31%', flexGrow: 1, borderRadius: 10, padding: 8, borderWidth: 1, minHeight: 92 },
  caseAlerte: { backgroundColor: couleurs.alerteFond, borderColor: couleurs.orange },
  caseOk: { backgroundColor: couleurs.succesFond, borderColor: '#bfe6d6' },
  caseChoisie: { borderWidth: 3, borderColor: couleurs.texte },
  enteteCase: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nomCase: { fontSize: 14, fontWeight: '700', color: couleurs.texte },
  proba: { fontSize: 20, fontWeight: '700', marginTop: 2 },
  etat: { fontSize: 11, color: couleurs.texteSecondaire },
  evenement: { fontSize: 10.5, color: couleurs.info, marginTop: 2 },
  note: { fontSize: 12, color: couleurs.texteSecondaire, marginTop: 8 },
  ligneEvenement: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: couleurs.bordure },
  titreEvenement: { fontSize: 14, fontWeight: '600', color: couleurs.texte },
  detailEvenement: { fontSize: 12.5, color: couleurs.texteSecondaire, marginTop: 2, lineHeight: 18 },
});
