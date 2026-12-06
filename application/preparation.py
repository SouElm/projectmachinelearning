"""Préparation des données : découpage sans fuite et pipelines scikit-learn.

Ce module est utilisé par le notebook de préparation, par l'entraînement des modèles
et plus tard par l'API : la même transformation s'applique partout.

Entrées attendues de l'utilisateur (application) : salaire, profil, enfants, ville,
loge_famille et mois_num. Les indicateurs de calendrier (Ramadan, Aïd, rentrée, été)
sont recalculés à partir du mois, ce qui évite toute incohérence de saisie.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

RANDOM_STATE = 42
SEUIL_RISQUE = 5.0

CATS = ["alimentation", "logement", "transport", "ecole", "sante",
        "communication", "shopping", "epargne", "autres"]
CIBLES_REG = [f"pct_{c}" for c in CATS]
CIBLE_CLF = "risque_epargne"

# Colonnes brutes que l'application fournit
ENTREES_BRUTES = ["salaire", "profil", "enfants", "ville", "loge_famille", "mois_num"]
# Colonnes de la dataset jamais utilisées comme entrées
EXCLUES = ["user_id", "mois", "ramadan", "aid", "rentree", "ete"] + CIBLES_REG + [CIBLE_CLF]

VILLES = ["Agadir", "Autre", "Casablanca", "Fes", "Marrakech", "Meknes", "Oujda", "Rabat", "Tanger"]
PROFILS = ["etudiant", "salarie"]

# Calendrier 2026 : Ramadan du 19 février au 20 mars, Aïd al-Fitr le 21 mars,
# Aïd al-Adha le 27 mai, rentrée en septembre, été en juillet-août.
JOURS_RAMADAN = {2: 10, 3: 20}


# --------------------------------------------------------------------------- découpage
def separer_sources(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Sépare les personnes simulées (user_id < 1001) et les réponses réelles (>= 1001)."""
    reel = df.user_id >= 1001
    return df[~reel].copy(), df[reel].copy()


def decouper(df_sim: pd.DataFrame, part_test: float = 1 / 3, part_val: float = 0.10,
             random_state: int = RANDOM_STATE) -> dict[str, pd.DataFrame]:
    """Découpe les données simulées PAR PERSONNE : les 12 mois d'une personne restent ensemble.

    part_test est rapportée à toutes les personnes ; part_val aussi (elle est prise
    dans la partie apprentissage).
    """
    gss = GroupShuffleSplit(n_splits=1, test_size=part_test, random_state=random_state)
    idx_app, idx_test = next(gss.split(df_sim, groups=df_sim.user_id))
    app = df_sim.iloc[idx_app]
    val_rel = part_val / (1 - part_test)
    gss2 = GroupShuffleSplit(n_splits=1, test_size=val_rel, random_state=random_state)
    idx_train, idx_val = next(gss2.split(app, groups=app.user_id))
    return {"train": app.iloc[idx_train].copy(), "val": app.iloc[idx_val].copy(),
            "test": df_sim.iloc[idx_test].copy()}


def x_y(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.Series]:
    """Renvoie les entrées brutes, les 9 parts cibles et la cible de classification."""
    return df[ENTREES_BRUTES].copy(), df[CIBLES_REG].copy(), df[CIBLE_CLF].copy()


# --------------------------------------------------------------------- transformateurs
class BornesNumeriques(BaseEstimator, TransformerMixin):
    """Ramène salaire et enfants dans l'intervalle vu à l'apprentissage.

    Les valeurs extrêmes de la dataset sont réelles (EDA) : elles ne sont pas supprimées.
    Les bornes servent seulement à éviter qu'une saisie hors domaine dans l'application
    (ex. 500 000 DH, 9 enfants) produise une extrapolation absurde. Bornes apprises sur
    le train uniquement.
    """

    def __init__(self, colonnes=("salaire", "enfants")):
        self.colonnes = colonnes

    def fit(self, X, y=None):
        X = pd.DataFrame(X)
        self.feature_names_in_ = np.array(X.columns, dtype=object)
        self.min_ = X[list(self.colonnes)].min()
        self.max_ = X[list(self.colonnes)].max()
        return self

    def transform(self, X):
        X = pd.DataFrame(X).copy()
        for c in self.colonnes:
            X[c] = X[c].clip(self.min_[c], self.max_[c])
        return X

    def get_feature_names_out(self, input_features=None):
        return self.feature_names_in_


