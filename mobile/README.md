# Mon budget — application mobile (Expo / React Native)

Application mobile au-dessus de l'API de `application/` (voir `application/HANDOFF.md`).
Elle ne calcule rien elle-même : chaque conseil, risque ou profil vient de l'API.

## Prérequis

- Node.js 20 ou plus récent (testé avec Node 24) ;
- l'API lancée depuis `application/` :

  ```bash
  cd application
  python -m venv ../.venv && ../.venv/Scripts/pip install -r requirements.txt   # Windows ; sous macOS/Linux : ../.venv/bin/pip
  ../.venv/Scripts/python -m uvicorn api:app --host 0.0.0.0 --port 8000
  ```

- pour un téléphone réel : l'application **Expo Go** (Android ou iOS), et le téléphone sur le même Wi-Fi que le PC.

## Lancer

```bash
cd mobile
npm install
npm start            # QR code à scanner avec Expo Go (téléphone réel)
npm run android      # émulateur Android
npm run web          # navigateur (http://localhost:8081)
```

## Adresse de l'API

L'adresse est choisie dans cet ordre :

1. celle saisie dans l'écran **Profil → Adresse de l'API**, sur téléphone uniquement (bouton « Tester », enregistrée sur l'appareil) ;
2. la variable `EXPO_PUBLIC_API_URL`, par exemple `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000 npm start` ;
3. automatiquement : l'IP du PC qui sert l'application Expo, port 8000.
   Cela couvre le téléphone réel en Wi-Fi et, en général, l'émulateur.
   Sur le web, la machine de la page est utilisée.

| Où tourne l'application | Adresse |
|---|---|
| Émulateur Android | `http://10.0.2.2:8000` (ou l'adresse automatique) |
| Simulateur iOS, web | `http://localhost:8000` |
| Téléphone réel (même Wi-Fi) | `http://<IP du PC>:8000`. L'API doit être lancée avec `--host 0.0.0.0` et le pare-feu Windows doit autoriser le port 8000. |

Si l'API ne répond pas, un bandeau « Service indisponible » s'affiche avec un bouton Réessayer.

## Parcours

1. **Inscription et connexion** (`/inscription`, `/connexion`) : comptes locaux, sur l'appareil.
2. **Profil financier** (icône du compte en haut à droite) : les seules variables lues par les modèles,
   c'est-à-dire revenu, statut, ville, enfants et « je vis chez ma famille ». Le mois n'en fait pas partie : il se choisit dans chaque écran.
3. **Mes dépenses** : saisie des 8 dépenses réelles d'un mois. L'épargne n'est pas saisie : elle vaut revenu − dépenses.
   Les mois enregistrés sont suivis dans le même écran.
4. **Tableau de bord** : le parcours, puis uniquement des données réelles, à savoir la répartition des dépenses du mois par catégorie
   et l'évolution de l'épargne réelle.
5. **Prédiction** : la répartition estimée par le modèle de régression (SVR) et l'évolution sur l'année.
   Si les dépenses du mois sont enregistrées, elle est comparée au réel.
6. **Risque** : la probabilité estimée par la forêt aléatoire pour les 12 mois (alerte à partir de 50 %),
   puis ce qui s'est réellement passé dans les mois enregistrés (épargne réelle sous 5 % ou non).
7. **Profil type** : le groupe K-Means, calculé sur les dépenses réelles du mois si elles existent, sinon sur la répartition estimée.
8. **Conseils** : recommandations construites uniquement à partir des sorties de l'API (`src/conseils.ts`).

Chaque carte porte une étiquette :

| Étiquette | Signification |
|---|---|
| **Réel** · vos dépenses saisies | montants saisis et calculs faits dessus (total, épargne réelle) |
| **Estimation du modèle** | sortie d'un modèle, jamais présentée comme une dépense |
| **Réel comparé à l'estimation** | les deux côte à côte |

Une estimation ne remplit jamais un champ de dépense.

| Écran | Endpoints |
|---|---|
| Profil | `/sante` (villes) |
| Dépenses, Tableau de bord | `/analyser` (sans budgets) |
| Prédiction | `/predire`, `/predire_annee` |
| Risque | `/predire_annee` (profils comme le vôtre), `/risque_personnalise` (d'après vos dépenses), `/analyser` pour les mois enregistrés |
| Profil type | `/predire`, `/analyser`, `/profils` |
| Conseils | `/predire`, `/predire_annee`, `/analyser`, `/risque_personnalise` |

## Comptes et données

- Les comptes sont créés **sur l'appareil**, conformément au HANDOFF §7 : aucune donnée personnelle n'est envoyée ailleurs qu'à l'API de calcul.
  - Le mot de passe n'est pas enregistré : seule une empreinte SHA-256 salée et répétée l'est (`src/comptes.ts`, `expo-crypto`).
  - Cela sépare les données de plusieurs personnes sur un même appareil, mais n'a pas la solidité d'une authentification serveur.
  - Un compte n'existe que sur l'appareil où il a été créé.
- Chaque compte a son profil et ses mois enregistrés sous ses propres clés (`monbudget:u:<id>:…`).
- Le premier compte créé reprend le profil et l'historique enregistrés par l'ancienne version (sans comptes).
- Quand le profil change, les analyses des mois enregistrés sont recalculées avec le nouveau profil.

## Conseils : règles

- Le constat réel : dépassement du revenu, épargne réelle sous 5 % ou non, et profil K-Means selon les dépenses.
- Les postes nettement au-dessus de la répartition estimée : au moins 100 DH et 20 % d'écart.
  Logement, transport et école sont exclus, car ce sont les postes les moins bien prédits (HANDOFF §6).
- L'écart à l'épargne typique estimée.
- Le risque estimé du mois et le poste qui augmente le plus lors d'un événement (Ramadan, Aïd, rentrée, été).
- Les autres mois de l'année estimés à risque.

## Structure

```
app/_layout.tsx, index.tsx       pile racine et redirection (connexion → profil → tableau de bord)
app/connexion.tsx, inscription.tsx
app/(onglets)/                   onglets du parcours, réservés aux utilisateurs connectés
src/api/schema.d.ts   types GÉNÉRÉS depuis application/docs/openapi.json
src/api/client.ts     client openapi-fetch typé, délai de 10 s, erreurs en français
src/api/erreurs.ts    traduction des erreurs 422, API injoignable
src/api/adresse.ts    adresse par défaut de l'API
src/comptes.ts        inscription, connexion, empreinte du mot de passe
src/conseils.ts       recommandations à partir des sorties de l'API (testé sous Node)
src/profil.ts         variables du profil envoyées aux modèles
src/etat/             état partagé (compte, profil, mois choisi, mois enregistrés, API) et hook de requête
src/stockage.ts       stockage local, par compte
src/libelles.ts       liste unique des 9 catégories et libellés
src/format.ts         « 6 000 DH », « 59,9 % », probabilités
src/ui/               composants (étiquettes Réel / Estimation, sélecteur de mois…) et graphiques
scripts/verifier-api.ts  vérification contre l'API réelle
```

## Régénérer le client après un changement de l'API

```bash
npm run generer:api     # src/api/schema.d.ts depuis ../application/docs/openapi.json
npm run typecheck
```

Le générateur (`openapi-typescript`) est lancé par `npx` dans une version épinglée : il demande TypeScript 5,
alors qu'Expo SDK 58 utilise TypeScript 6.

## Vérifier

```bash
npm run typecheck                         # types de l'application et du script
npm run verifier                          # 24 vérifications contre l'API réelle (http://localhost:8000)
npm run verifier -- http://192.168.1.20:8000
DETAIL=1 npm run verifier                 # affiche aussi les conseils générés
```

Le script vérifie notamment les points suivants :
- les catégories de l'application sont identiques à `/sante` ;
- les dépenses saisies correspondent aux champs `Depenses` de l'API ;
- le profil envoyé contient exactement les variables `Profil` ;
- les conseils ne mélangent pas réel et estimation.

## Limites connues

- Le risque « profils comme le vôtre » est peu fiable sur les données réelles (AUC de 0,62) ; le risque « d'après vos dépenses » l'est davantage (AUC de 0,81). L'application l'affiche comme une estimation du modèle,
  à côté de l'épargne réellement constatée.
- Pour un APK autonome (hors Expo Go) qui appelle l'API en `http://`, il faut autoriser le trafic en clair sur Android,
  par exemple avec `expo-build-properties` (`android.usesCleartextTraffic: true`), ou servir l'API en HTTPS.
