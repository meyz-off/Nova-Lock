# Changelog NovaLock

## [1.0.0] - 2026-12-24

### Ajout
- Gestionnaire de mots de passe sécurisé avec chiffrement AES-GCM
- Dérivation de clé Argon2id pour le mot de passe maître
- Verrouillage automatique et zéroisation de la mémoire sensible
- Commandes Tauri : export_vault, import_vault, change_master_password
- Script `icon` pour générer l'icône de l'application
- Politique de sécurité CSP renforcée (style-src 'self')
- Support Android (APK)

### Build
- Tauri v2
- Vite v5
- Icônes multiplateformes (PNG, ICNS, ICO)

### Documentation
- README mis à jour