class VariablesDerivees(BaseEstimator, TransformerMixin):
    """Feature engineering justifié par l'analyse exploratoire.

    - log_salaire : le salaire est très asymétrique (skew ≈ 4) ; la loi d'Engel est
      linéaire en log du revenu.
    - log_revenu_par_uc : le même revenu ne laisse pas la même marge selon la taille du
      foyer (unités de consommation approchées : 1 + 0,3 x enfants).
    - est_salarie : profil binaire.
    - mois_sin, mois_cos : encodage cyclique (décembre est proche de janvier) pour les
      modèles fondés sur des distances.
    - jours_ramadan : 10 en février, 20 en mars 2026 (effet proportionnel aux jours).
    - aid_fitr, aid_adha : les deux Aïd ont des effets opposés (shopping en mars,
      mouton en mai) ; l'indicateur unique « aid » les mélangeait.
    - rentree, ete : septembre ; juillet-août.
    Aucune variable n'utilise les cibles : il n'y a pas de fuite possible.
    """

    SORTIES = ["log_salaire", "log_revenu_par_uc", "enfants", "est_salarie", "loge_famille",
               "mois_sin", "mois_cos", "jours_ramadan", "aid_fitr", "aid_adha", "rentree", "ete",
               "ville"]

    def fit(self, X, y=None):
        return self

    def transform(self, X):
        X = pd.DataFrame(X)
        m = X["mois_num"].astype(int)
        out = pd.DataFrame(index=X.index)
        out["log_salaire"] = np.log(X["salaire"].astype(float))
        out["log_revenu_par_uc"] = np.log(X["salaire"].astype(float) / (1 + 0.3 * X["enfants"]))
        out["enfants"] = X["enfants"].astype(float)
        out["est_salarie"] = (X["profil"] == "salarie").astype(int)
        out["loge_famille"] = X["loge_famille"].astype(int)
        out["mois_sin"] = np.sin(2 * np.pi * (m - 1) / 12)
        out["mois_cos"] = np.cos(2 * np.pi * (m - 1) / 12)
        out["jours_ramadan"] = m.map(JOURS_RAMADAN).fillna(0).astype(float)
        out["aid_fitr"] = (m == 3).astype(int)
        out["aid_adha"] = (m == 5).astype(int)
        out["rentree"] = (m == 9).astype(int)
        out["ete"] = m.isin([7, 8]).astype(int)
        out["ville"] = X["ville"].astype(str)
        return out[self.SORTIES]

    def get_feature_names_out(self, input_features=None):
        return np.array(self.SORTIES, dtype=object)


NUM_CONTINUES = ["log_salaire", "log_revenu_par_uc", "enfants", "jours_ramadan", "mois_sin", "mois_cos"]
BINAIRES = ["est_salarie", "loge_famille", "aid_fitr", "aid_adha", "rentree", "ete"]
CATEGORIELLES = ["ville"]


def preprocesseur(normaliser: bool, avec_ville: bool = True) -> Pipeline:
    """Pipeline complet entrées brutes -> matrice numérique.

    normaliser=True  : KNN, SVM, régressions linéaire/logistique (sensibles à l'échelle).
    normaliser=False : arbre de décision, forêt aléatoire (insensibles à l'échelle).
    Les imputeurs ne changent rien à la dataset actuelle (0 valeur manquante) ; ils
    protègent l'application contre un champ vide. Ils sont ajustés sur le train.
    """
    num_steps = [("imputer", SimpleImputer(strategy="median"))]
    if normaliser:
        num_steps.append(("scaler", StandardScaler()))
    transformers = [
        ("num", Pipeline(num_steps), NUM_CONTINUES),
        ("bin", SimpleImputer(strategy="most_frequent"), BINAIRES),
    ]
    if avec_ville:   # option utilisée seulement pour l'étude d'ablation
        transformers.append(("cat", Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(categories=[VILLES], handle_unknown="ignore",
                                     sparse_output=False)),
        ]), CATEGORIELLES))
    colonnes = ColumnTransformer(transformers=transformers, verbose_feature_names_out=False)
    return Pipeline([
        ("bornes", BornesNumeriques()),
        ("derivees", VariablesDerivees()),
        ("colonnes", colonnes),
    ]).set_output(transform="pandas")


# Correspondance algorithme -> besoin de normalisation (cahier des charges)
ALGORITHMES = {
    "KNN": True,
    "SVM (SVR / SVC)": True,
    "Régression linéaire / logistique": True,
    "Arbre de décision": False,
    "Forêt aléatoire": False,
}


def renormaliser_parts(pred: np.ndarray) -> np.ndarray:
    """Après prédiction : parts négatives mises à 0 puis somme ramenée à 100 %."""
    pred = np.clip(np.asarray(pred, dtype=float), 0, None)
    somme = pred.sum(axis=1, keepdims=True)
    somme[somme == 0] = 1
    return pred / somme * 100


# ------------------------------------------------------------------ modélisation
from sklearn.base import RegressorMixin, clone  # noqa: E402


class RegresseurParts(BaseEstimator, RegressorMixin):
    """Enveloppe un régresseur multi-sorties et renvoie des parts valides (>= 0, somme = 100).

    Placée dans la pipeline, elle permet à GridSearchCV de régler les hyperparamètres
    sur l'erreur des parts réellement conseillées (après renormalisation).
    """

    def __init__(self, estimateur=None):
        self.estimateur = estimateur

    def fit(self, X, Y):
        self.estimateur_ = clone(self.estimateur).fit(X, Y)
        return self

    def predict(self, X):
        return renormaliser_parts(self.estimateur_.predict(X))
