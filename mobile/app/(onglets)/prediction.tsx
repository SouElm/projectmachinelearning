/**
 * Étape 5 — Répartition budgétaire estimée par le modèle de régression (SVR) : /predire et /predire_annee.
 * Ce sont des estimations (profils comparables), jamais des dépenses enregistrées.
 */
import { useApp } from '../../src/etat/ContexteApp';
import { useRequete } from '../../src/etat/useRequete';
import { dh, pct } from '../../src/format';
import { CATEGORIES, MOIS_COURTS, libelleCategorie, nomMois } from '../../src/libelles';
import { corpsProfil } from '../../src/stockage';
import {
  Carte,
  Chargement,
  Ecran,
  ErreurAvecReessai,
  Message,
  ProfilRequis,
  SelecteurMois,
  Texte,
} from '../../src/ui/composants';
import { BarresAppariees, BarresHorizontales, Courbes } from '../../src/ui/graphiques';
import { couleurs } from '../../src/ui/theme';

// Postes qui varient le plus d'un mois à l'autre (HANDOFF §4).
const POSTES = [
  { cle: 'alimentation', couleur: couleurs.bleu },
  { cle: 'shopping', couleur: couleurs.orange },
  { cle: 'ecole', couleur: couleurs.aqua },
  { cle: 'epargne', couleur: couleurs.jaune },
] as const;

export default function EcranPrediction() {
  const { profil, api, mois, moisEnregistres, analyseDuMois } = useApp();
  const conseil = useRequete(profil ? () => api.predire({ ...corpsProfil(profil), mois }) : null, [api, profil, mois]);
  const annee = useRequete(profil ? () => api.predireAnnee(corpsProfil(profil)) : null, [api, profil]);

  if (!profil) return <ProfilRequis />;

  const c = conseil.donnees;
  const analyse = analyseDuMois(mois);
  const nom = nomMois(mois);

  return (
    <Ecran
      onActualiser={() => {
        conseil.recharger();
        annee.recharger();
      }}
      actualisation={conseil.chargement && !!c}
    >
      <SelecteurMois marques={Object.keys(moisEnregistres).map(Number)} />
      {conseil.erreur ? <ErreurAvecReessai message={conseil.erreur} onReessayer={conseil.recharger} /> : null}
      {!c && conseil.chargement ? <Chargement texte="Calcul de l'estimation…" /> : null}

      {c ? (
        <>
          {c.evenement ? <Message type="info" icone="calendar-outline" titre={`${nom} 2026 : ${c.evenement}`} /> : null}
          {!c.ville_reconnue ? (
            <Message type="info" icone="location-outline" titre="Ville non reconnue" texte="L'estimation ne tient pas compte de votre ville." />
          ) : null}

          <Carte titre={`Répartition typique des profils comme le vôtre — ${nom.toLowerCase()}`} nature="estimation">
            <BarresHorizontales
              barres={[...CATEGORIES]
                .sort((a, b) => c.montants_dh[b] - c.montants_dh[a])
                .map((k) => ({
                  cle: k,
                  libelle: libelleCategorie(k),
                  valeur: c.montants_dh[k],
                  texte: `${dh(c.montants_dh[k])} · ${pct(c.parts_pct[k])}`,
                }))}
            />
            <Texte secondaire>
              {'\n'}Total estimé : {dh(CATEGORIES.reduce((t, k) => t + c.montants_dh[k], 0))} pour un revenu de {dh(profil.salaire)}.
            </Texte>
          </Carte>

          {analyse ? (
            <Carte titre="Vos dépenses réelles face à l'estimation" nature="comparaison">
              <BarresAppariees
                legendeA="Réel (saisi)"
                legendeB="Estimation"
                couleurA={couleurs.succes}
                couleurB={couleurs.bleu}
                paires={analyse.detail.map((l) => ({
                  cle: l.categorie,
                  libelle: l.categorie === 'epargne' ? 'Épargne (revenu − dépenses)' : l.libelle,
                  a: l.reel_dh,
                  b: l.conseille_dh,
                  texteA: dh(l.reel_dh),
                  texteB: dh(l.conseille_dh),
                }))}
              />
            </Carte>
          ) : null}
        </>
      ) : null}

      {annee.donnees ? (
        <Carte titre="Postes qui varient le plus sur l'année (DH par mois)" nature="estimation">
          <Courbes
            etiquettes={MOIS_COURTS}
            formatY={(v) => (v >= 1000 ? `${(v / 1000).toString().replace('.', ',')}k` : String(v))}
            series={POSTES.map((p) => ({
              cle: p.cle,
              libelle: libelleCategorie(p.cle),
              couleur: p.couleur,
              valeurs: annee.donnees!.mois.map((m) => m.montants_dh[p.cle]),
            }))}
          />
        </Carte>
      ) : null}
    </Ecran>
  );
}
