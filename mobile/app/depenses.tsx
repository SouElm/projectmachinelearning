/** Écran 3 — Mes dépenses et budgets (/analyser). */
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { messageErreur } from '../src/api/erreurs';
import type { Budgets, Categorie, CategorieDepense, Depenses, ReponseAnalyse } from '../src/api/types';
import { useApp } from '../src/etat/ContexteApp';
import { useRequete } from '../src/etat/useRequete';
import { dh, lireNombre, nombre, pct, pctSimple, probabilite } from '../src/format';
import { libelleCategorie, nomMois } from '../src/libelles';
import { stockage, type Saisie } from '../src/stockage';
import {
  Bouton,
  Carte,
  Chargement,
  confirmer,
  Ecran,
  ErreurAvecReessai,
  Indicateur,
  LigneIndicateurs,
  MentionIndicatif,
  Message,
  ProfilRequis,
  Texte,
  Titre,
  styles as st,
} from '../src/ui/composants';
import { BarresAppariees } from '../src/ui/graphiques';
import { couleurs } from '../src/ui/theme';

const SAISIE_VIDE: Saisie = { depenses: {}, budgets: {} };

export default function EcranDepenses() {
  const app = useApp();
  const { profil, api, sante, analyseCourante, enregistrerAnalyse, ajouterHistorique, historique } = app;
  const router = useRouter();

  const [saisie, setSaisie] = useState<Saisie>(SAISIE_VIDE);
  const [saisieChargee, setSaisieChargee] = useState(false);
  const [analyse, setAnalyse] = useState<ReponseAnalyse | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreurApi, setErreurApi] = useState<string | null>(null);
  const [tentative, setTentative] = useState(false);
  const [enregistre, setEnregistre] = useState(false);

  const mois = profil?.mois ?? 1;

  // Conseil du mois : sert d'exemple dans les champs et pour « Pré-remplir ».
  const conseil = useRequete(profil ? () => api.predire(profil) : null, [api, profil]);

  // Saisie du mois relue depuis l'appareil ; dernière analyse réaffichée si le profil n'a pas changé.
  useEffect(() => {
    setSaisieChargee(false);
    stockage.lireSaisie(mois).then((s) => {
      setSaisie(s ?? SAISIE_VIDE);
      setSaisieChargee(true);
    });
  }, [mois]);
  useEffect(() => {
    setAnalyse(analyseCourante?.reponse ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profil]);
  useEffect(() => {
    if (saisieChargee) stockage.ecrireSaisie(mois, saisie);
  }, [saisie, saisieChargee, mois]);

  const categories = useMemo(
    () => (sante.etat === 'ok' ? sante.donnees.categories : conseil.donnees ? Object.keys(conseil.donnees.parts_pct) : []) as Categorie[],
    [sante, conseil.donnees],
  );
  const postesDepense = categories.filter((c): c is CategorieDepense => c !== 'epargne');

  if (!profil) return <ProfilRequis />;

  // ---- validation de la saisie
  const erreurs: Record<string, string> = {};
  const verifier = (cle: string, texte: string | undefined) => {
    if (!texte?.trim()) return;
    const n = lireNombre(texte);
    if (n === null) erreurs[cle] = 'Nombre invalide';
    else if (n < 0) erreurs[cle] = 'Doit être positif';
  };
  postesDepense.forEach((c) => verifier(`d_${c}`, saisie.depenses[c]));
  categories.forEach((c) => verifier(`b_${c}`, saisie.budgets[c]));
  const aucuneDepense = postesDepense.every((c) => !saisie.depenses[c]?.trim());

  function changer(type: 'depenses' | 'budgets', c: string, texte: string) {
    setEnregistre(false);
    setSaisie((s) => ({ ...s, [type]: { ...s[type], [c]: texte } }));
  }

  function preremplir() {
    const m = conseil.donnees?.montants_dh;
    if (!m) return;
    const depenses: Saisie['depenses'] = {};
    const budgets: Saisie['budgets'] = {};
    postesDepense.forEach((c) => (depenses[c] = String(m[c])));
    categories.forEach((c) => (budgets[c] = String(m[c])));
    setSaisie({ depenses, budgets });
  }

  async function analyser() {
    setTentative(true);
    if (Object.keys(erreurs).length > 0 || aucuneDepense) return;
    const depenses: Depenses = {};
    postesDepense.forEach((c) => {
      const n = lireNombre(saisie.depenses[c] ?? '');
      if (n !== null) depenses[c] = n;
    });
    const budgets: Budgets = {};
    categories.forEach((c) => {
      const n = lireNombre(saisie.budgets[c] ?? '');
      if (n !== null) budgets[c] = n;
    });
    setEnCours(true);
    setErreurApi(null);
    setEnregistre(false);
    try {
      const r = await api.analyser({
        ...profil!,
        depenses,
        budgets: Object.keys(budgets).length ? budgets : null,
      });
      setAnalyse(r);
      await enregistrerAnalyse({ mois, reponse: r });
    } catch (e) {
      setErreurApi(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  }

  async function enregistrerHistorique() {
    if (!analyse || !profil) return;
    const parCategorie = (f: (l: ReponseAnalyse['detail'][number]) => number | null | undefined) =>
      Object.fromEntries(analyse.detail.flatMap((l) => (f(l) == null ? [] : [[l.categorie, f(l) as number]])));
    await ajouterHistorique({
      mois,
      nomMois: analyse.nom_mois,
      enregistreLe: new Date().toISOString(),
      salaire: profil.salaire,
      profil: profil.profil,
      totalDepensesDh: analyse.total_depenses_dh,
      epargneReelleDh: analyse.epargne_reelle_dh,
      epargneReellePct: analyse.epargne_reelle_pct,
      moisARisqueReel: analyse.mois_a_risque_reel,
      depassementSalaire: analyse.depassement_salaire,
      reelDh: parCategorie((l) => l.reel_dh),
      conseilleDh: parCategorie((l) => l.conseille_dh),
      budgetsDh: parCategorie((l) => l.budget_dh),
      groupeSelonDepenses: analyse.groupe_selon_depenses.nom,
    });
    setEnregistre(true);
  }

  const dejaEnregistre = historique.some((h) => h.mois === mois);
  const exemple = conseil.donnees?.montants_dh;
  const seuil = sante.etat === 'ok' ? sante.donnees.seuil_risque_pct : 5;

  return (
    <Ecran>
      <Titre>Dépenses réelles — {nomMois(mois)} 2026</Titre>
      <Texte secondaire>
        Saisissez vos dépenses du mois et, si vous voulez, un budget par catégorie. L'épargne réelle est calculée par l'API : revenu − dépenses.
        Pour un autre mois, changez le mois dans l'écran Profil.
      </Texte>

      <Carte titre="Ma saisie (DH)">
        <View style={s.entete}>
          <Text style={[s.colLibelle, s.texteEntete]}>Catégorie</Text>
          <Text style={[s.colChamp, s.texteEntete]}>Dépense</Text>
          <Text style={[s.colChamp, s.texteEntete]}>Budget</Text>
        </View>
        {postesDepense.map((c) => (
          <View key={c} style={s.ligne}>
            <Text style={s.colLibelle}>{libelleCategorie(c)}</Text>
            <ChampMontant
              libelle={`Dépense ${libelleCategorie(c)}`}
              valeur={saisie.depenses[c]}
              exemple={exemple?.[c]}
              erreur={tentative ? erreurs[`d_${c}`] : undefined}
              onChange={(t) => changer('depenses', c, t)}
            />
            <ChampMontant
              libelle={`Budget ${libelleCategorie(c)}`}
              valeur={saisie.budgets[c]}
              erreur={tentative ? erreurs[`b_${c}`] : undefined}
              onChange={(t) => changer('budgets', c, t)}
            />
          </View>
        ))}
        <View style={s.ligne}>
          <Text style={s.colLibelle}>Épargne</Text>
          <Text style={[s.colChamp, s.calcule]}>calculée</Text>
          <ChampMontant
            libelle="Objectif d'épargne"
            valeur={saisie.budgets.epargne}
            erreur={tentative ? erreurs.b_epargne : undefined}
            onChange={(t) => changer('budgets', 'epargne', t)}
          />
        </View>
        <Text style={st.aide}>Pour l'épargne, le budget est votre objectif du mois. Exemples grisés : montants typiques conseillés.</Text>

        {tentative && Object.keys(erreurs).length > 0 ? (
          <Message type="danger" icone="alert-circle-outline" titre="Saisie à corriger" texte="Les montants doivent être des nombres positifs." />
        ) : null}
        {tentative && aucuneDepense ? (
          <Message type="danger" icone="alert-circle-outline" titre="Aucune dépense saisie" texte="Saisissez au moins une dépense." />
        ) : null}

        <Bouton titre={enCours ? 'Analyse…' : 'Analyser mes dépenses'} icone="analytics-outline" desactive={enCours} onPress={analyser} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Bouton titre="Pré-remplir avec le conseil" icone="color-wand-outline" variante="secondaire" desactive={!exemple} onPress={preremplir} />
          <Bouton
            titre="Effacer"
            icone="trash-outline"
            variante="secondaire"
            onPress={() => confirmer('Effacer la saisie', `Effacer les dépenses et budgets de ${nomMois(mois).toLowerCase()} ?`, () => setSaisie(SAISIE_VIDE))}
          />
        </View>
      </Carte>

      {erreurApi ? <ErreurAvecReessai message={erreurApi} onReessayer={analyser} /> : null}
      {enCours && !analyse ? <Chargement texte="Analyse en cours…" /> : null}

      {analyse ? (
        <>
          <MentionIndicatif />
          <LigneIndicateurs>
            <Indicateur libelle="Total des dépenses" valeur={dh(analyse.total_depenses_dh)} />
            <Indicateur libelle="Épargne réelle" valeur={dh(analyse.epargne_reelle_dh)} detail={`${pct(analyse.epargne_reelle_pct)} du revenu`} />
            <Indicateur
              libelle="Budgets dépassés"
              valeur={nombre(analyse.detail.filter((l) => l.budget_depasse).length)}
              detail={`Risque prévu pour ce mois : ${probabilite(analyse.probabilite_risque_prevue)}`}
            />
          </LigneIndicateurs>

          {analyse.depassement_salaire ? (
            <Message
              type="danger"
              icone="alert-circle-outline"
              titre="Vos dépenses dépassent votre revenu"
              texte={`Dépassement de ${dh(analyse.total_depenses_dh - profil.salaire)} ce mois-ci : épargne réelle nulle.`}
            />
          ) : analyse.mois_a_risque_reel ? (
            <Message
              type="alerte"
              icone="warning-outline"
              titre={`Épargne réelle sous ${pctSimple(seuil)} du revenu`}
              texte={`Vous épargnez ${pct(analyse.epargne_reelle_pct)} du revenu : ce mois est réellement à risque.`}
            />
          ) : (
            <Message
              type="succes"
              icone="checkmark-circle-outline"
              titre={`Épargne réelle de ${pct(analyse.epargne_reelle_pct)} du revenu`}
              texte={`Au-dessus du seuil de ${pctSimple(seuil)} : ce mois n'est pas à risque.`}
            />
          )}

          <BudgetsDepasses analyse={analyse} />

          <Carte titre="Réel contre conseillé" sousTitre="Conseillé = répartition typique des profils comme le vôtre pour ce mois.">
            <BarresAppariees
              legendeA="Réel"
              legendeB="Conseillé"
              paires={analyse.detail.map((l) => ({
                cle: l.categorie,
                libelle: l.libelle,
                a: l.reel_dh,
                b: l.conseille_dh,
                texteA: dh(l.reel_dh),
                texteB: dh(l.conseille_dh),
                note: l.budget_depasse ? '⚠ budget dépassé' : undefined,
              }))}
            />
          </Carte>

          <Carte titre="Votre profil d'après ces dépenses">
            <Text style={st.texte}>
              <Text style={{ fontWeight: '700' }}>{analyse.groupe_selon_depenses.nom}</Text> — {analyse.groupe_selon_depenses.description}
            </Text>
            <Bouton titre="Voir mon profil (K-Means)" icone="people-outline" variante="secondaire" onPress={() => router.navigate('/groupe')} />
          </Carte>

          {enregistre ? (
            <Message type="succes" icone="checkmark-circle-outline" titre="Mois enregistré dans l'historique" texte="Il est conservé sur cet appareil." />
          ) : null}
          <Bouton
            titre={dejaEnregistre ? "Mettre à jour ce mois dans l'historique" : "Enregistrer ce mois dans l'historique"}
            icone="bookmark-outline"
            onPress={enregistrerHistorique}
          />
        </>
      ) : null}
    </Ecran>
  );
}

function BudgetsDepasses({ analyse }: { analyse: ReponseAnalyse }) {
  const depasses = analyse.detail.filter((l) => l.budget_depasse && l.budget_dh != null);
  const epargne = analyse.detail.find((l) => l.categorie === 'epargne');
  const objectifManque = epargne?.objectif_epargne_atteint === false;
  if (depasses.length === 0 && !objectifManque) {
    const avecBudget = analyse.detail.some((l) => l.budget_dh != null);
    return avecBudget ? (
      <Message type="succes" icone="checkmark-done-outline" titre="Tous les budgets sont respectés" />
    ) : null;
  }
  return (
    <>
      {depasses.length > 0 ? (
        <Message
          type="alerte"
          icone="warning-outline"
          titre={`Budget dépassé (${depasses.length})`}
          texte={depasses
            .map((l) => `• ${l.libelle} : ${dh(l.reel_dh)} pour un budget de ${dh(l.budget_dh!)} (${dh(l.reel_dh - l.budget_dh!, { signe: true })})`)
            .join('\n')}
        />
      ) : null}
      {objectifManque && epargne ? (
        <Message
          type="alerte"
          icone="flag-outline"
          titre="Objectif d'épargne non atteint"
          texte={`Épargne réelle de ${dh(epargne.reel_dh)} pour un objectif de ${dh(epargne.budget_dh ?? 0)}.`}
        />
      ) : null}
    </>
  );
}

function ChampMontant({
  libelle,
  valeur,
  exemple,
  erreur,
  onChange,
}: {
  libelle: string;
  valeur?: string;
  exemple?: number;
  erreur?: string;
  onChange: (t: string) => void;
}) {
  return (
    <View style={s.colChamp}>
      <TextInput
        accessibilityLabel={libelle}
        style={[st.champ, s.champ, erreur ? { borderColor: couleurs.danger } : null]}
        keyboardType="numeric"
        inputMode="decimal"
        placeholder={exemple != null ? String(exemple) : ''}
        placeholderTextColor={couleurs.gris}
        value={valeur ?? ''}
        onChangeText={onChange}
      />
      {erreur ? <Text style={st.erreurChamp}>{erreur}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  entete: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  texteEntete: { fontSize: 12, fontWeight: '700', color: couleurs.texteSecondaire },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  colLibelle: { flex: 1.2, fontSize: 14, color: couleurs.texte },
  colChamp: { flex: 1 },
  champ: { paddingVertical: 7, fontSize: 15 },
  calcule: { fontSize: 13, fontStyle: 'italic', color: couleurs.texteSecondaire, textAlign: 'center' },
});
