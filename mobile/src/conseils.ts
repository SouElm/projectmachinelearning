/**
 * Recommandations construites uniquement à partir des sorties des modèles (via l'API) :
 * - estimations : répartition (SVR), probabilité de risque (forêt aléatoire), profil K-Means estimé ;
 * - risque d'après les dépenses saisies (modèle du notebook 05), prioritaire sur le risque « profil seul » ;
 * - réel : analyse des dépenses saisies (épargne réelle, écarts au typique, profil K-Means selon les dépenses).
 * Aucun conseil générique inventé : chaque texte cite les chiffres d'où il vient.
 * Ce module n'importe rien de React Native : il se teste sous Node.
 */
import type { Categorie, ReponseAnalyse, ReponseAnnee, ReponsePredire, ReponseRisquePerso } from './api/types';
import { dh, pct, pctSimple, probabilite } from './format';
import { libelleCategorie, nomMois } from './libelles';

/** D'où vient l'information : saisies de l'utilisateur, modèle, ou les deux comparés. */
export type Source = 'reel' | 'estimation' | 'comparaison';

export type Recommandation = {
  id: string;
  type: 'danger' | 'alerte' | 'succes' | 'info';
  source: Source;
  titre: string;
  texte: string;
  /** Écran où voir le détail. */
  ecran?: '/depenses' | '/prediction' | '/risque' | '/groupe';
};

const SEUIL_ALERTE = 0.5;
/** Écart minimal (DH et relatif) pour signaler un poste au-dessus de la répartition typique. */
const ECART_MIN_DH = 100;
const ECART_MIN_RELATIF = 0.2;
/**
 * Postes les moins bien prédits (HANDOFF §6) : le modèle ne sait pas si la personne est locataire,
 * si elle a une voiture, ni si ses enfants sont dans le privé. On ne recommande donc pas de les réduire.
 */
export const POSTES_PEU_FIABLES: readonly string[] = ['logement', 'transport', 'ecole'];

