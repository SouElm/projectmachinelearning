"""Logique métier partagée par l'API et l'application Streamlit.

Modèles utilisés (dossier modeles/, produits par les notebooks 03 et 04) :
- modele_repartition.joblib : SVR, prédit les 9 parts du salaire (somme = 100 %) ;
- modele_risque.joblib      : forêt aléatoire, probabilité que le mois soit à risque ;
- modele_profils.joblib     : K-Means (bonus), profil de comportement budgétaire ;
- modele_risque_perso.joblib : risque d'après les dépenses saisies (notebook 05).
Chaque modèle contient son prétraitement : on lui passe directement les saisies.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

import preparation as P  # nécessaire au chargement des modèles
import risque_perso as RP  # nécessaire au chargement du modèle de risque personnalisé

DOSSIER_MODELES = Path(__file__).resolve().parent / "modeles"

CATEGORIES = ["alimentation", "logement", "transport", "ecole", "sante",
              "communication", "shopping", "epargne", "autres"]
DEPENSES = [c for c in CATEGORIES if c != "epargne"]
LIBELLES = {"alimentation": "Alimentation", "logement": "Logement", "transport": "Transport",
            "ecole": "École et formation", "sante": "Santé", "communication": "Communication",
            "shopping": "Shopping", "epargne": "Épargne", "autres": "Autres"}
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
        "septembre", "octobre", "novembre", "décembre"]
VILLES = list(P.VILLES)
SEUIL_RISQUE_PCT = P.SEUIL_RISQUE
EVENEMENTS_2026 = {2: "Début du Ramadan (19 février)", 3: "Fin du Ramadan et Aïd al-Fitr (21 mars)",
                   5: "Aïd al-Adha (27 mai)", 7: "Été (vacances)", 8: "Été (vacances)", 9: "Rentrée scolaire"}


@lru_cache(maxsize=1)
def modeles():
    """Charge les modèles une seule fois."""
    rep = joblib.load(DOSSIER_MODELES / "modele_repartition.joblib")
    risque = joblib.load(DOSSIER_MODELES / "modele_risque.joblib")
    profils = joblib.load(DOSSIER_MODELES / "modele_profils.joblib")
    meta = json.loads((DOSSIER_MODELES / "metadata.json").read_text(encoding="utf-8"))
    fiches = json.loads((DOSSIER_MODELES / "profils.json").read_text(encoding="utf-8"))
    return rep, risque, profils, meta, fiches


# Plage de revenus bien couverte à l'apprentissage (≈ 90 % des personnes de chaque
# situation statut × logement) : au-delà, le modèle extrapole et sort des parts absurdes
# (ex. alimentation à 0 % pour un salarié logé par sa famille à 60 000 DH, situation
# vue chez 1 seule personne). Le revenu passé au modèle est ramené dans la plage ;
# les montants en DH restent calculés sur le vrai revenu.
SALAIRE_APPRIS = {("etudiant", False): (600.0, 6000.0), ("etudiant", True): (600.0, 6000.0),
                  ("salarie", False): (1000.0, 40000.0), ("salarie", True): (1000.0, 12000.0)}
# À incrémenter à chaque changement des règles ci-dessous (fait recalculer les analyses gardées).
VERSION_REGLES = 1
MOIS_SANS_ECOLE = (7, 8)
PLANCHER_ALIMENTATION_PCT = 5.0


@lru_cache(maxsize=1)
def modele_risque_perso():
    """Risque personnalisé (notebook 05), chargé à la première demande."""
    return joblib.load(DOSSIER_MODELES / "modele_risque_perso.joblib")


def _entrees(salaire, profil, enfants, ville, loge_famille, mois_liste):
    bas, haut = SALAIRE_APPRIS.get((profil, bool(loge_famille)), (0.0, float("inf")))
    salaire = min(max(float(salaire), bas), haut)
    return pd.DataFrame([{"salaire": salaire, "profil": profil, "enfants": int(enfants),
                          "ville": ville, "loge_famille": int(bool(loge_famille)), "mois_num": int(m)}
                         for m in mois_liste])


def _groupe(parts_pct: np.ndarray, source: str) -> dict:
    """Profil K-Means le plus proche d'un vecteur de 9 parts (en %)."""
    _, _, km, _, fiches = modeles()
    X = pd.DataFrame([parts_pct], columns=P.CIBLES_REG)
    num = str(int(km.predict(X)[0]))
    f = fiches["groupes"][num]
    return {"id": int(num), "nom": f["nom"], "description": f["description"],
            "taux_mois_a_risque": f["taux_mois_a_risque"], "parts_moyennes_pct": f["parts_moyennes_pct"],
            "source": source}


