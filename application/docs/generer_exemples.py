"""Régénère docs/exemples/ et docs/openapi.json à partir de l'API réelle (à relancer après un réentraînement).

Depuis le dossier de l'application : python docs/generer_exemples.py
"""
import json
import sys
from pathlib import Path

DOSSIER = Path(__file__).resolve().parent
sys.path.insert(0, str(DOSSIER.parent))
from fastapi.testclient import TestClient  # noqa: E402

from api import app  # noqa: E402

client = TestClient(app)
PROFIL = {"salaire": 6000, "profil": "salarie", "enfants": 2, "ville": "Fes", "loge_famille": False}
DEPENSES = {"alimentation": 2000, "logement": 1800, "transport": 400, "ecole": 300, "sante": 200,
            "communication": 150, "shopping": 400, "autres": 250}

EXEMPLES = {
    "sante.json": client.get("/sante"),
    "profils.json": client.get("/profils"),
    "predire_reponse.json": client.post("/predire", json=PROFIL | {"mois": 5}),
    "predire_annee_reponse.json": client.post("/predire_annee", json=PROFIL),
    "analyser_reponse.json": client.post("/analyser", json=PROFIL | {"mois": 5, "depenses": DEPENSES,
                                                                      "budgets": {"alimentation": 1800, "epargne": 600}}),
    "risque_personnalise_reponse.json": client.post("/risque_personnalise", json=PROFIL | {
        "mois_saisis": [{"mois": 11, "depenses": DEPENSES}]}),
    "erreur_422.json": client.post("/predire", json=PROFIL | {"mois": 13}),
}

for nom, r in EXEMPLES.items():
    attendu = 422 if nom == "erreur_422.json" else 200
    assert r.status_code == attendu, (nom, r.status_code, r.text)
    (DOSSIER / "exemples" / nom).write_text(json.dumps(r.json(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("écrit", nom)

(DOSSIER / "openapi.json").write_text(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("écrit openapi.json")
