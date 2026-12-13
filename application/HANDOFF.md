# Passation — Application mobile « Mon budget » (à construire avec Claude Code)

Ce document est destiné à **Claude Code** et à l'équipe. Il décrit tout ce qu'il faut savoir pour construire
l'application mobile au-dessus de l'API existante, **sans toucher aux modèles**.

## 1. Contexte du projet

Projet du Master SDSI (module Machine Learning, FST Fès). Le système conseille, par Machine Learning,
**la répartition du salaire en 9 catégories** (en DH), selon le profil, la ville, le nombre d'enfants et le mois.
Il signale aussi les **mois à risque pour l'épargne**, c'est-à-dire les mois où l'épargne passe sous 5 % du revenu.

Les 9 catégories, dans cet ordre : `alimentation`, `logement`, `transport`, `ecole`, `sante`,
`communication`, `shopping`, `epargne`, `autres`.

Les modèles sont déjà entraînés, dans le dossier `modeles/` :

| Fichier | Rôle | Algorithme |
|---|---|---|
| `modele_repartition.joblib` | 9 parts du salaire (somme = 100 %) | SVM (SVR multi-sorties) |
| `modele_risque.joblib` | Probabilité que le mois soit à risque | Forêt aléatoire |
| `modele_profils.joblib` + `profils.json` | Profil de comportement (4 groupes) | K-Means (bonus) |

**L'application mobile ne calcule rien elle-même : elle appelle l'API.**

## 2. Lancer l'API

```bash
pip install -r requirements.txt
uvicorn api:app --reload --host 0.0.0.0 --port 8000
```

- Documentation interactive (Swagger) : http://localhost:8000/docs
- Contrat complet : `docs/openapi.json`. Il permet de générer le client typé (modèles et services).
- Exemples **réels** de requêtes et de réponses : `docs/exemples/`.
- CORS : toutes les origines sont autorisées par défaut. Pour restreindre :
  `CORS_ORIGINS="http://localhost:8100,http://localhost:4200" uvicorn api:app ...`
- Adresse de l'API vue depuis un mobile :
  - émulateur Android : `http://10.0.2.2:8000` ;
  - simulateur iOS : `http://localhost:8000` ;
  - téléphone réel sur le même Wi-Fi : `http://<IP du PC>:8000`. L'API doit alors être lancée avec `--host 0.0.0.0`.
- Les tests de l'API se lancent avec `python -m pytest -q tests` (12 tests).

## 3. Endpoints

| Méthode | Chemin | Usage dans l'application |
|---|---|---|
| GET | `/sante` | Au démarrage : vérifier que l'API répond ; récupérer les listes `villes` et `categories` et le seuil de risque |
| GET | `/profils` | Les 4 profils K-Means (nom, description, parts moyennes, taux de mois à risque) |
| POST | `/predire` | Écran « Conseil du mois » |
| POST | `/predire_annee` | Écran « Calendrier » (12 mois + profil) |
| POST | `/analyser` | Écran « Mes dépenses » : réel contre conseillé, budgets, épargne réelle |
| POST | `/risque_personnalise` | Écran « Risque » et conseils : risque des 12 mois d'après les dépenses déjà saisies (notebook 05) |

**Corps commun (profil) :**
```json
{ "salaire": 6000, "profil": "salarie", "enfants": 2, "ville": "Fes", "loge_famille": false }
```
- `profil` vaut `"etudiant"` ou `"salarie"`.
- `ville` vaut l'une de : `Agadir, Autre, Casablanca, Fes, Marrakech, Meknes, Oujda, Rabat, Tanger`.
  Une autre valeur est acceptée : `ville_reconnue` vaut alors `false`.
- `/predire` et `/analyser` ajoutent `"mois"`, de 1 à 12.
- `/analyser` ajoute aussi :
  - `"depenses"` : les montants en DH des **8 dépenses**. L'épargne n'est pas saisie, elle est calculée ;
  - `"budgets"` (facultatif) : les mêmes clés, plus `epargne`, qui est l'objectif d'épargne.
- `/risque_personnalise` ajoute `"mois_saisis"` : liste de `{ "mois": 1-12, "depenses": {…} }`, au moins un mois, chaque mois une seule fois. Réponse : pour chaque mois, `source` = `reel` (mois saisi : épargne réelle, pas de probabilité) ou `estimation` (probabilité moyenne sur les mois saisis pris comme référence).
- En cas d'entrée invalide, l'API renvoie une **erreur 422** (format FastAPI, voir `docs/exemples/erreur_422.json`). Il faut afficher un message clair à l'utilisateur.

## 4. Écrans attendus (d'après le cahier des charges)

