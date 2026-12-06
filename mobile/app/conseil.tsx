/** Écran 2 — Conseil du mois (/predire). */
import { useApp } from '../src/etat/ContexteApp';
import { useRequete } from '../src/etat/useRequete';
import { dh, pct, pctSimple, probabilite } from '../src/format';
import { libelleCategorie, libelleStatut, libelleVille, nomMois } from '../src/libelles';
import type { Categorie } from '../src/api/types';
import {
  Carte,
  Chargement,
  Ecran,
  ErreurAvecReessai,
  Indicateur,
  LigneIndicateurs,
  MentionIndicatif,
  Message,
  ProfilRequis,
  Texte,
  Titre,
} from '../src/ui/composants';
import { BarresHorizontales } from '../src/ui/graphiques';

export default function EcranConseil() {
  const { profil, api, sante } = useApp();
  const { donnees: c, erreur, chargement, recharger } = useRequete(
    profil ? () => api.predire(profil) : null,
    [api, profil],
  );

  if (!profil) return <ProfilRequis />;

  const seuil = sante.etat === 'ok' ? sante.donnees.seuil_risque_pct : 5;
  const categories = (sante.etat === 'ok' ? sante.donnees.categories : c ? Object.keys(c.parts_pct) : []) as Categorie[];
  const mois = nomMois(profil.mois);

  return (
    <Ecran onActualiser={recharger} actualisation={chargement && !!c}>
      <Titre>{mois} 2026</Titre>
      <Texte secondaire>
        {libelleStatut(profil.profil)} · {libelleVille(profil.ville)} · {dh(profil.salaire)} ·{' '}
        {profil.enfants} enfant{profil.enfants > 1 ? 's' : ''}
        {profil.loge_famille ? ' · chez la famille' : ''}
      </Texte>
      <MentionIndicatif />

      {erreur ? <ErreurAvecReessai message={erreur} onReessayer={recharger} /> : null}
      {!c && chargement ? <Chargement texte="Calcul du conseil…" /> : null}

      {c ? (
        <>
          {c.evenement ? (
            <Message
              type="info"
              icone="calendar-outline"
              titre={`${mois} 2026 : ${c.evenement}`}
              texte="Les dépenses changent ce mois-ci : la répartition en tient compte."
            />
          ) : null}

          {c.alerte_epargne ? (
            <Message
              type="alerte"
              icone="warning-outline"
              titre="Alerte : mois à risque pour l'épargne"
              texte={
                `Pour les profils comme le vôtre, l'épargne passe souvent sous ${pctSimple(seuil)} du revenu en ${c.nom_mois} ` +
                `(probabilité estimée : ${probabilite(c.probabilite_risque)}). Prévoyez une réserve ou réduisez le shopping et les sorties. ` +
                "C'est un indicateur, pas une certitude : il est peu fiable sur les données réelles."
              }
            />
          ) : (
            <Message
              type="succes"
              icone="checkmark-circle-outline"
              titre="Pas d'alerte ce mois-ci"
              texte={
                `Probabilité estimée que l'épargne passe sous ${pctSimple(seuil)} du revenu : ${probabilite(c.probabilite_risque)}. ` +
                "C'est un indicateur, pas une certitude."
              }
            />
          )}

          {!c.ville_reconnue ? (
            <Message
              type="info"
              icone="location-outline"
              titre="Ville non reconnue"
              texte="La prédiction ignore l'effet de la ville."
            />
          ) : null}

          <LigneIndicateurs>
            <Indicateur libelle="Revenu du mois" valeur={dh(profil.salaire)} />
            <Indicateur libelle="Épargne typique" valeur={dh(c.montants_dh.epargne)} detail={`${pct(c.parts_pct.epargne)} du revenu`} />
            <Indicateur libelle="Probabilité de mois à risque" valeur={probabilite(c.probabilite_risque)} detail="Indicateur" />
          </LigneIndicateurs>

          <Carte titre="Répartition typique des profils comme le vôtre" sousTitre="Montant par mois et part du revenu, du plus grand au plus petit poste.">
            <BarresHorizontales
              barres={[...categories]
                .sort((a, b) => c.montants_dh[b] - c.montants_dh[a])
                .map((k) => ({
                  cle: k,
                  libelle: libelleCategorie(k),
                  valeur: c.montants_dh[k],
                  texte: `${dh(c.montants_dh[k])} · ${pct(c.parts_pct[k])}`,
                }))}
            />
            <Texte secondaire>
              {'\n'}Total : {dh(categories.reduce((t, k) => t + c.montants_dh[k], 0))} pour un revenu de {dh(profil.salaire)} (écart dû aux arrondis).
            </Texte>
            <Texte secondaire>
              Logement, transport et école sont les postes les moins bien prédits : le modèle ne sait pas si vous êtes locataire, si vous
              avez une voiture, ni si vos enfants sont dans le privé.
            </Texte>
          </Carte>
        </>
      ) : null}
    </Ecran>
  );
}
