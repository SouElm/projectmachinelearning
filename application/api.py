"""API Python du projet : répartition conseillée du salaire, alerte épargne et profils.

Lancement :  uvicorn api:app --reload --host 0.0.0.0 --port 8000
Documentation interactive : http://localhost:8000/docs
"""
from __future__ import annotations

import os
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import service as S

app = FastAPI(
    title="API — Répartition du salaire au Maroc (2026)",
    description=("Répartition typique du salaire en 9 catégories (en % et en DH) pour un profil, "
                 "probabilité que le mois soit à risque pour l'épargne (épargne < 5 %), "
                 "profil de comportement (K-Means) et analyse des dépenses réelles."),
    version="1.0.0",
)
# Origines autorisées (application mobile / web en développement). Ex. : CORS_ORIGINS="http://localhost:4200"
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
                   allow_methods=["*"], allow_headers=["*"])


class Profil(BaseModel):
    salaire: float = Field(..., gt=0, le=1_000_000, description="Revenu mensuel total en DH (aides comprises)",
                           examples=[6000])
    profil: Literal["etudiant", "salarie"] = Field(..., examples=["salarie"])
    enfants: int = Field(0, ge=0, le=15, examples=[2])
    ville: str = Field(..., description="Agadir, Autre, Casablanca, Fes, Marrakech, Meknes, Oujda, Rabat, Tanger "
                                        "(une autre valeur est acceptée et traitée comme ville inconnue)",
                       examples=["Fes"])
    loge_famille: bool = Field(False, description="Vit chez sa famille, sans loyer", examples=[False])


class DemandeMois(Profil):
    mois: int = Field(..., ge=1, le=12, description="1 = janvier … 12 = décembre", examples=[5])


Montant = Field(None, ge=0)


class Depenses(BaseModel):
    alimentation: float | None = Montant
    logement: float | None = Montant
    transport: float | None = Montant
    ecole: float | None = Montant
    sante: float | None = Montant
    communication: float | None = Montant
    shopping: float | None = Montant
    autres: float | None = Montant


class Budgets(Depenses):
    epargne: float | None = Field(None, ge=0, description="Objectif d'épargne du mois (DH)")


class DemandeAnalyse(DemandeMois):
    depenses: Depenses = Field(..., description="Dépenses réelles du mois en DH (l'épargne est calculée)")
    budgets: Budgets | None = Field(None, description="Budgets fixés par catégorie (DH), facultatif")


class MoisSaisi(BaseModel):
    mois: int = Field(..., ge=1, le=12, examples=[11])
    depenses: Depenses = Field(..., description="Dépenses réelles du mois en DH")


class DemandeRisquePerso(Profil):
    mois_saisis: list[MoisSaisi] = Field(..., min_length=1, max_length=12,
                                         description="Mois dont les dépenses réelles sont connues (un mois au plus une fois)")


# ---- Modèles de réponse : ils décrivent les réponses de service.py, sans rien changer. ----
# L'ordre des champs suit celui des dictionnaires renvoyés par service.py.

class PartsPct(BaseModel):
    """Une valeur par catégorie, en % du revenu (une décimale)."""
    alimentation: float
    logement: float
    transport: float
    ecole: float
    sante: float
    communication: float
    shopping: float
    epargne: float
    autres: float


class MontantsDh(BaseModel):
    """Une valeur par catégorie, en DH arrondis."""
    alimentation: int
    logement: int
    transport: int
    ecole: int
    sante: int
    communication: int
    shopping: int
    epargne: int
    autres: int


class Sante(BaseModel):
    statut: str
    modele_repartition: str
    modele_risque: str
    nombre_profils: int
    villes: list[str]
    categories: list[str]
    seuil_risque_pct: float = Field(..., description="Seuil d'épargne (en % du revenu) sous lequel un mois est à risque")
    version_modeles: str = Field(..., description="Change à chaque réentraînement ou changement des règles : "
                                                  "les analyses gardées par l'application sont alors recalculées")


class FicheProfil(BaseModel):
    """Un des 4 profils de comportement (K-Means)."""
    id: int
    nom: str
    description: str
    personnes: int
    salaire_median_dh: float
    part_etudiants: float
    part_loge_famille: float
    taux_mois_a_risque: float
    parts_moyennes_pct: PartsPct


class Groupe(BaseModel):
    """Profil K-Means le plus proche."""
    id: int
    nom: str
    description: str
    taux_mois_a_risque: float
    parts_moyennes_pct: PartsPct
    source: str = Field(..., description="« parts annuelles prédites » ou « dépenses réelles saisies »")


