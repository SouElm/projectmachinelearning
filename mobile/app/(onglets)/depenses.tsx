/** Étape 3 — Saisie et suivi des dépenses réelles, mois par mois (analysées par /analyser). */
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { messageErreur } from '../../src/api/erreurs';
import type { CategorieDepense } from '../../src/api/types';
import { useApp, useSeuil } from '../../src/etat/ContexteApp';
import { dh, lireNombre, pct, pctSimple } from '../../src/format';
import { CATEGORIES_DEPENSES, libelleCategorie, nomMois } from '../../src/libelles';
import type { MoisEnregistre } from '../../src/stockage';
import {
  Bouton,
  Carte,
  confirmer,
  Ecran,
  ErreurAvecReessai,
  Indicateur,
  LigneIndicateurs,
  Message,
  ProfilRequis,
  SelecteurMois,
  styles as st,
} from '../../src/ui/composants';
import { couleurs } from '../../src/ui/theme';

type Saisie = Partial<Record<CategorieDepense, string>>;

const versSaisie = (e?: MoisEnregistre): Saisie =>
  e ? Object.fromEntries(CATEGORIES_DEPENSES.map((c) => [c, e.depenses[c] ? String(e.depenses[c]) : ''])) : {};

export default function EcranDepenses() {
  const { profil, mois, choisirMois, moisEnregistres, enregistrerDepenses, supprimerDepenses, analyseDuMois } = useApp();
  const seuil = useSeuil();
  const router = useRouter();
  const enregistre = moisEnregistres[mois];

  const [saisie, setSaisie] = useState<Saisie>(versSaisie(enregistre));
  const [tentative, setTentative] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreurApi, setErreurApi] = useState<string | null>(null);
  const [succes, setSucces] = useState(false);

  // Changement de mois : on réaffiche ce qui est enregistré pour ce mois.
  useEffect(() => {
    setSaisie(versSaisie(moisEnregistres[mois]));
    setTentative(false);
    setErreurApi(null);
    setSucces(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mois]);

  if (!profil) return <ProfilRequis />;

  const erreurs: Partial<Record<CategorieDepense, string>> = {};
  for (const c of CATEGORIES_DEPENSES) {
    const t = saisie[c]?.trim();
    if (!t) continue;
    const n = lireNombre(t);
    if (n === null) erreurs[c] = 'Nombre invalide';
    else if (n < 0) erreurs[c] = 'Doit être positif';
  }
  const montants = Object.fromEntries(CATEGORIES_DEPENSES.map((c) => [c, Math.max(0, lireNombre(saisie[c] ?? '') ?? 0)])) as MoisEnregistre['depenses'];
  const total = CATEGORIES_DEPENSES.reduce((t, c) => t + montants[c], 0);
  const aucune = total === 0;
  const modifie = !enregistre || CATEGORIES_DEPENSES.some((c) => enregistre.depenses[c] !== montants[c]);

  async function enregistrer() {
    setTentative(true);
    setSucces(false);
    if (Object.keys(erreurs).length || aucune) return;
    setEnCours(true);
    setErreurApi(null);
    try {
      await enregistrerDepenses(mois, montants);
      setSucces(true);
    } catch (e) {
      setErreurApi(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  }

  const analyse = analyseDuMois(mois);
  const suivis = Object.values(moisEnregistres).sort((a, b) => a.mois - b.mois);
  const nom = nomMois(mois);

  return (
    <Ecran>
      <SelecteurMois marques={suivis.map((e) => e.mois)} />

      <Carte titre={`Dépenses de ${nom.toLowerCase()} 2026 (DH)`} nature="reel">
        {CATEGORIES_DEPENSES.map((c) => (
          <View key={c} style={s.ligne}>
            <Text style={s.libelle}>{libelleCategorie(c)}</Text>
            <View style={{ flex: 1 }}>
              <TextInput
                accessibilityLabel={`Dépense ${libelleCategorie(c)}`}
                style={[st.champ, s.champ, tentative && erreurs[c] ? { borderColor: couleurs.danger } : null]}
                keyboardType="numeric"
                inputMode="decimal"
                placeholder="0"
                placeholderTextColor={couleurs.gris}
                value={saisie[c] ?? ''}
                onChangeText={(t) => {
                  setSucces(false);
                  setSaisie((x) => ({ ...x, [c]: t }));
                }}
              />
              {tentative && erreurs[c] ? <Text style={st.erreurChamp}>{erreurs[c]}</Text> : null}
            </View>
          </View>
        ))}
        <View style={[s.ligne, s.ligneTotal]}>
          <Text style={[s.libelle, { fontWeight: '700' }]}>Total</Text>
          <Text style={s.total}>{dh(total)}</Text>
        </View>
        <View style={s.ligne}>
          <Text style={s.libelle}>Épargne</Text>
          <Text style={s.calcule}>revenu − dépenses = {dh(Math.max(0, profil.salaire - total))}</Text>
        </View>

        {tentative && Object.keys(erreurs).length ? (
          <Message type="danger" icone="alert-circle-outline" titre="Saisie à corriger" texte="Les montants doivent être des nombres positifs." />
        ) : null}
        {tentative && aucune ? <Message type="danger" icone="alert-circle-outline" titre="Saisissez au moins une dépense." /> : null}

        <Bouton
          titre={enCours ? 'Enregistrement…' : enregistre ? `Mettre à jour ${nom.toLowerCase()}` : `Enregistrer ${nom.toLowerCase()}`}
          icone="save-outline"
          desactive={enCours || (!!enregistre && !modifie)}
          onPress={enregistrer}
        />
        {enregistre ? (
          <Bouton
            titre="Supprimer ce mois"
            icone="trash-outline"
            variante="secondaire"
            onPress={() =>
              confirmer('Supprimer ce mois', `Supprimer les dépenses enregistrées de ${nom.toLowerCase()} ?`, async () => {
                await supprimerDepenses(mois);
                setSaisie({});
              })
            }
          />
        ) : null}
      </Carte>

      {erreurApi ? <ErreurAvecReessai message={erreurApi} onReessayer={enregistrer} /> : null}

      {analyse ? (
        <Carte titre={`Bilan réel de ${nom.toLowerCase()}`} nature="reel">
          {succes ? <Message type="succes" icone="checkmark-circle-outline" titre="Dépenses enregistrées" /> : null}
          <LigneIndicateurs>
            <Indicateur libelle="Dépenses" valeur={dh(analyse.total_depenses_dh)} />
            <Indicateur libelle="Épargne réelle" valeur={dh(analyse.epargne_reelle_dh)} detail={`${pct(analyse.epargne_reelle_pct)} du revenu`} />
          </LigneIndicateurs>
          {analyse.depassement_salaire ? (
            <Message
              type="danger"
              icone="alert-circle-outline"
              titre="Dépenses supérieures au revenu"
              texte={`Dépassement de ${dh(analyse.total_depenses_dh - profil.salaire)}.`}
            />
          ) : analyse.mois_a_risque_reel ? (
            <Message type="alerte" icone="warning-outline" titre={`Épargne réelle sous ${pctSimple(seuil)} du revenu`} />
          ) : (
            <Message type="succes" icone="checkmark-circle-outline" titre={`Épargne réelle au-dessus de ${pctSimple(seuil)} du revenu`} />
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Bouton titre="Tableau de bord" icone="grid-outline" variante="secondaire" onPress={() => router.navigate('/tableau-de-bord')} />
            <Bouton titre="Conseils" icone="bulb-outline" variante="secondaire" onPress={() => router.navigate('/conseils')} />
          </View>
        </Carte>
      ) : enregistre && !enCours ? (
        <Message type="info" icone="sync-outline" titre="Bilan en cours de calcul" texte="Il s'affichera dès que le service répondra." />
      ) : null}

      <Carte titre="Suivi des mois enregistrés" nature="reel">
        {suivis.length === 0 ? (
          <Text style={st.texte}>Aucun mois enregistré pour l'instant.</Text>
        ) : (
          suivis.map((e) => {
            const a = e.analyse;
            const etat = !a
              ? { icone: 'sync-outline' as const, couleur: couleurs.texteSecondaire }
              : a.depassement_salaire || a.mois_a_risque_reel
                ? { icone: 'warning' as const, couleur: couleurs.alerte }
                : { icone: 'checkmark-circle' as const, couleur: couleurs.succes };
            return (
              <Pressable
                key={e.mois}
                onPress={() => choisirMois(e.mois)}
                accessibilityRole="button"
                style={[s.suivi, e.mois === mois && { backgroundColor: couleurs.infoFond }]}
              >
                <Ionicons name={etat.icone} size={18} color={etat.couleur} />
                <Text style={[s.libelle, { fontWeight: '600' }]}>{nomMois(e.mois)}</Text>
                <Text style={s.chiffre}>{dh(a?.total_depenses_dh ?? CATEGORIES_DEPENSES.reduce((t, c) => t + e.depenses[c], 0))}</Text>
                <Text style={s.chiffre}>{a ? `épargne ${pct(a.epargne_reelle_pct)}` : '—'}</Text>
              </Pressable>
            );
          })
        )}
      </Carte>
    </Ecran>
  );
}

const s = StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  ligneTotal: { borderTopWidth: 1, borderTopColor: couleurs.bordure, paddingTop: 8 },
  libelle: { flex: 1, fontSize: 14, color: couleurs.texte },
  champ: { paddingVertical: 7, fontSize: 15, textAlign: 'right' },
  total: { flex: 1, fontSize: 15, fontWeight: '700', color: couleurs.texte, textAlign: 'right', paddingRight: 12 },
  calcule: { flex: 1, fontSize: 13, color: couleurs.texteSecondaire, textAlign: 'right', paddingRight: 12 },
  suivi: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 8 },
  chiffre: { fontSize: 13, color: couleurs.texte, minWidth: 90, textAlign: 'right' },
});
