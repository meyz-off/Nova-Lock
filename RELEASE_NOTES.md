# Notes de version NovaLock 1.0.0

## NovaLock 1.0.0

### Points clés
- Gestion de mots de passe sécurisé avec AES-GCM et Argon2id
- Zéroisation de la mémoire et verrouillage du coffre-fort
- Export et import de vault
- Changement du mot de passe maître
- Build Tauri v2, script `icon`, CSP renforcé
- Support Android (APK)

### Binaires
- NovaLock PC (Windows/macOS/Linux) — build via `npm run tauri:build`
- NovaLock Android (APK) — build via `npm run android:build`

## Instructions de build
```
npm install
npm run tauri:build
```
Pour Android : `npm run android:build -- --release`
