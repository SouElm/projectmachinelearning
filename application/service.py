"""Logique métier partagée par l'API et l'application Streamlit.

Modèles utilisés (dossier modeles/, produits par les notebooks 03 et 04) :
- modele_repartition.joblib : SVR, prédit les 9 parts du salaire (somme = 100 %) ;
- modele_risque.joblib      : forêt aléatoire, probabilité que le mois soit à risque ;
- modele_profils.joblib     : K-Means (bonus), profil de comportement budgétaire.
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

DOSSIER_MODELES = Path(__file__).resolve().parent / "modeles"

CATEGORIES = ["alimentation", "logement", "transport", "ecole", "sante",
              "communication", "shopping", "epargne", "autres"]
DEPENSES = [c for c in CATEGORIES if c != "epargne"]
LIBELLES = {"alimentation": "Alimentation", "logement": "Logement", "transport": "Transport",
            "ecole": "École", "sante": "Santé", "communication": "Communication",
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


def _entrees(salaire, profil, enfants, ville, loge_famille, mois_liste):
    return pd.DataFrame([{"salaire": float(salaire), "profil": profil, "enfants": int(enfants),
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


def _sortie_mois(salaire, m, parts, proba):
    p = {c: round(float(parts[j]), 1) for j, c in enumerate(CATEGORIES)}
    return {"mois": m, "nom_mois": MOIS[m - 1], "evenement": EVENEMENTS_2026.get(m),
            "parts_pct": p, "montants_dh": {c: round(salaire * v / 100) for c, v in p.items()},
            "probabilite_risque": round(float(proba), 3), "alerte_epargne": bool(proba >= 0.5)}


def predire_annee(salaire, profil, enfants, ville, loge_famille) -> dict:
    """Répartition typique et risque pour les 12 mois de 2026, plus le profil K-Means."""
    rep, risque, *_ = modeles()
    X = _entrees(salaire, profil, enfants, ville, loge_famille, range(1, 13))
    parts, proba = rep.predict(X), risque.predict_proba(X)[:, 1]
    return {"ville_reconnue": ville in VILLES,
            "groupe": _groupe(parts.mean(axis=0), "parts annuelles prédites"),
            "mois": [_sortie_mois(salaire, m, parts[m - 1], proba[m - 1]) for m in range(1, 13)]}


def predire(salaire, profil, enfants, ville, loge_famille, mois: int) -> dict:
    """Répartition typique et risque pour un mois, plus le profil K-Means."""
    annee = predire_annee(salaire, profil, enfants, ville, loge_famille)
    return annee["mois"][mois - 1] | {"ville_reconnue": annee["ville_reconnue"], "groupe": annee["groupe"]}


def analyser(salaire, profil, enfants, ville, loge_famille, mois: int,
             depenses_dh: dict[str, float], budgets_dh: dict[str, float] | None = None) -> dict:
    """Compare les dépenses réelles du mois à la répartition conseillée (et aux budgets fixés).

    Épargne réelle = salaire - total des dépenses. Si les dépenses dépassent le salaire,
    l'épargne vaut 0 et les parts sont calculées sur le total des dépenses (même règle
    que pour le formulaire et la dataset).
    """
    conseil = predire(salaire, profil, enfants, ville, loge_famille, mois)
    dep = {c: max(0.0, float(depenses_dh.get(c, 0) or 0)) for c in DEPENSES}
    total = sum(dep.values())
    epargne = max(0.0, salaire - total)
    base = max(salaire, total)
    reel_dh = dep | {"epargne": epargne}
    reel_pct = {c: round(100 * reel_dh[c] / base, 1) for c in CATEGORIES}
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
