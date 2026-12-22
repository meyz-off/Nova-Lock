# NovaLock

NovaLock est un gestionnaire de mots de passe construit avec Tauri 2, Rust, Vite et JavaScript.

## Plateformes prévues

- Windows : installateurs NSIS / MSI
- macOS : DMG
- Linux : AppImage / DEB
- Android : APK

## État du dépôt

Le dépôt contient actuellement les premiers fichiers de configuration multiplateforme et le workflow GitHub Actions. L'importation complète du projet source fourni dans l'archive `novalock-pc.zip` reste à effectuer avant de pouvoir compiler l'application : les sources de l'interface (`src/`) et les modules Rust (`src-tauri/src/`) doivent être présents.

Les builds CI ne seront donc pas considérés comme validés tant que cette importation n'est pas terminée et que les quatre cibles n'ont pas passé leurs compilations.

## Prérequis

- Node.js 20+
- Rust stable
- Dépendances système Tauri adaptées à l'OS
- Pour Android : Android Studio, Android SDK/NDK et les cibles Rust Android

## Commandes

```bash
npm ci
npm run tauri:dev
npm run tauri:build
```

Android :

```bash
npm run android:init
npm run android:build
```

Le workflow `.github/workflows/build.yml` prépare des jobs de compilation pour Windows, macOS, Linux et Android. Les fichiers générés sont publiés comme artefacts GitHub Actions.

## Sécurité

NovaLock est destiné à conserver les données du coffre localement et sous forme chiffrée. Ne commitez jamais de coffre, de sauvegarde personnelle, de mot de passe ou de clé privée.