def _coherence(parts: np.ndarray, loge_famille: bool, mois_liste) -> np.ndarray:
    """Règles issues des données d'apprentissage, que le modèle ne garantit pas seul.

    - logé par la famille : pas de loyer ni de charges (0 % dans les données simulées) ;
    - juillet et août : pas de frais scolaires (vacances) ;
    - alimentation au moins 5 % du revenu (moins de 1 % des mois appris sont en dessous).
    La part retirée est redistribuée proportionnellement aux autres postes (somme = 100 %).
    """
    parts = np.clip(np.array(parts, dtype=float), 0, None)
    i_log, i_ecole, i_alim = (CATEGORIES.index(c) for c in ("logement", "ecole", "alimentation"))
    for k, m in enumerate(mois_liste):
        if loge_famille:
            parts[k, i_log] = 0.0
        if m in MOIS_SANS_ECOLE:
            parts[k, i_ecole] = 0.0
        parts[k] *= 100.0 / parts[k].sum()
        if parts[k, i_alim] < PLANCHER_ALIMENTATION_PCT:
            autres = np.arange(len(CATEGORIES)) != i_alim
            parts[k, autres] *= (100.0 - PLANCHER_ALIMENTATION_PCT) / parts[k, autres].sum()
            parts[k, i_alim] = PLANCHER_ALIMENTATION_PCT
    return parts


def _arrondi_total(valeurs: np.ndarray, total: float, pas: float) -> list[float]:
    """Arrondit au pas voulu en gardant la somme exacte (méthode du plus grand reste)."""
    brut = np.asarray(valeurs, dtype=float) / pas
    bas = np.floor(brut)
    manque = int(round(total / pas - bas.sum()))
    for j in np.argsort(-(brut - bas))[:max(manque, 0)]:
        bas[j] += 1
    return [round(float(v) * pas, 1) for v in bas]


def _sortie_mois(salaire, m, parts, proba):
    pct = _arrondi_total(parts, 100.0, 0.1)
    dh = _arrondi_total(np.asarray(parts) * salaire / 100, round(salaire), 1)
    p = {c: pct[j] for j, c in enumerate(CATEGORIES)}
    return {"mois": m, "nom_mois": MOIS[m - 1], "evenement": EVENEMENTS_2026.get(m),
            "parts_pct": p, "montants_dh": {c: int(dh[j]) for j, c in enumerate(CATEGORIES)},
            "probabilite_risque": round(float(proba), 3), "alerte_epargne": bool(proba >= 0.5)}


def predire_annee(salaire, profil, enfants, ville, loge_famille) -> dict:
    """Répartition typique et risque pour les 12 mois de 2026, plus le profil K-Means."""
    rep, risque, *_ = modeles()
    X = _entrees(salaire, profil, enfants, ville, loge_famille, range(1, 13))
    parts = _coherence(rep.predict(X), loge_famille, range(1, 13))
    proba = risque.predict_proba(X)[:, 1]
    return {"ville_reconnue": ville in VILLES,
            "groupe": _groupe(parts.mean(axis=0), "parts annuelles prédites"),
            "mois": [_sortie_mois(salaire, m, parts[m - 1], proba[m - 1]) for m in range(1, 13)]}


def predire(salaire, profil, enfants, ville, loge_famille, mois: int) -> dict:
    """Répartition typique et risque pour un mois, plus le profil K-Means."""
    annee = predire_annee(salaire, profil, enfants, ville, loge_famille)
    return annee["mois"][mois - 1] | {"ville_reconnue": annee["ville_reconnue"], "groupe": annee["groupe"]}


def _reel(salaire, depenses_dh: dict) -> tuple[float, float, dict, dict]:
    """Total, épargne, montants et parts réels d'un mois (parts sur max(revenu, dépenses))."""
    dep = {c: max(0.0, float(depenses_dh.get(c, 0) or 0)) for c in DEPENSES}
    total = sum(dep.values())
    epargne = max(0.0, salaire - total)
    base = max(salaire, total)
    reel_dh = dep | {"epargne": epargne}
    return total, epargne, reel_dh, {c: round(100 * reel_dh[c] / base, 1) for c in CATEGORIES}


