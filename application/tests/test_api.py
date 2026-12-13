"""Tests de l'API (depuis le dossier de l'application : python -m pytest -q tests)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient  # noqa: E402

from api import app  # noqa: E402

client = TestClient(app)
PROFIL = {"salaire": 6000, "profil": "salarie", "enfants": 2, "ville": "Fes", "loge_famille": False}


def test_sante_et_profils():
    assert client.get("/sante").json()["statut"] == "ok"
    p = client.get("/profils").json()
    assert len(p) == 4 and all("nom" in g for g in p)


def test_prediction_mois_valide():
    r = client.post("/predire", json=PROFIL | {"mois": 11})
    assert r.status_code == 200
    d = r.json()
    assert abs(sum(d["parts_pct"].values()) - 100) < 0.5
    assert all(v >= 0 for v in d["parts_pct"].values())
    assert abs(sum(d["montants_dh"].values()) - 6000) <= 9
    assert 0 <= d["probabilite_risque"] <= 1
    assert d["groupe"]["nom"]


def test_annee_complete_et_aid():
    d = client.post("/predire_annee", json=PROFIL).json()
    mois = d["mois"]
    assert [m["mois"] for m in mois] == list(range(1, 13))
    assert mois[4]["evenement"].startswith("Aïd al-Adha")
    assert mois[4]["parts_pct"]["alimentation"] > mois[10]["parts_pct"]["alimentation"]   # mouton de l'Aïd
    assert "groupe" in d


def test_ville_inconnue_acceptee():
    r = client.post("/predire", json=PROFIL | {"ville": "Kenitra", "mois": 1})
    assert r.status_code == 200 and r.json()["ville_reconnue"] is False


def test_saisies_invalides_refusees():
    assert client.post("/predire", json=PROFIL | {"mois": 13}).status_code == 422
    assert client.post("/predire", json=PROFIL | {"salaire": -5, "mois": 1}).status_code == 422
    assert client.post("/predire", json=PROFIL | {"profil": "retraite", "mois": 1}).status_code == 422
    assert client.post("/analyser", json=PROFIL | {"mois": 1, "depenses": {"alimentation": -10}}).status_code == 422


def test_loge_famille_reduit_le_logement():
    a = client.post("/predire", json=PROFIL | {"enfants": 0, "mois": 1}).json()
    b = client.post("/predire", json=PROFIL | {"enfants": 0, "loge_famille": True, "mois": 1}).json()
    assert b["parts_pct"]["logement"] < a["parts_pct"]["logement"]


def test_coherence_des_predictions():
    """Règles de cohérence : logé en famille = 0 logement, pas d'école en été,
    alimentation >= 5 %, sommes exactes (y compris hors de la plage apprise)."""
    for salaire in (600, 4500, 60000):
        for profil in ("etudiant", "salarie"):
            for loge in (True, False):
                annee = client.post("/predire_annee", json=PROFIL | {"salaire": salaire, "profil": profil,
                                                                     "loge_famille": loge}).json()["mois"]
                for m in annee:
                    p, d = m["parts_pct"], m["montants_dh"]
                    assert sum(d.values()) == salaire
                    assert abs(sum(p.values()) - 100) < 0.05
                    assert p["alimentation"] >= 5
                    if loge:
                        assert p["logement"] == 0 and d["logement"] == 0
                    if m["mois"] in (7, 8):
                        assert p["ecole"] == 0


def test_analyse_depenses_et_budgets():
    dep = {"alimentation": 2000, "logement": 1800, "transport": 400, "ecole": 300, "sante": 200,
           "communication": 150, "shopping": 400, "autres": 250}
    r = client.post("/analyser", json=PROFIL | {"mois": 5, "depenses": dep,
                                                "budgets": {"alimentation": 1800, "epargne": 600}})
    assert r.status_code == 200
    d = r.json()
    assert d["total_depenses_dh"] == 5500 and d["epargne_reelle_dh"] == 500
    assert abs(d["epargne_reelle_pct"] - 8.3) < 0.1 and d["mois_a_risque_reel"] is False
    lignes = {l["categorie"]: l for l in d["detail"]}
    assert lignes["alimentation"]["budget_depasse"] is True
    assert lignes["epargne"]["objectif_epargne_atteint"] is False
    assert d["groupe_selon_depenses"]["nom"]


def test_analyse_depassement_salaire():
    d = client.post("/analyser", json=PROFIL | {"mois": 5, "depenses": {"alimentation": 7000}}).json()
    assert d["depassement_salaire"] is True and d["epargne_reelle_dh"] == 0 and d["mois_a_risque_reel"] is True


DEP_SERREES = {"alimentation": 2300, "logement": 2000, "transport": 500, "ecole": 400, "sante": 200,
               "communication": 150, "shopping": 300, "autres": 150}          # total = 6 000 DH : épargne 0 %
DEP_ECONOMES = {"alimentation": 1500, "logement": 1200, "transport": 200, "communication": 100}  # épargne 50 %


def risque_perso(*mois_dep):
    return client.post("/risque_personnalise", json=PROFIL | {
        "mois_saisis": [{"mois": m, "depenses": d} for m, d in mois_dep]})


def test_risque_personnalise_reel_et_estimation():
    r = risque_perso((11, DEP_ECONOMES))
    assert r.status_code == 200
    mois = r.json()["mois"]
    assert len(mois) == 12 and r.json()["mois_saisis"] == [11]
    nov = mois[10]
    assert nov["source"] == "reel" and nov["probabilite_risque"] is None
    assert nov["epargne_pct"] == 50.0 and nov["a_risque"] is False
    assert all(m["source"] == "estimation" for m in mois if m["mois"] != 11)


def test_risque_personnalise_suit_les_depenses():
    """Même profil : une forte épargne saisie fait baisser le risque des autres mois."""
    econome = risque_perso((11, DEP_ECONOMES)).json()["mois"]
    serre = risque_perso((11, DEP_SERREES)).json()["mois"]
    for e, s in zip(econome, serre):
        if e["mois"] != 11:
            assert e["probabilite_risque"] < 0.2 < 0.5 < s["probabilite_risque"]


def test_risque_personnalise_mois_en_double_refuse():
    assert risque_perso((11, DEP_ECONOMES), (11, DEP_SERREES)).status_code == 422
    assert client.post("/risque_personnalise", json=PROFIL | {"mois_saisis": []}).status_code == 422
