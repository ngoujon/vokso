# Vokso mobile (Android, iOS, iPad, Mac)

Vraies applications [Capacitor](https://capacitorjs.com) : l'interface est
**embarquée dans l'app** (`src/`, construite dans `www/`), seules les données
viennent de `https://vokso.fr/api` (catalogue, création, images, audio).

- Le **contenu** (épisodes) est toujours à jour, sans republier.
- Une évolution de l'**interface** demande une nouvelle version sur les stores.
- Publication : voir [`docs/STORES.md`](../docs/STORES.md).

## Ce que fait l'app

| Onglet | Contenu |
|---|---|
| Écouter | Épisode à l'antenne, sélection du jour, rayons |
| Créer | Sujet écrit ou dicté au micro, durée, niveau, suivi de la création (reprend après fermeture de l'app) |
| Discothèque | Tous les épisodes, par rayon ou par recherche |
| Bibliothèque | Mes créations, téléchargements hors ligne, écoutes récentes (sur l'appareil, sans compte) |

Lecteur : reprise de position, ±15 / 30 s, vitesse, lecture en arrière-plan et
commandes de l'écran verrouillé. Fiche épisode : texte, partage natif,
téléchargement, signalement.

## Structure

- `src/` : interface en TypeScript sans framework (`lib/` logique testée,
  `screens/` écrans, `ui/` composants, `app.css`).
- `scripts/build-www.mjs` : `src/` → `www/` (généré, non versionné). Le design
  system est copié depuis `site/assets` : une seule source pour le site et les apps.
- `android/`, `ios/` : projets natifs (`fr.vokso.app`). iOS : une seule app pour
  iPhone, iPad et Mac Apple Silicon.
- `tests/` : tests unitaires (`node --test`).
- Fichiers construits : `../exports/` (non versionné).

## Prérequis

```sh
cd mobile && npm install
```

- Node 23.6 ou plus (les tests lancent le TypeScript directement).
- Android : JDK 21 et SDK Android (plateforme 36), par exemple
  `brew install openjdk@21 && brew install --cask android-commandlinetools`.
- iOS / iPad / Mac : Xcode 26 ; un compte Apple Developer seulement pour
  signer et publier (le simulateur n'en a pas besoin).

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` | Aperçu dans un navigateur sur http://localhost:4173 (données de production relayées ; « Générer » crée un vrai épisode) |
| `npm test` / `npm run typecheck` | Tests unitaires / vérification des types |
| `npm run ios:sim` | Construit sans signature et lance dans le simulateur iPhone |
| `npm run android:apk` | APK de debug dans `exports/android/` ; APK + AAB de release signés si `VOKSO_KEYSTORE` est défini (voir `scripts/build-android.sh`) |
| `npm run ios:open` / `npm run android:open` | Reconstruit puis ouvre Xcode / Android Studio |
| `npm run sync` | Reconstruit `www/` et le recopie dans les projets natifs |
| `npm run assets` | Régénère icônes et écrans de lancement depuis la marque |

`VOKSO_ORIGIN=https://autre-site npm run sync` construit une app qui parle à un
autre serveur (il doit autoriser les origines `capacitor://localhost` et
`https://localhost`, voir `webserver/api/config/cors.php`).

## Côté API

L'app utilise les routes publiques du site, plus deux routes faites pour elle :
`GET /api/episode?id=` (fiche en JSON) et `POST /api/report` (signalement).

## Version

Avant chaque publication, augmenter `versionCode` / `versionName` dans
`android/app/build.gradle` et `CURRENT_PROJECT_VERSION` / `MARKETING_VERSION`
dans le projet Xcode.