def risque_personnalise(salaire, profil, enfants, ville, loge_famille,
                        mois_saisis: dict[int, dict[str, float]]) -> dict:
    """Risque des 12 mois d'après les dépenses saisies.

    - mois saisi : réel (épargne réelle < seuil), aucun modèle ;
    - autre mois : modèle du notebook 05, avec chaque mois saisi comme référence ;
      probabilité et épargne prévue = moyennes sur les mois de référence.
    """
    modele = modele_risque_perso()
    reels = {int(m): _reel(salaire, dep) for m, dep in mois_saisis.items()}
    cibles = [m for m in range(1, 13) if m not in reels]
    estimations: dict[int, tuple[float, float]] = {}
    if cibles and reels:
        base = _entrees(salaire, profil, enfants, ville, loge_famille, [1]).iloc[0].drop("mois_num").to_dict()
        X = pd.DataFrame([base | {"mois_num": c, "mois_ref": r} | {f"ref_pct_{k}": v for k, v in pct.items()}
                          for c in cibles for r, (*_, pct) in reels.items()])
        X["proba"] = modele.predict_proba(X[RP.ENTREES_PERSO])[:, 1]
        X["epargne"] = np.clip(modele.epargne_prevue(X[RP.ENTREES_PERSO]), 0, 100)
        estimations = {int(m): (g.proba.mean(), g.epargne.mean()) for m, g in X.groupby("mois_num")}
    mois = []
    for m in range(1, 13):
        ligne = {"mois": m, "nom_mois": MOIS[m - 1], "evenement": EVENEMENTS_2026.get(m)}
        if m in reels:
            pct = reels[m][3]
            ligne |= {"source": "reel", "epargne_pct": pct["epargne"], "probabilite_risque": None,
                      "a_risque": pct["epargne"] < SEUIL_RISQUE_PCT}
        else:
            proba, ep = estimations[m]
            ligne |= {"source": "estimation", "epargne_pct": round(float(ep), 1),
                      "probabilite_risque": round(float(proba), 3), "a_risque": bool(proba >= 0.5)}
        mois.append(ligne)
    return {"mois_saisis": sorted(reels), "mois": mois}


def analyser(salaire, profil, enfants, ville, loge_famille, mois: int,
             depenses_dh: dict[str, float], budgets_dh: dict[str, float] | None = None) -> dict:
    """Compare les dépenses réelles du mois à la répartition conseillée (et aux budgets fixés).

    Épargne réelle = salaire - total des dépenses. Si les dépenses dépassent le salaire,
    l'épargne vaut 0 et les parts sont calculées sur le total des dépenses (même règle
    que pour le formulaire et la dataset).
    """
    conseil = predire(salaire, profil, enfants, ville, loge_famille, mois)
    total, epargne, reel_dh, reel_pct = _reel(salaire, depenses_dh)
    lignes = []
    for c in CATEGORIES:
        ligne = {"categorie": c, "libelle": LIBELLES[c], "reel_dh": round(reel_dh[c]),
                 "conseille_dh": conseil["montants_dh"][c], "ecart_dh": round(reel_dh[c] - conseil["montants_dh"][c]),
                 "reel_pct": reel_pct[c], "conseille_pct": conseil["parts_pct"][c]}
        if budgets_dh and c in budgets_dh and budgets_dh[c] is not None:
            b = float(budgets_dh[c])
            ligne["budget_dh"] = round(b)
            ligne["budget_depasse"] = bool(c != "epargne" and reel_dh[c] > b)
            if c == "epargne":
                ligne["objectif_epargne_atteint"] = bool(epargne >= b)
        lignes.append(ligne)
    return {"mois": mois, "nom_mois": MOIS[mois - 1], "evenement": conseil["evenement"],
            "total_depenses_dh": round(total), "epargne_reelle_dh": round(epargne),
            "epargne_reelle_pct": reel_pct["epargne"], "depassement_salaire": total > salaire,
            "mois_a_risque_reel": reel_pct["epargne"] < SEUIL_RISQUE_PCT,
            "probabilite_risque_prevue": conseil["probabilite_risque"],
            "groupe_selon_depenses": _groupe(np.array([reel_pct[c] for c in CATEGORIES]), "dépenses réelles saisies"),
            "groupe_selon_profil": conseil["groupe"], "detail": lignes}
