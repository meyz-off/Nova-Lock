# NovaLock 🔐

Gestionnaire de mots de passe local et multiplateforme construit avec **Tauri 2, Rust, Vite et JavaScript**.

## Plateformes ciblées
- **Windows** : installateurs MSI et NSIS
- **macOS** : DMG
- **Linux** : AppImage et DEB
- **Android** : APK (AAB pourra être ajouté pour la distribution Play Store)

## Architecture
- `src/` : interface partagée entre les plateformes.
- `src-tauri/` : cœur Rust, chiffrement et intégration native.
- `.github/workflows/build.yml` : compilation automatisée sur Windows, macOS, Linux et Android.

Le coffre est conçu pour rester local et chiffré. Ne publiez jamais de coffre, de sauvegarde personnelle ou de secret dans ce dépôt.

## Développement
Prérequis : Node.js 20+, Rust stable et les dépendances système Tauri adaptées à votre OS.

```bash
npm ci
npm run tauri:dev
npm run tauri:build
```

### Android
Installez Android Studio et le SDK Android, puis initialisez le projet Android Tauri :

```bash
npm run android:init
npm run android:build
```

La compilation Android nécessite les cibles Rust Android et le SDK/NDK. Certaines intégrations natives et permissions peuvent nécessiter des ajustements propres à Android.

## Sécurité
- Le mot de passe maître ne doit jamais être stocké en clair.
- Les données du coffre doivent rester chiffrées au repos.
- Aucun secret ou fichier de coffre ne doit être ajouté au dépôt.
- Les builds publiés doivent être vérifiés avant distribution.
