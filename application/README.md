# Application — Mon budget (Maroc 2026)

API Python et prototype Streamlit au-dessus des modèles entraînés dans les notebooks 03, 04 et 05.

## Contenu

```
api.py                 API FastAPI (/sante, /profils, /predire, /predire_annee, /analyser, /risque_personnalise)
service.py             logique commune à l'API et à Streamlit (chargement des modèles, prédiction, analyse)
app.py                 prototype Streamlit (5 onglets)
preparation.py         module requis pour charger les modèles (créé par le notebook 03)
risque_perso.py        module requis pour le risque personnalisé (créé par le notebook 05)
modeles/               modèles entraînés (notebooks 03, 04 et 05) + profils.json + métadonnées
tests/test_api.py      12 tests de l'API
docs/openapi.json      contrat de l'API (pour générer le client mobile)
docs/exemples/         exemples réels de requêtes et de réponses
HANDOFF.md             guide pour construire l'application mobile avec Claude Code
```

## Lancer

```bash
pip install -r requirements.txt

# 1) l'API (terminal 1)
uvicorn api:app --reload --host 0.0.0.0 --port 8000      # docs : http://localhost:8000/docs

# 2) le prototype Streamlit (terminal 2)
streamlit run app.py                                      # http://localhost:8501
```

Si l'API n'est pas lancée, Streamlit utilise directement les modèles du dossier `modeles/`, avec les mêmes résultats.
Pour une autre adresse : `API_URL=http://192.168.1.20:8000 streamlit run app.py`.

## Tests

```bash
python -m pytest -q tests
```

## Régénérer les modèles

Exécuter `03_modelisation.ipynb`, puis `04_kmeans_profils.ipynb` et `05_risque_personnalise.ipynb` (à la racine du projet), dans le dossier qui contient `dataset_final_maroc_v4.csv`.
Copier ensuite `preparation.py`, `risque_perso.py` et le dossier `modeles/` ici.
