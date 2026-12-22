# NovaLock

NovaLock est un gestionnaire de mots de passe construit avec Tauri 2, Rust, Vite et JavaScript.

## Plateformes prévues

- Windows : installateurs NSIS / MSI
- macOS : DMG
- Linux : AppImage / DEB
- Android : APK

## État du dépôt

Le projet source est complet : interface Vite (`src/`), commandes Rust (`src-tauri/src/`) et configuration Tauri multiplateforme. Le coffre est stocké localement dans le dossier de données de l'application et chiffré avec AES-256-GCM. La clé est dérivée du mot de passe maître avec Argon2id.

## Prérequis

- Node.js 20+
- Rust stable
- Dépendances système Tauri adaptées à l'OS
- Pour Android : Android Studio, Android SDK/NDK et les cibles Rust Android

## Commandes

```bash
npm install
npx tauri icon app-icon.svg
npm run tauri:dev
npm run tauri:build
```

Les icônes générées dans `src-tauri/icons/` ne sont pas versionnées : régénérez-les avec `npx tauri icon app-icon.svg` avant un build local.

Android :

```bash
npm run android:init
npm run android:build
```

Le workflow `.github/workflows/build.yml` prépare des jobs de compilation pour Windows, macOS, Linux et Android. Les fichiers générés sont publiés comme artefacts GitHub Actions.

## Sécurité

NovaLock est destiné à conserver les données du coffre localement et sous forme chiffrée. Ne commitez jamais de coffre, de sauvegarde personnelle, de mot de passe ou de clé privée.