class ConseilMois(BaseModel):
    mois: int
    nom_mois: str
    evenement: str | None
    parts_pct: PartsPct
    montants_dh: MontantsDh
    probabilite_risque: float = Field(..., description="Probabilité que l'épargne passe sous le seuil (0 à 1)")
    alerte_epargne: bool = Field(..., description="probabilite_risque >= 0,5")


class ReponsePredire(ConseilMois):
    ville_reconnue: bool
    groupe: Groupe


class ReponseAnnee(BaseModel):
    ville_reconnue: bool
    groupe: Groupe
    mois: list[ConseilMois]


class LigneAnalyse(BaseModel):
    """Les trois derniers champs ne sont présents que si un budget est fixé pour la catégorie."""
    categorie: str
    libelle: str
    reel_dh: int
    conseille_dh: int
    ecart_dh: int
    reel_pct: float
    conseille_pct: float
    budget_dh: int | None = None
    budget_depasse: bool | None = None
    objectif_epargne_atteint: bool | None = Field(None, description="Uniquement pour la ligne epargne")


class ReponseAnalyse(BaseModel):
    mois: int
    nom_mois: str
    evenement: str | None
    total_depenses_dh: int
    epargne_reelle_dh: int
    epargne_reelle_pct: float
    depassement_salaire: bool
    mois_a_risque_reel: bool
    probabilite_risque_prevue: float
    groupe_selon_depenses: Groupe
    groupe_selon_profil: Groupe
    detail: list[LigneAnalyse]


class RisqueMois(BaseModel):
    mois: int
    nom_mois: str
    evenement: str | None
    source: Literal["reel", "estimation"] = Field(..., description="reel : mois saisi ; estimation : modèle du notebook 05")
    epargne_pct: float = Field(..., description="Épargne réelle (mois saisi) ou épargne prévue (estimation), en % du revenu")
    probabilite_risque: float | None = Field(..., description="Probabilité que l'épargne passe sous le seuil ; null pour un mois saisi")
    a_risque: bool = Field(..., description="Mois saisi : épargne réelle < seuil. Estimation : probabilité >= 0,5")


class ReponseRisquePerso(BaseModel):
    mois_saisis: list[int]
    mois: list[RisqueMois]


@app.get("/sante", summary="État du service", response_model=Sante)
def sante():
    _, _, _, meta, fiches = S.modeles()
    return {"statut": "ok", "modele_repartition": meta["modele_repartition"]["algorithme"],
            "modele_risque": meta["modele_risque"]["algorithme"], "nombre_profils": fiches["k"],
            "villes": S.VILLES, "categories": S.CATEGORIES, "seuil_risque_pct": S.SEUIL_RISQUE_PCT,
            "version_modeles": f"{meta['date_entrainement']}+regles-{S.VERSION_REGLES}"}


@app.get("/profils", summary="Les 4 profils de comportement (K-Means)", response_model=list[FicheProfil])
def profils():
    _, _, _, _, fiches = S.modeles()
    return [{"id": int(k)} | v for k, v in sorted(fiches["groupes"].items())]


@app.post("/predire", summary="Répartition conseillée et alerte pour un mois", response_model=ReponsePredire)
def predire(d: DemandeMois):
    return S.predire(d.salaire, d.profil, d.enfants, d.ville, d.loge_famille, d.mois)


@app.post("/predire_annee", summary="Répartition et risque pour les 12 mois de 2026", response_model=ReponseAnnee)
def predire_annee(d: Profil):
    return S.predire_annee(d.salaire, d.profil, d.enfants, d.ville, d.loge_famille)


@app.post("/analyser", summary="Comparer les dépenses réelles au conseil et aux budgets",
          response_model=ReponseAnalyse, response_model_exclude_unset=True)
def analyser(d: DemandeAnalyse):
    return S.analyser(d.salaire, d.profil, d.enfants, d.ville, d.loge_famille, d.mois,
                      d.depenses.model_dump(), d.budgets.model_dump() if d.budgets else None)


@app.post("/risque_personnalise", summary="Risque des 12 mois d'après les dépenses déjà saisies",
          response_model=ReponseRisquePerso)
def risque_personnalise(d: DemandeRisquePerso):
    mois = [m.mois for m in d.mois_saisis]
    if len(set(mois)) != len(mois):
        raise HTTPException(status_code=422, detail="Chaque mois ne peut être saisi qu'une fois.")
    return S.risque_personnalise(d.salaire, d.profil, d.enfants, d.ville, d.loge_famille,
                                 {m.mois: m.depenses.model_dump() for m in d.mois_saisis})
