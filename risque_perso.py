"""Risque d'épargne personnalisé : le profil, plus un mois de dépenses réellement observé.

Le modèle de risque du notebook 03 ne voit que le profil et le mois : il donne le risque
« des personnes qui vous ressemblent ». Celui-ci voit aussi la répartition réelle d'un autre
mois de la même personne (mois de référence) : il apprend comment l'épargne d'une personne
évolue d'un mois à l'autre (Ramadan, Aïd, rentrée…).

Données d'apprentissage : paires (mois de référence, mois cible) prises chez la même
personne, jamais entre deux personnes. Le découpage par personne de preparation.py reste
valable : une personne du test n'apparaît dans aucune paire d'apprentissage.

Deux formulations sont comparées dans le notebook 05 :
- classification directe (le mois cible est-il à risque ?) ;
- variation d'épargne (RisqueParVariation) : un régresseur prédit l'écart d'épargne entre le
  mois cible et le mois de référence, puis le risque est la probabilité que
  « épargne de référence + écart prédit + erreur » passe sous le seuil. Cette forme reste
  logique hors des valeurs vues (une épargne de 70 % ne peut pas redevenir un risque élevé).

Utilisé par le notebook 05 (entraînement) et par l'API (chargement du modèle).
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, ClassifierMixin, TransformerMixin, clone
from sklearn.model_selection import GroupKFold, cross_val_predict

import preparation as P

COLS_REF = [f"ref_{c}" for c in P.CIBLES_REG]
ENTREES_PERSO = P.ENTREES_BRUTES + ["mois_ref"] + COLS_REF


def paires(df: pd.DataFrame, mois_ref=None) -> pd.DataFrame:
    """Toutes les paires (mois de référence, mois cible) d'une même personne, mois différents.

    mois_ref : liste facultative des mois autorisés comme référence (ex. [11] pour le
    formulaire, où le mois normal est novembre).
    """
    ref = df[["user_id", "mois_num"] + P.CIBLES_REG].rename(
        columns={"mois_num": "mois_ref", **{c: f"ref_{c}" for c in P.CIBLES_REG}})
    m = df.merge(ref, on="user_id")
    m = m[m.mois_num != m.mois_ref]
    if mois_ref is not None:
        m = m[m.mois_ref.isin(mois_ref)]
    return m.reset_index(drop=True)


def calendrier(mois: pd.Series, prefixe: str) -> pd.DataFrame:
    """Indicateurs de calendrier 2026 d'un mois (mêmes définitions que preparation.py)."""
    m = mois.astype(int)
    return pd.DataFrame({
        f"{prefixe}jours_ramadan": m.map(P.JOURS_RAMADAN).fillna(0).astype(float),
        f"{prefixe}aid_fitr": (m == 3).astype(int),
        f"{prefixe}aid_adha": (m == 5).astype(int),
        f"{prefixe}rentree": (m == 9).astype(int),
        f"{prefixe}ete": m.isin([7, 8]).astype(int),
    }, index=mois.index)


class EntreesPerso(TransformerMixin, BaseEstimator):
    """Entrées du modèle personnalisé.

    - profil et mois cible : même prétraitement que le modèle du notebook 03 ;
    - mois de référence : son calendrier, ses 9 parts réelles et l'écart d'épargne au seuil.
    """

    def __init__(self, normaliser: bool = False):
        self.normaliser = normaliser

    def fit(self, X, y=None):
        X = pd.DataFrame(X)
        self.prep_ = P.preprocesseur(self.normaliser).fit(X[P.ENTREES_BRUTES])
        ref = self._ref(X)
        self.moy_, self.ecart_ = ref.mean(), ref.std().replace(0, 1)
        return self

    def _ref(self, X):
        ref = X[COLS_REF].astype(float).copy()
        ref["ref_marge_seuil"] = ref["ref_pct_epargne"] - P.SEUIL_RISQUE
        return pd.concat([ref, calendrier(X["mois_ref"], "ref_")], axis=1)

    def transform(self, X):
        X = pd.DataFrame(X)
        base = self.prep_.transform(X[P.ENTREES_BRUTES])
        ref = self._ref(X)
        if self.normaliser:
            ref = (ref - self.moy_) / self.ecart_
        return pd.concat([base.reset_index(drop=True), ref.reset_index(drop=True)], axis=1)


class RisqueParVariation(ClassifierMixin, BaseEstimator):
    """Risque par la variation d'épargne : P(épargne de référence + écart prédit + erreur < seuil).

    fit(X, epargne_cible, groups) : epargne_cible = part d'épargne du mois cible (en %).
    Les erreurs du régresseur sont estimées hors échantillon (validation croisée groupée par
    personne), puis résumées par 999 quantiles : la probabilité de risque en découle.
    """

    def __init__(self, regresseur=None, n_plis: int = 5):
        self.regresseur = regresseur
        self.n_plis = n_plis

    def fit(self, X, epargne_cible, groups=None):
        X = pd.DataFrame(X)
        ecart = np.asarray(epargne_cible, dtype=float) - X["ref_pct_epargne"].to_numpy(float)
        hors_echantillon = cross_val_predict(clone(self.regresseur), X, ecart, groups=groups,
                                             cv=GroupKFold(n_splits=self.n_plis), n_jobs=-1)
        self.erreurs_ = np.quantile(ecart - hors_echantillon, np.linspace(0.0005, 0.9995, 999))
        self.regresseur_ = clone(self.regresseur).fit(X, ecart)
        self.classes_ = np.array([0, 1])
        return self

    def epargne_prevue(self, X):
        X = pd.DataFrame(X)
        return X["ref_pct_epargne"].to_numpy(float) + self.regresseur_.predict(X)

    def predict_proba(self, X):
        niveau = self.epargne_prevue(X)
        p = np.searchsorted(self.erreurs_, P.SEUIL_RISQUE - niveau) / len(self.erreurs_)
        return np.column_stack([1 - p, p])

    def predict(self, X):
        return (self.predict_proba(X)[:, 1] >= 0.5).astype(int)


def probabilites_par_mois(modele, profil: dict, mois_saisis: dict[int, dict[str, float]],
                          mois_cibles) -> dict[int, float]:
    """Probabilité de risque de chaque mois cible, moyenne sur tous les mois saisis.

    profil : salaire, profil, enfants, ville, loge_famille ;
    mois_saisis : {mois: {pct_alimentation: …, …, pct_epargne: …}} (parts réelles en %).
    """
    lignes = [profil | {"mois_num": int(c), "mois_ref": int(r)} | {f"ref_{k}": v for k, v in parts.items()}
              for c in mois_cibles for r, parts in mois_saisis.items() if r != c]
    if not lignes:
        return {}
    X = pd.DataFrame(lignes)
    X["proba"] = modele.predict_proba(X[ENTREES_PERSO])[:, 1]
    return {int(m): float(p) for m, p in X.groupby("mois_num")["proba"].mean().items()}
