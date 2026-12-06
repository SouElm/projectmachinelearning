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

1. celle saisie dans l'écran **Profil → Adresse de l'API** (bouton « Tester », enregistrée sur l'appareil) ;
2. la variable `EXPO_PUBLIC_API_URL`, par exemple `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000 npm start` ;
3. automatiquement : l'IP du PC qui sert l'application Expo, port 8000.
   Cela couvre le téléphone réel en Wi-Fi et, en général, l'émulateur.
   Sur le web, la machine de la page est utilisée.

| Où tourne l'application | Adresse |
|---|---|
| Émulateur Android | `http://10.0.2.2:8000` (ou l'adresse automatique) |
| Simulateur iOS, web | `http://localhost:8000` |
| Téléphone réel (même Wi-Fi) | `http://<IP du PC>:8000`. L'API doit être lancée avec `--host 0.0.0.0` et le pare-feu Windows doit autoriser le port 8000. |

Si l'API ne répond pas, un bandeau « API injoignable » s'affiche avec un bouton Réessayer.

## Écrans

| Onglet | Endpoint | Contenu |
|---|---|---|
| Profil | `/sante` | revenu, statut, enfants, ville (liste fournie par l'API), « je vis chez ma famille », mois (mois courant par défaut), adresse de l'API |
| Conseil | `/predire` | répartition typique en barres triées (DH et %), épargne typique, alerte (icône et texte), événement du mois, mention « indicatif » |
| Dépenses | `/analyser` | saisie des 8 dépenses et des budgets ; total, épargne réelle, dépassement, budgets dépassés, réel contre conseillé, profil d'après les dépenses, enregistrement dans l'historique |
| Calendrier | `/predire_annee` | risque des 12 mois (≥ 50 % mis en évidence), courbes alimentation, shopping, école et épargne, mois à événement |
| Groupe | `/predire`, `/profils` | profil K-Means : `groupe_selon_depenses` dès que des dépenses sont analysées, sinon le groupe estimé ; comparaison avec la moyenne du groupe |
| Historique | stockage local | mois enregistrés, courbe de l'épargne réelle avec le seuil de 5 % |

Toutes les données (profil, saisies, historique, adresse) restent sur l'appareil (AsyncStorage).

## Structure

```
app/                  écrans (expo-router, un fichier par onglet)
src/api/schema.d.ts   types GÉNÉRÉS depuis application/docs/openapi.json
src/api/client.ts     client openapi-fetch typé, délai de 10 s, erreurs en français
src/api/erreurs.ts    traduction des erreurs 422, API injoignable
src/api/adresse.ts    adresse par défaut de l'API
src/etat/             état partagé (profil, API, analyse, historique) et hook de requête
src/stockage.ts       stockage local
src/format.ts         « 6 000 DH », « 59,9 % », probabilités
src/ui/               composants et graphiques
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
npm run verifier                          # 18 vérifications contre l'API réelle (http://localhost:8000)
npm run verifier -- http://192.168.1.20:8000
```

## Limites connues

- L'alerte est un **indicateur** peu fiable sur les données réelles (AUC de 0,58). L'application la présente comme telle.
- Pour un APK autonome (hors Expo Go) qui appelle l'API en `http://`, il faut autoriser le trafic en clair sur Android,
  par exemple avec `expo-build-properties` (`android.usesCleartextTraffic: true`), ou servir l'API en HTTPS.