function listeMois(mois: number[]): string {
  const noms = mois.map((m) => nomMois(m).toLowerCase());
  return noms.length <= 1 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`;
}

export function construireRecommandations({
  conseil,
  annee,
  analyse,
  seuil,
  perso = null,
}: {
  conseil: ReponsePredire;
  annee: ReponseAnnee | null;
  analyse: ReponseAnalyse | null;
  seuil: number;
  /** Risque d'après les dépenses saisies (/risque_personnalise), si au moins un mois est saisi. */
  perso?: ReponseRisquePerso | null;
}): Recommandation[] {
  const r: Recommandation[] = [];
  const nom = nomMois(conseil.mois).toLowerCase();

  // ---- 1. Constat réel (dépenses saisies)
  if (analyse) {
    if (analyse.depassement_salaire) {
      r.push({
        id: 'reel-depassement',
        type: 'danger',
        source: 'reel',
        titre: 'Vos dépenses réelles dépassent votre revenu',
        texte: `Total de ${dh(analyse.total_depenses_dh)} en ${nom} : aucune épargne ce mois-ci.`,
        ecran: '/depenses',
      });
    } else if (analyse.mois_a_risque_reel) {
      r.push({
        id: 'reel-risque',
        type: 'alerte',
        source: 'reel',
        titre: `Épargne réelle sous ${pctSimple(seuil)} du revenu`,
        texte: `Vous avez épargné ${dh(analyse.epargne_reelle_dh)} (${pct(analyse.epargne_reelle_pct)}) en ${nom}.`,
        ecran: '/depenses',
      });
    } else {
      r.push({
        id: 'reel-ok',
        type: 'succes',
        source: 'reel',
        titre: `Épargne réelle de ${pct(analyse.epargne_reelle_pct)} du revenu`,
        texte: `${dh(analyse.epargne_reelle_dh)} épargnés en ${nom}, au-dessus du seuil de ${pctSimple(seuil)}.`,
        ecran: '/depenses',
      });
    }

    // Postes nettement au-dessus de la répartition typique estimée par le modèle (postes bien prédits seulement).
    const ecarts = analyse.detail
      .filter(
        (l) =>
          l.categorie !== 'epargne' &&
          !POSTES_PEU_FIABLES.includes(l.categorie) &&
          l.ecart_dh >= ECART_MIN_DH &&
          l.reel_dh > l.conseille_dh * (1 + ECART_MIN_RELATIF),
      )
      .sort((a, b) => b.ecart_dh - a.ecart_dh)
      .slice(0, 3);
    if (ecarts.length) {
      r.push({
        id: 'comparaison-postes',
        type: 'alerte',
        source: 'comparaison',
        titre: ecarts.length > 1 ? 'Postes au-dessus de la répartition typique' : 'Poste au-dessus de la répartition typique',
        texte:
          ecarts.map((l) => `• ${l.libelle} : ${dh(l.reel_dh)} réels contre ${dh(l.conseille_dh)} estimés (${dh(l.ecart_dh, { signe: true })})`).join('\n') +
          (ecarts.length > 1
            ? "\nCe sont les postes où un ajustement libérerait le plus d'épargne."
            : "\nC'est le poste où un ajustement libérerait le plus d'épargne."),
        ecran: '/prediction',
      });
    }

    // Épargne réelle comparée à l'épargne typique estimée pour ce mois.
    const epargne = analyse.detail.find((l) => l.categorie === 'epargne');
    if (epargne && epargne.reel_dh < epargne.conseille_dh) {
      r.push({
        id: 'comparaison-epargne',
        type: 'info',
        source: 'comparaison',
        titre: "Écart à l'épargne typique",
        texte: `Les profils comme le vôtre épargnent environ ${dh(epargne.conseille_dh)} en ${nom} (estimation). Il vous manque ${dh(epargne.conseille_dh - epargne.reel_dh)} pour l'atteindre.`,
        ecran: '/prediction',
      });
    }

    const g = analyse.groupe_selon_depenses;
    r.push({
      id: 'reel-groupe',
      type: g.taux_mois_a_risque >= 0.3 ? 'alerte' : 'info',
      source: 'reel',
      titre: `Votre budget ressemble au profil « ${g.nom} »`,
      texte: `D'après vos dépenses réelles (K-Means). Dans ce profil, ${Math.round(g.taux_mois_a_risque * 100)} % des mois ont une épargne sous ${pctSimple(seuil)}.`,
      ecran: '/groupe',
    });
  } else {
    r.push({
      id: 'saisir',
      type: 'info',
      source: 'reel',
      titre: `Aucune dépense réelle enregistrée pour ${nom}`,
      texte: 'Saisissez vos dépenses du mois : les conseils compareront vos chiffres aux estimations du modèle.',
      ecran: '/depenses',
    });
  }

  // ---- 2. Risque du mois
  // Mois saisi : le constat réel (section 1) fait foi, pas d'estimation du risque.
  // Sinon : risque d'après les dépenses saisies s'il existe, à défaut celui des profils comme le vôtre.
  const persoMois = perso?.mois.find((m) => m.mois === conseil.mois && m.source === 'estimation');
  const depuis = perso ? listeMois(perso.mois_saisis) : '';
  if (analyse) {
    // rien : voir « Épargne réelle » plus haut
  } else if (persoMois && persoMois.probabilite_risque !== null) {
    r.push({
      id: persoMois.a_risque ? 'perso-risque' : 'perso-sans-risque',
      type: persoMois.a_risque ? 'alerte' : 'succes',
      source: 'estimation',
      titre: `Risque d'après vos dépenses : ${probabilite(persoMois.probabilite_risque)} en ${nom}`,
      texte: persoMois.a_risque
        ? `D'après vos dépenses réelles de ${depuis}, votre épargne risque de passer sous ${pctSimple(seuil)} du revenu ce mois-ci. Anticipez les grosses dépenses.`
        : `D'après vos dépenses réelles de ${depuis}, votre épargne devrait rester au-dessus de ${pctSimple(seuil)} du revenu ce mois-ci.`,
      ecran: '/risque',
    });
  } else if (conseil.alerte_epargne) {
    r.push({
      id: 'estimation-risque',
      type: 'alerte',
      source: 'estimation',
      titre: `Risque d'épargne estimé à ${probabilite(conseil.probabilite_risque)} en ${nom}`,
      texte: `Pour les profils comme le vôtre, l'épargne passe probablement sous ${pctSimple(seuil)} du revenu ce mois-ci. Épargne typique estimée : ${dh(conseil.montants_dh.epargne)} (${pct(conseil.parts_pct.epargne)}). Saisissez vos dépenses pour un risque calculé d'après vous.`,
      ecran: '/risque',
    });
  } else {
    r.push({
      id: 'estimation-sans-risque',
      type: 'succes',
      source: 'estimation',
      titre: `Risque d'épargne estimé à ${probabilite(conseil.probabilite_risque)} en ${nom}`,
      texte: `Sous le seuil d'alerte de 50 % pour les profils comme le vôtre. Épargne typique estimée : ${dh(conseil.montants_dh.epargne)} (${pct(conseil.parts_pct.epargne)}).`,
      ecran: '/risque',
    });
  }

  // Événement du mois : le poste qui augmente le plus par rapport à la moyenne estimée de l'année.
  if (conseil.evenement && annee) {
    const categories = Object.keys(conseil.montants_dh) as Categorie[];
    const moyenne = (c: Categorie) => annee.mois.reduce((t, m) => t + m.montants_dh[c], 0) / annee.mois.length;
    const hausse = categories
      .filter((c) => c !== 'epargne')
      .map((c) => ({ c, delta: conseil.montants_dh[c] - moyenne(c) }))
      .sort((a, b) => b.delta - a.delta)[0];
    if (hausse && hausse.delta >= ECART_MIN_DH) {
      r.push({
        id: 'estimation-evenement',
        type: 'info',
        source: 'estimation',
        titre: `${nomMois(conseil.mois)} : ${conseil.evenement}`,
        texte: `Poste « ${libelleCategorie(hausse.c)} » estimé à ${dh(conseil.montants_dh[hausse.c])}, soit ${dh(hausse.delta, { signe: true })} par rapport à votre moyenne estimée sur l'année. Prévoyez ce montant.`,
        ecran: '/prediction',
      });
    }
  }

  // Autres mois de l'année à risque : d'après les dépenses saisies si possible, sinon d'après le profil.
  if (perso) {
    const autres = perso.mois.filter((m) => m.mois !== conseil.mois && m.source === 'estimation' && m.a_risque);
    r.push({
      id: 'perso-autres-mois',
      type: autres.length ? 'info' : 'succes',
      source: 'estimation',
      titre: autres.length
        ? `${autres.length} autre${autres.length > 1 ? 's' : ''} mois à risque d'après vos dépenses`
        : "Aucun autre mois à risque d'après vos dépenses",
      texte: autres.length
        ? autres.map((m) => `${nomMois(m.mois)} (${probabilite(m.probabilite_risque ?? 0)})`).join(', ') + `. Estimé à partir de vos dépenses réelles de ${depuis}.`
        : `Estimé à partir de vos dépenses réelles de ${depuis} : l'épargne devrait rester au-dessus de ${pctSimple(seuil)} les mois non saisis.`,
      ecran: '/risque',
    });
  } else if (annee) {
    const autres = annee.mois.filter((m) => m.mois !== conseil.mois && m.probabilite_risque >= SEUIL_ALERTE);
    if (autres.length) {
      const sansAlerte = annee.mois.filter((m) => m.probabilite_risque < SEUIL_ALERTE);
      r.push({
        id: 'estimation-autres-mois',
        type: 'info',
        source: 'estimation',
        titre: `${autres.length} autre${autres.length > 1 ? 's' : ''} mois à risque pour les profils comme le vôtre`,
        texte:
          autres.length <= 4
            ? autres.map((m) => `${nomMois(m.mois)} (${probabilite(m.probabilite_risque)})`).join(', ') + '.'
            : sansAlerte.length
              ? `${sansAlerte.length > 1 ? 'Seuls' : 'Seul'} ${sansAlerte.map((m) => nomMois(m.mois).toLowerCase()).join(', ')} ${sansAlerte.length > 1 ? 'restent' : 'reste'} sous le seuil d'alerte. Saisissez vos dépenses pour un risque calculé d'après vous.`
              : "Aucun mois n'est sous le seuil d'alerte pour les profils comme le vôtre. Saisissez vos dépenses pour un risque calculé d'après vous.",
        ecran: '/risque',
      });
    }
  }

  return r;
}