1. **Profil** (saisie, enregistrée sur l'appareil) : revenu mensuel total en DH (aides comprises), statut, enfants, ville, « je vis chez ma famille » et mois. Par défaut, le mois est le mois courant.
2. **Conseil du mois** : montants en DH par catégorie (barres horizontales triées), part en %, épargne typique, **alerte** si `alerte_epargne` vaut `true`, message de l'événement du mois s'il y en a un (Ramadan, Aïd, rentrée, été).
3. **Mes dépenses et budgets** : saisie des 8 dépenses et d'un budget par catégorie. Appeler `/analyser` et afficher :
   - le total, l'épargne réelle (DH et %), le dépassement du salaire ;
   - la comparaison entre le réel et le conseillé par catégorie ;
   - les budgets dépassés ;
   - le profil d'après les dépenses saisies.
4. **Calendrier 2026** : probabilité de risque pour chaque mois, mise en évidence des mois au-dessus de 50 %, évolution des postes qui varient le plus (alimentation, shopping, école, épargne).
5. **Mon profil (K-Means)** : nom et description du groupe, taux de mois à risque du groupe, comparaison entre le conseil et la moyenne du groupe. Dès que l'utilisateur a saisi ses dépenses, **privilégier `groupe_selon_depenses`**, plus fiable que le groupe estimé à partir du profil.
6. **Historique** : mois enregistrés sur l'appareil (stockage local), avec l'évolution de l'épargne réelle.

Le prototype Streamlit (`app.py`) implémente ces écrans. C'est la **référence fonctionnelle** : lance-le avec `streamlit run app.py`.

## 5. Règles d'affichage (obligatoires)

- Formulation : **« Répartition typique des profils comme le vôtre »**, jamais « répartition idéale ».
  Le modèle reproduit les comportements observés : en mai, 60 % pour l'alimentation est normal à cause du mouton de l'Aïd al-Adha.
- Ne pas afficher de mention technique sur l'origine des données ; distinguer en revanche toujours « réel » et « estimation ».
- Seuils :
  - alerte si `probabilite_risque >= 0.5`, c'est-à-dire si `alerte_epargne` vaut `true` ;
  - mois réellement à risque si l'épargne réelle est inférieure à 5 % du revenu.
- Montants arrondis au DH, format français (`6 000 DH`). Parts avec une décimale.
- L'alerte ne doit pas reposer sur la couleur seule : utiliser une icône et un texte.
- Libellés français des catégories : Alimentation, Logement, Transport, École et formation, Santé, Communication, Shopping, Épargne, Autres.

## 6. Limites connues (à respecter, ne pas « corriger » côté application)

- **L'alerte est peu fiable sur les données réelles** (AUC de 0,62 sur 39 répondants ; R² de la répartition : 0,05 sur le réel contre 0,49 sur le simulé). Il faut la présenter comme un **indicateur**, pas comme une certitude.
- Le logement, le transport et l'école sont les postes les moins bien prédits : le modèle ne sait pas si la personne est locataire ou propriétaire, si elle a une voiture, ni si ses enfants sont dans le privé.
- Le profil « Familles à forte dépense scolaire » est mal reconnu sans dépenses saisies.
- Salaire et enfants : le préprocesseur ramène les valeurs dans l'intervalle d'entraînement (0 à 4 enfants). En plus, `service.py` ramène le revenu passé au modèle dans la plage bien couverte de chaque situation (`SALAIRE_APPRIS` : étudiant 600–6 000 DH, salarié locataire 1 000–40 000 DH, salarié logé en famille 1 000–12 000 DH). Les montants en DH restent calculés sur le vrai revenu.
- Règles de cohérence appliquées après le modèle (`service._coherence`) : logé en famille → logement 0 ; juillet et août → école 0 ; alimentation ≥ 5 % du revenu. La part retirée est redistribuée proportionnellement, et les arrondis gardent des sommes exactes (100 % et revenu en DH).
- `/sante` renvoie `version_modeles` (date d'entraînement + `VERSION_REGLES` de `service.py`) : l'application recalcule les analyses gardées sur l'appareil quand elle change. Incrémenter `VERSION_REGLES` à chaque modification des règles.
- Deux risques coexistent : « profils comme le vôtre » (notebook 03, profil seul, AUC réelle 0,62) et « d'après vos dépenses » (notebook 05, forêt aléatoire sur la variation d'épargne entre un mois saisi et le mois visé, AUC réelle 0,81). Sur le formulaire, la règle naïve « comme le mois saisi » fait encore mieux (0,88), car les effets saisonniers simulés sont plus forts que ceux déclarés.
- Le risque (forêt aléatoire) et la répartition (SVR) sont deux modèles distincts : dans environ 5 % des cas, une épargne estimée élevée peut coexister avec une alerte, et inversement.

## 7. Ce que Claude Code ne doit pas faire

- Réentraîner ou modifier les modèles, `preparation.py` ou `service.py` sans demande explicite.
- Reproduire le calcul des modèles dans l'application : **toujours appeler l'API**.
- Stocker des données personnelles ailleurs que sur l'appareil.

## 8. Critères d'acceptation

- [ ] Les 6 écrans fonctionnent avec l'API locale (émulateur et téléphone réel).
- [ ] Le profil saisi est conservé entre deux lancements.
- [ ] Les erreurs 422 et l'API injoignable donnent un message clair, sans plantage.
- [ ] La somme des montants affichés correspond au revenu (à quelques DH près, à cause des arrondis).
- [ ] Mai, mars et septembre affichent l'événement et, pour un salarié de Fès à 6 000 DH avec 2 enfants, l'alerte.
- [ ] Le profil K-Means s'affiche et bascule sur `groupe_selon_depenses` après la saisie des dépenses.
- [ ] La mention « indicatif » est visible sur l'écran de conseil.

## 9. Choix de la technologie mobile

Le choix est libre. Il suffit de consommer une API REST JSON. Options courantes : Ionic avec Angular et Capacitor, Flutter, React Native avec Expo.
Le cahier des charges cite seulement « version mobile en option ». Si l'application mobile remplace Streamlit,
mettre à jour la section 5 (« Application et outils ») du cahier des charges.
