"""API Python du projet : répartition conseillée du salaire, alerte épargne et profils.

Lancement :  uvicorn api:app --reload --host 0.0.0.0 --port 8000
Documentation interactive : http://localhost:8000/docs
"""
from __future__ import annotations

import os
from typing import Literal

from fastapi import FastAPI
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


@app.get("/sante", summary="État du service")
def sante():
    _, _, _, meta, fiches = S.modeles()
    return {"statut": "ok", "modele_repartition": meta["modele_repartition"]["algorithme"],
            "modele_risque": meta["modele_risque"]["algorithme"], "nombre_profils": fiches["k"],
            "villes": S.VILLES, "categories": S.CATEGORIES, "seuil_risque_pct": S.SEUIL_RISQUE_PCT}


@app.get("/profils", summary="Les 4 profils de comportement (K-Means)")
def profils():
    _, _, _, _, fiches = S.modeles()
    return [{"id": int(k)} | v for k, v in sorted(fiches["groupes"].items())]


@app.post("/predire", summary="Répartition conseillée et alerte pour un mois")
def predire(d: DemandeMois):
    return S.predire(d.salaire, d.profil, d.enfants, d.ville, d.loge_famille, d.mois)


@app.post("/predire_annee", summary="Répartition et risque pour les 12 mois de 2026")
def predire_annee(d: Profil):
    return S.predire_annee(d.salaire, d.profil, d.enfants, d.ville, d.loge_famille)


@app.post("/analyser", summary="Comparer les dépenses réelles au conseil et aux budgets")
def analyser(d: DemandeAnalyse):
    return S.analyser(d.salaire, d.profil, d.enfants, d.ville, d.loge_famille, d.mois,
                      d.depenses.model_dump(), d.budgets.model_dump() if d.budgets else None)
