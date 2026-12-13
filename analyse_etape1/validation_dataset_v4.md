# Validation de la dataset v4 (simulée 2026 + formulaire)

## 1. Contenu

| Fichier | Lignes | Personnes | Colonnes |
|---|---|---|---|
| `dataset_simule.csv` (user_id 1 à 300) | 3 600 | 300 | 22 |
| `reponses_reelles_nettoyees.csv` (user_id ≥ 1001) | 138 | 39 | 22 |
| `dataset_final_maroc_v4.csv` (fusion) | 3 738 | 339 | 22 |

Contrôles réalisés sur les deux sources :
- aucune valeur manquante ;
- aucun doublon (personne, mois) ;
- somme des 9 parts égale à 100 % sur chaque ligne ;
- aucune part négative ;
- `risque_epargne` = 1 exactement quand `pct_epargne` < 5.

Nouvelle colonne : `loge_famille`, qui vaut 1 si la personne vit chez sa famille et ne paie pas de loyer.

## 2. Méthode de génération

Les dépenses sont calculées **en DH**, puis converties en part du revenu. L'épargne est ce qui reste une fois les dépenses payées.

Les montants dépendent de :
- **la ville** : salaire médian, loyer, scolarité privée, transport ;
- **la situation** : étudiant ou salarié, locataire, propriétaire (avec ou sans crédit), logé chez sa famille ou en cité universitaire, nombre d'enfants, voiture, crédit à la consommation ;
- **le mois** : calendrier 2026.

Un mois ordinaire, le foyer réduit ses dépenses flexibles pour ne pas dépasser son revenu. Le mois de l'Aïd al-Fitr (mars), le mois de l'Aïd al-Adha (mai) et la rentrée (septembre), le dépassement est accepté et l'épargne tombe à zéro.

Repères 2026 utilisés :
- SMIG 2026 : 17,92 DH/h, soit environ 3 420 DH brut par mois ;
- Ramadan du 19 février au 20 mars, soit 10 jours en février et 20 en mars. Les dépenses d'alimentation augmentent de 30 % pendant les jours de Ramadan ;
- Aïd al-Fitr le 21 mars : vêtements, zakat al-fitr ;
- Aïd al-Adha le 27 mai : mouton entre 3 000 et 10 000 DH, plus charbon et épices ;
- rentrée de septembre : fournitures, frais d'inscription ;
- été (juillet et août) : vacances, voyages, pas de frais de scolarité.

## 3. Comparaison avec le HCP et le formulaire

Les parts ci-dessous sont exprimées en % de la consommation, épargne exclue, pour être comparables au HCP.

| Poste | HCP 2022 | Simulé v4 | Formulaire |
|---|---|---|---|
| Alimentation | 35,2 (urbain) | 32,3 | 28,3 |
| Logement / habitation | 25,4 | 26,6 | 17,4 |
| Transport | 5,8 (national) ; 8,3 (20 % les plus aisés) | 8,1 | 12,8 |
| Santé | 5,9 | 5,0 | 7,2 |
| Communication | 2,6 | 3,5 | 3,7 |
| Enseignement / école | 2,6 à 3,7 selon le niveau de vie | 5,8 | 4,3 |
| Shopping + autres | reste | 18,7 | 26,3 |
| Épargne (% du revenu) | non mesurée | 8,5 | 9,8 |
| Mois à risque (épargne < 5 %) | — | 60 % | 54 % |

Écarts expliqués :
- **Logement.** Le chiffre du HCP comprend les loyers fictifs des propriétaires et des ménages logés gratuitement. Le formulaire contient beaucoup d'étudiants logés chez leur famille, d'où une part plus faible.
- **Transport.** Notre population est urbaine et active. Le chiffre national du HCP comprend le milieu rural et les ménages modestes.
- **École.** Seules les personnes concernées paient : enfants scolarisés dans le privé, étudiants, mois de rentrée. La part est nulle en juillet et en août.
- **Shopping et autres.** Ces postes ne viennent pas du HCP : ce sont des hypothèses du cahier des charges. Le formulaire, où les répondants sont surtout des étudiants, y consacre une part plus élevée.

## 3 bis. Corrections de la version 5 (décembre 2026)

Le simulateur (`generer_dataset.py`) a été corrigé après un audit des incohérences visibles dans l'application :

| Point vérifié | v4 simulée | v5 simulée | Formulaire réel |
|---|---|---|---|
| Logé par la famille et logement > 0 | environ 50 % | 0 % | 1,9 % |
| Étudiants avec enfants | 0 | 8 personnes | présents |
| Salariés sous le SMIG (temps partiel, informel) | 0 | 23 personnes | présents |
| Salarié sans enfant avec « École et formation » > 0 | — | 17 % | 41 % |

- Le poste « École » s'appelle désormais **« École et formation »** : dans le formulaire, 41 % des salariés sans enfant y déclarent des formations.
- Effet sur les modèles (test réel) : R² de la répartition de 0,015 à 0,049, AUC du risque de 0,58 à 0,62. Les scores sur données réelles restent faibles (39 répondants).

## 4. Lecture du formulaire

- Les 45 réponses donnent 39 personnes et 138 lignes. Le détail des rejets est dans `journal_rejets_formulaire.csv`.
- Mois normal → novembre. Bloc 1 → Ramadan (février). Bloc 2 → Aïd (mai). Bloc 3 → rentrée (septembre).
- Une case vide, ou un bloc entièrement vide, veut dire « même montant que le mois normal ».
- Une valeur avec un signe + ou − est une variation. Une valeur sans signe est le nouveau montant, sauf si la personne a utilisé des signes ailleurs dans le même bloc.
- Un mois est rejeté si le revenu vaut 0, ou si le total déclaré dépasse 2 fois le revenu ou n'en atteint pas 0,3 fois.

## 5. Sources

- HCP, Enquête nationale sur le niveau de vie des ménages 2022, et ENCDM 2014 (structure des dépenses), synthèse dans Le Matin.
- Décret n° 2.25.983 (SMIG 2026).
- Ministère des Habous (début du Ramadan 2026) ; calculs astronomiques relayés par Médias24 (Aïd al-Fitr et Aïd al-Adha 2026).
- Le360, mai 2026 (prix des moutons à Fès).
- Données ouvertes data.gov.ma, traitement ReaConsult (loyers d'un appartement économique par ville).
