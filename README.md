# Mon budget — gestion intelligente des dépenses personnelles au Maroc (2026)

Projet de machine learning, Master SDSI, FST Fès.

À partir d'un profil (revenu, statut, ville, enfants, logement) et du mois, le système :

1. **estime la répartition typique du revenu** entre 9 catégories : alimentation, logement, transport, école et formation, santé, communication, shopping, épargne, autres ;
2. **prévoit le risque d'épargne**, c'est-à-dire la probabilité que l'épargne du mois passe sous 5 % du revenu :
   - d'après le profil seul ;
   - d'après les dépenses réellement saisies, quand l'utilisateur en a saisi ;
3. **classe l'utilisateur dans un des 4 profils de comportement** trouvés par K-Means ;
4. **compare les dépenses réelles saisies aux estimations** et en tire des conseils chiffrés.

Le tout est servi par une **API FastAPI** et utilisé par une **application mobile** (Expo / React Native) et un prototype Streamlit.

---

## Sommaire

1. [Organisation du dépôt](#1-organisation-du-dépôt)
2. [Données](#2-données)
3. [Démarche et notebooks](#3-démarche-et-notebooks)
4. [Résultats](#4-résultats)
5. [Application](#5-application)
6. [Lancer le projet](#6-lancer-le-projet)
7. [Contrôles qualité](#7-contrôles-qualité)
8. [Limites connues](#8-limites-connues)

---

## 1. Organisation du dépôt

```
analyse_etape1/              Construction de la dataset
  generer_dataset.py           simulateur (v5) calibré sur le HCP, le SMIG 2026 et le calendrier 2026
  nettoyer_formulaire.py       nettoyage des réponses au formulaire (39 personnes)
  fusionner.py, valider.py     fusion simulé + réel, contrôles de qualité
  validation_dataset_v4.md     sources, hypothèses, comparaison simulé / réel, corrections v5
dataset_final_maroc_v4.csv   dataset finale (300 personnes simulées x 12 mois + 39 répondants réels)

EDA_depenses_maroc.ipynb     analyse exploratoire
preparation_donnees.ipynb    découpage par personne, variables dérivées, encodage, normalisation
03_modelisation.ipynb        répartition du salaire (régression) et risque d'épargne (classification)
04_kmeans_profils.ipynb      bonus : 4 profils de comportement (K-Means)
05_risque_personnalise.ipynb risque d'après un mois de dépenses saisi
preparation.py               prétraitement partagé (créé par le notebook 03)
risque_perso.py              entrées et modèle du risque personnalisé (créé par le notebook 05)
modeles/                     modèles entraînés, métadonnées et tableaux de résultats

application/                 API FastAPI, logique métier, prototype Streamlit, tests
mobile/                      application mobile Expo (iOS, Android, web)
```

## 2. Données

| Source | Personnes | Lignes | Usage |
|---|---|---|---|
| Simulation (`generer_dataset.py`, v5) | 300 | 3 600 (12 mois chacune) | apprentissage, validation, test |
| Formulaire réel (nettoyé) | 39 | 138 (mois normal, Ramadan, Aïd, rentrée) | **test réel uniquement** |

**Variables d'entrée** : `salaire`, `profil` (étudiant ou salarié), `enfants`, `ville`, `loge_famille`, `mois_num`.
**Cibles** : les 9 parts `pct_*` (somme = 100 %), et `risque_epargne` (1 si l'épargne est inférieure à 5 % du revenu).

**Ce que reproduit la simulation** :
- les sources du calibrage : structure des dépenses du HCP (ENNVM 2022, ENCDM 2014), SMIG 2026, loyers par ville ;
- le calendrier 2026 : Ramadan du 19 février au 20 mars, Aïd al-Fitr le 21 mars, Aïd al-Adha le 27 mai (mouton), rentrée de septembre, été sans frais scolaires.

**Corrections de la version 5**, après un audit des incohérences visibles dans l'application :
- une personne logée par sa famille ne paie plus de loyer (la v4 en faisait payer un à une personne sur deux) ;
- ajout d'étudiants parents et de salariés sous le SMIG, présents dans le formulaire ;
- « École » devient « École et formation » : 41 % des salariés sans enfant y déclarent des formations.

Le détail est dans [analyse_etape1/validation_dataset_v4.md](analyse_etape1/validation_dataset_v4.md).

## 3. Démarche et notebooks

**Protocole commun, sans fuite de données :**
- **Découpage par personne** : les 12 mois d'une personne restent dans le même jeu. Cela donne 170 personnes en apprentissage, 30 en validation et 100 en test. Les 39 répondants réels forment un test réel séparé.
- **Réglage des hyperparamètres** par validation croisée groupée (`GroupKFold`, 5 plis). Le prétraitement est dans la pipeline : il est réajusté dans chaque pli.
- **Choix du modèle sur la validation**, puis réentraînement sur l'apprentissage et la validation réunis.
- **Une seule évaluation** sur le test simulé et sur le test réel.

| Notebook | Question | Algorithmes comparés |
|---|---|---|
| `03_modelisation` | Comment se répartit le revenu ? (régression, 9 sorties) | référence, régression linéaire, KNN, arbre, forêt aléatoire, SVR |
| `03_modelisation` | Le mois est-il à risque ? (classification) | référence, régression logistique, KNN, arbre, forêt, SVC, seuil de 5 % sur l'épargne prédite |
| `04_kmeans_profils` | À quel profil de comportement ressemble l'utilisateur ? | K-Means, k choisi par le coude et la silhouette |
| `05_risque_personnalise` | Sachant un mois de dépenses réelles, les autres mois sont-ils à risque ? | classifieurs directs, et régresseurs de la **variation d'épargne** |

**Variables dérivées** (dans `preparation.py`) :
- logarithme du revenu, et logarithme du revenu par unité de consommation ;
- mois encodé de façon cyclique ;
- nombre de jours de Ramadan dans le mois, Aïd al-Fitr, Aïd al-Adha, rentrée, été.

## 4. Résultats

### Répartition du revenu : SVR (C = 100, gamma = 0,02, epsilon = 0,5)

| | MAE (points de %) | R² | Référence (moyenne) |
|---|---|---|---|
| Test simulé | **3,27** | 0,49 | MAE 6,50 |
| Test réel | **7,99** | 0,05 | MAE 9,16 |

- **Catégories bien prédites** : shopping, alimentation, logement, épargne.
- **Catégories mal prédites** : transport (R² 0,10) et école (R² 0,22). Le modèle ne connaît ni la voiture, ni le choix entre public et privé.

### Risque d'épargne

| Modèle | Entrées | AUC test simulé | AUC test réel |
|---|---|---|---|
| Référence | — | 0,50 | 0,50 |
| Forêt aléatoire (notebook 03) | profil + mois | 0,929 | 0,621 |
| **Forêt aléatoire sur la variation d'épargne** (notebook 05) | profil + mois + **un mois de dépenses saisi** | **0,974** | **0,812** |
| Règle naïve « comme le mois saisi » | un mois saisi | 0,894 | 0,881 |

**Pourquoi la forme « variation d'épargne » dans le notebook 05.** Le modèle prédit l'écart d'épargne entre le mois saisi et le mois visé (par exemple −15 points à l'Aïd), puis l'ajoute à l'épargne réelle. Cette forme reste logique hors des valeurs vues : avec une épargne saisie de 50 %, le risque prévu est quasi nul. Les classifieurs directs prévoyaient encore 27 % de risque dans ce cas. Ce test de bon sens fait partie de la règle de choix.

### Profils de comportement : K-Means, k = 4

La silhouette vaut 0,42 en apprentissage et 0,43 sur le test.

| Profil | Part des personnes | Mois à risque |
|---|---|---|
| Locataires au budget serré | 60 % | 81 % |
| Jeunes à petit budget | 18,5 % | 30 % |
| Épargnants sans loyer | 16,5 % | 2 % |
| Familles à forte dépense scolaire | 5 % | 78 % |

Le groupe estimé à partir du profil seul est le même que celui calculé sur les vraies parts dans **88 %** des cas.

## 5. Application

### API (FastAPI, `application/api.py`)

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/sante` | État, villes, catégories, seuil de risque, version des modèles |
| GET | `/profils` | Les 4 profils K-Means |
| POST | `/predire` | Répartition et risque d'un mois, plus le profil K-Means |
| POST | `/predire_annee` | Les 12 mois de 2026 |
| POST | `/analyser` | Dépenses réelles comparées à l'estimation, budgets, épargne réelle |
| POST | `/risque_personnalise` | Risque des 12 mois d'après les mois saisis |

La documentation interactive est sur `http://localhost:8000/docs`. Le contrat est dans [application/docs/openapi.json](application/docs/openapi.json), avec des exemples dans `application/docs/exemples/`.

**Règles de cohérence appliquées après les modèles** (`application/service.py`) :
- une personne logée par sa famille a un logement nul ;
- l'école est nulle en juillet et en août ;
- l'alimentation représente au moins 5 % du revenu ;
- le revenu passé aux modèles est ramené dans la plage bien couverte par l'apprentissage pour chaque situation (statut et logement) ;
- les arrondis gardent des sommes exactes : 100 % et le revenu en DH.

### Application mobile (`mobile/`, Expo SDK 58)

Le parcours se fait en 8 étapes :
1. création de compte ou connexion. Les comptes sont stockés sur l'appareil, avec un mot de passe salé et haché ;
2. profil financier ;
3. saisie des dépenses du mois ;
4. tableau de bord par catégorie ;
5. répartition estimée ;
6. risque d'épargne ;
7. profil type ;
8. conseils.

Principes :
- **Le réel et l'estimation ne sont jamais mélangés.** Chaque carte indique « Réel », « Estimation du modèle » ou « Réel comparé à l'estimation ».
- **L'écran Risque montre deux risques par mois** : celui des profils comme le vôtre, et le vôtre (l'épargne réelle pour un mois saisi, sinon le risque calculé d'après vos dépenses).
- **Les données personnelles restent sur l'appareil.** L'application ne calcule rien elle-même : tout vient de l'API.
- **Les analyses gardées sur l'appareil sont recalculées automatiquement** quand les modèles changent (`version_modeles`).

Le prototype Streamlit (`application/app.py`) reprend les mêmes écrans.

## 6. Lancer le projet

```bash
# Environnement Python
python -m venv .venv
.venv/Scripts/pip install -r application/requirements.txt        # macOS / Linux : .venv/bin/pip

# API (depuis application/)
cd application
../.venv/Scripts/python -m uvicorn api:app --host 0.0.0.0 --port 8000

# Application mobile (dans un autre terminal)
cd mobile
npm install
npm run web          # navigateur : http://localhost:8081
npm start            # QR code pour Expo Go sur téléphone (même Wi-Fi que le PC)

# Prototype Streamlit (optionnel, depuis application/)
streamlit run app.py
```

**Pour réentraîner les modèles**, exécutez les notebooks dans cet ordre depuis la racine du projet :

1. `preparation_donnees` ;
2. `03_modelisation` ;
3. `04_kmeans_profils` ;
4. `05_risque_personnalise`.

Copiez ensuite `modeles/*` dans `application/modeles/`, ainsi que `preparation.py` et `risque_perso.py` dans `application/`. `scikit-learn` doit rester en version 1.9.1 pour relire les fichiers `.joblib`.

## 7. Contrôles qualité

| Commande | Ce qu'elle vérifie |
|---|---|
| `python -m pytest -q tests` (depuis `application/`) | 12 tests de l'API, dont la cohérence des prédictions et le risque personnalisé |
| `npm run typecheck` (depuis `mobile/`) | types TypeScript de l'application |
| `npm run verifier` (depuis `mobile/`, API lancée) | 27 vérifications : catégories, contrat de l'API, conseils, formats, risque personnalisé |
| `python analyse_etape1/valider.py analyse_etape1/dataset_simule.csv analyse_etape1/reponses_reelles_nettoyees.csv` | qualité de la dataset et comparaison simulé / réel |

## 8. Limites connues

- **Peu de données réelles.** Il y a 39 répondants, surtout des étudiants de Fès logés en famille. Les scores sur le test réel sont donc nettement plus faibles que sur la simulation.
- **Le risque « profil seul » est peu fiable sur les vraies réponses** (AUC 0,62, F1 inférieur à la référence). L'application le présente comme une estimation, et le risque calculé d'après les dépenses saisies prend le relais dès qu'un mois est saisi.
- **Les effets saisonniers simulés sont plus forts que ceux déclarés.** Dans le formulaire, une case vide voulait dire « même montant que le mois normal ». C'est pour cela que la règle naïve « comme le mois saisi » reste la meilleure sur le réel (AUC 0,88).
- **Le modèle ne connaît pas certains facteurs importants** : locataire ou propriétaire, voiture, école privée. Ce sont les trois questions à ajouter en priorité pour une prochaine collecte.
- **Le groupe « Familles à forte dépense scolaire » n'est jamais reconnu sans dépenses saisies.** Il est composé surtout d'étudiants qui paient des études privées.
- **La répartition décrit ce que font les profils comparables, pas ce qu'ils devraient faire.** Ce n'est pas un conseil financier personnalisé.
