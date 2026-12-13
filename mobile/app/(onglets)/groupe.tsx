/**
 * Étape 7 — Profil de dépense (K-Means, 4 groupes).
 * Réel : groupe calculé sur les dépenses saisies du mois (/analyser), le plus fiable.
 * Estimation : groupe calculé sur la répartition annuelle estimée par le modèle (/predire).
 */
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useApp } from '../../src/etat/ContexteApp';
import { useRequete } from '../../src/etat/useRequete';
import { dh, nombre, pct } from '../../src/format';
import { CATEGORIES, libelleCategorie, nomMois } from '../../src/libelles';
import { corpsProfil } from '../../src/stockage';
import {
  Bouton,
  Carte,
  Chargement,
  Ecran,
  ErreurAvecReessai,
  Indicateur,
  LigneIndicateurs,
  Message,
  ProfilRequis,
  SelecteurMois,
  Texte,
  styles as st,
} from '../../src/ui/composants';
import { BarresAppariees } from '../../src/ui/graphiques';
import { couleurs } from '../../src/ui/theme';

const tauxPct = (t: number) => `${Math.round(t * 100)} %`;

export default function EcranGroupe() {
  const { profil, api, mois, moisEnregistres, analyseDuMois } = useApp();
  const router = useRouter();
  const conseil = useRequete(profil ? () => api.predire({ ...corpsProfil(profil), mois }) : null, [api, profil, mois]);
  const fiches = useRequete(() => api.profils(), [api]);

  if (!profil) return <ProfilRequis />;

  const c = conseil.donnees;
  const selonDepenses = analyseDuMois(mois)?.groupe_selon_depenses ?? null;
  // Dès que des dépenses sont saisies, le groupe calculé sur ces dépenses est le plus fiable (HANDOFF §4.5).
  const groupe = selonDepenses ?? c?.groupe ?? null;
  const ficheScolaire = fiches.donnees?.find((f) => /scolaire/i.test(f.nom));

  function recharger() {
    conseil.recharger();
    fiches.recharger();
  }

  return (
    <Ecran onActualiser={recharger} actualisation={conseil.chargement && !!c}>
      <SelecteurMois marques={Object.keys(moisEnregistres).map(Number)} />
      {conseil.erreur ? <ErreurAvecReessai message={conseil.erreur} onReessayer={recharger} /> : null}
      {!groupe && conseil.chargement ? <Chargement /> : null}

      {groupe ? (
        <>
          <Carte titre={`Votre budget ressemble au profil : ${groupe.nom}`} nature={selonDepenses ? 'reel' : 'estimation'}>
            <Text style={st.texte}>{groupe.description}</Text>
            <View style={[s.source, { backgroundColor: selonDepenses ? couleurs.succesFond : couleurs.infoFond }]}>
              <Text style={{ color: selonDepenses ? couleurs.succes : couleurs.info, fontSize: 13 }}>
                {selonDepenses
                  ? `✓ D'après vos dépenses réelles de ${nomMois(mois).toLowerCase()} : c'est le résultat le plus fiable.`
                  : `ⓘ Estimé à partir de la répartition prédite pour votre profil. Saisissez vos dépenses de ${nomMois(mois).toLowerCase()} pour un résultat plus fiable.`}
              </Text>
            </View>
            {!selonDepenses ? (
              <Bouton titre="Saisir mes dépenses" icone="receipt-outline" variante="secondaire" onPress={() => router.navigate('/depenses')} />
            ) : null}
          </Carte>

          {selonDepenses && c && c.groupe.id !== selonDepenses.id ? (
            <Message
              type="info"
              icone="swap-horizontal-outline"
              titre="Différent du profil estimé"
              texte={`D'après la répartition estimée, vous seriez plutôt dans « ${c.groupe.nom} ». Vos dépenses réelles placent votre budget dans « ${selonDepenses.nom} ».`}
            />
          ) : null}
          {!selonDepenses && ficheScolaire ? (
            <Message
              type="info"
              icone="school-outline"
              titre="À savoir"
              texte={`Le profil « ${ficheScolaire.nom} » est mal reconnu sans dépenses saisies : si vos enfants sont dans le privé, saisissez vos dépenses.`}
            />
          ) : null}

          <LigneIndicateurs>
            <Indicateur
              libelle="Mois à risque dans ce profil"
              valeur={tauxPct(groupe.taux_mois_a_risque)}
              detail="Part des mois où l'épargne passe sous 5 % du revenu"
            />
          </LigneIndicateurs>

          {c ? (
            <Carte titre="Répartition estimée comparée à la moyenne du profil" nature="estimation">
              <BarresAppariees
                legendeA="Votre estimation"
                legendeB="Moyenne du profil"
                couleurA={couleurs.bleu}
                couleurB={couleurs.gris}
                paires={CATEGORIES.map((k) => ({
                  cle: k,
                  libelle: libelleCategorie(k),
                  a: c.parts_pct[k],
                  b: groupe.parts_moyennes_pct[k],
                  texteA: pct(c.parts_pct[k]),
                  texteB: pct(groupe.parts_moyennes_pct[k]),
                }))}
              />
            </Carte>
          ) : null}
        </>
      ) : null}

      <Carte titre="Les 4 profils">
        {fiches.erreur ? <ErreurAvecReessai message={fiches.erreur} onReessayer={fiches.recharger} /> : null}
        {fiches.donnees?.map((f) => {
          const actif = groupe?.id === f.id;
          return (
            <View key={f.id} style={[s.fiche, actif && s.ficheActive]}>
              <Text style={s.nomFiche}>
                {actif ? '✓ ' : ''}
                {f.nom}
                {actif ? ' (vous)' : ''}
              </Text>
              <Text style={st.texte}>{f.description}</Text>
              <Texte secondaire>
                {nombre(f.personnes)} personnes · revenu médian {dh(f.salaire_median_dh)} · {tauxPct(f.part_etudiants)} d'étudiants ·
                mois à risque : {tauxPct(f.taux_mois_a_risque)}
              </Texte>
            </View>
          );
        })}
      </Carte>
    </Ecran>
  );
}

const s = StyleSheet.create({
  source: { borderRadius: 8, padding: 8, marginTop: 10 },
  fiche: { paddingVertical: 10, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: 'transparent', marginBottom: 4 },
  ficheActive: { borderColor: couleurs.bleu, backgroundColor: couleurs.infoFond },
  nomFiche: { fontSize: 15, fontWeight: '700', color: couleurs.texte, marginBottom: 2 },
});
