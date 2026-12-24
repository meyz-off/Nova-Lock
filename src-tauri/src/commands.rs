use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::Argon2;
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use rand::seq::SliceRandom;
use rand::{Rng, RngCore};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

const VAULT_FILE: &str = "vault.json";
const VAULT_VERSION: u32 = 1;

#[derive(Serialize, Deserialize, Clone)]
pub struct Entry {
    pub id: String,
    pub title: String,
    pub username: String,
    pub password: String,
    pub url: String,
    pub notes: String,
    pub created_at: u64,
    pub updated_at: u64,
}

#[derive(Deserialize)]
pub struct EntryInput {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub notes: String,
}

#[derive(Serialize, Deserialize)]
struct VaultFile {
    version: u32,
    salt: String,
    nonce: String,
    data: String,
}

struct Unlocked {
    key: [u8; 32],
    salt: [u8; 16],
    entries: Vec<Entry>,
    path: PathBuf,
}

pub struct VaultState {
    inner: Mutex<Option<Unlocked>>,
}

impl Default for VaultState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(None),
        }
    }
}

fn now_ts() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn random_bytes<const N: usize>() -> [u8; N] {
    let mut bytes = [0u8; N];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    bytes
}

fn new_id() -> String {
    random_bytes::<8>()
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect()
}

fn vault_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Impossible de trouver le dossier de données : {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Impossible de créer le dossier de données : {e}"))?;
    Ok(dir.join(VAULT_FILE))
}

fn derive_key(password: &str, salt: &[u8]) -> Result<[u8; 32], String> {
    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(password.as_bytes(), salt, &mut key)
        .map_err(|e| format!("Erreur de dérivation de clé : {e}"))?;
    Ok(key)
}

fn encrypt_entries(key: &[u8; 32], entries: &[Entry]) -> Result<(String, String), String> {
    let plaintext = serde_json::to_vec(entries)
        .map_err(|e| format!("Erreur de sérialisation du coffre : {e}"))?;
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|_| "Clé de chiffrement invalide.".to_string())?;
    let nonce_bytes = random_bytes::<12>();
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_ref())
        .map_err(|_| "Erreur de chiffrement du coffre.".to_string())?;
    Ok((B64.encode(nonce_bytes), B64.encode(ciphertext)))
}

fn decrypt_entries(key: &[u8; 32], nonce_b64: &str, data_b64: &str) -> Result<Vec<Entry>, String> {
    let nonce_bytes = B64
        .decode(nonce_b64)
        .map_err(|_| "Coffre corrompu : nonce invalide.".to_string())?;
    if nonce_bytes.len() != 12 {
        return Err("Coffre corrompu : nonce invalide.".to_string());
    }
    let ciphertext = B64
        .decode(data_b64)
        .map_err(|_| "Coffre corrompu : données invalides.".to_string())?;
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|_| "Clé de chiffrement invalide.".to_string())?;
    let plaintext = cipher
        .decrypt(Nonce::from_slice(&nonce_bytes), ciphertext.as_ref())
        .map_err(|_| "Mot de passe maître incorrect.".to_string())?;
    serde_json::from_slice(&plaintext)
        .map_err(|_| "Coffre corrompu : contenu illisible.".to_string())
}

fn save_vault(unlocked: &Unlocked) -> Result<(), String> {
    let (nonce, data) = encrypt_entries(&unlocked.key, &unlocked.entries)?;
    let file = VaultFile {
        version: VAULT_VERSION,
        salt: B64.encode(unlocked.salt),
        nonce,
        data,
    };
    let json = serde_json::to_string_pretty(&file)
        .map_err(|e| format!("Erreur de sérialisation du coffre : {e}"))?;
    let tmp_path = unlocked.path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("Impossible d'écrire le coffre : {e}"))?;
    fs::rename(&tmp_path, &unlocked.path)
        .map_err(|e| format!("Impossible de sauvegarder le coffre : {e}"))?;
    Ok(())
}

fn read_vault_file(path: &PathBuf) -> Result<VaultFile, String> {
    let raw = fs::read_to_string(path)
        .map_err(|e| format!("Impossible de lire le coffre : {e}"))?;
    let file: VaultFile = serde_json::from_str(&raw)
        .map_err(|_| "Coffre corrompu : format invalide.".to_string())?;
    if file.version != VAULT_VERSION {
        return Err("Version du coffre non prise en charge.".to_string());
    }
    Ok(file)
}

fn validate_input(input: &EntryInput) -> Result<(), String> {
    if input.title.trim().is_empty() {
        return Err("Le titre est obligatoire.".to_string());
    }
    Ok(())
}

/// Export le coffre chiffré (nonce + données) pour sauvegarde externe.
#[tauri::command]
pub fn export_vault(app: AppHandle) -> Result<(String, String), String> {
    let path = vault_path(&app)?;
    let file = read_vault_file(&path)?;
    Ok((file.nonce, file.data))
}

/// Remplace le coffre par un contenu chiffré fourni (import).
#[tauri::command]
pub fn import_vault(
    app: AppHandle,
    state: State<'_, VaultState>,
    nonce: String,
    data: String,
) -> Result<Vec<Entry>, String> {
    let path = vault_path(&app)?;
    let _ = read_vault_file(&path)?;
    let file = VaultFile {
        version: VAULT_VERSION,
        salt: B64.encode(random_bytes::<16>()),
        nonce,
        data,
    };
    let json = serde_json::to_string_pretty(&file)
        .map_err(|e| format!("Erreur de sérialisation du coffre : {e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("Impossible d'écrire le coffre : {e}"))?;
    fs::rename(&tmp_path, &path)
        .map_err(|e| format!("Impossible de sauvegarder le coffre : {e}"))?;
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    *guard = None;
    Ok(Vec::new())
}

/// Change le mot de passe maître tout en conservant les mêmes entrées.
#[tauri::command]
pub fn change_master_password(
    app: AppHandle,
    state: State<'_, VaultState>,
    old_password: String,
    new_password: String,
) -> Result<Vec<Entry>, String> {
    if new_password.chars().count() < 8 {
        return Err("Le nouveau mot de passe maître doit contenir au moins 8 caractères.".to_string());
    }
    let path = vault_path(&app)?;
    let file = read_vault_file(&path)?;
    let salt = B64.decode(&file.salt)
        .map_err(|_| "Coffre corrompu : salt invalide.".to_string())?;
    let key = derive_key(&old_password, &salt)?;
    let entries = decrypt_entries(&key, &file.nonce, &file.data)?;
    let new_key = derive_key(&new_password, &salt)?;
    let (nonce, data) = encrypt_entries(&new_key, &entries)?;
    let new_file = VaultFile {
        version: VAULT_VERSION,
        salt: B64.encode(salt),
        nonce,
        data,
    };
    let json = serde_json::to_string_pretty(&new_file)
        .map_err(|e| format!("Erreur de sérialisation du coffre : {e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("Impossible d'écrire le coffre : {e}"))?;
    fs::rename(&tmp_path, &path)
        .map_err(|e| format!("Impossible de sauvegarder le coffre : {e}"))?;
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    *guard = Some(Unlocked {
        key: new_key,
        salt,
        entries,
        path,
    });
    Ok(entries)
}

#[tauri::command]
pub fn vault_exists(app: AppHandle) -> Result<bool, String> {
    Ok(vault_path(&app)?.exists())
}

#[tauri::command]
pub fn create_vault(
    app: AppHandle,
    state: State<'_, VaultState>,
    password: String,
) -> Result<Vec<Entry>, String> {
    if password.chars().count() < 8 {
        return Err("Le mot de passe maître doit contenir au moins 8 caractères.".to_string());
    }
    let path = vault_path(&app)?;
    if path.exists() {
        return Err("Un coffre existe déjà.".to_string());
    }
    let salt = random_bytes::<16>();
    let key = derive_key(&password, &salt)?;
    let unlocked = Unlocked {
        key,
        salt,
        entries: Vec::new(),
        path,
    };
    save_vault(&unlocked)?;
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "État du coffre indisponible.".to_string())?;
    *guard = Some(unlocked);
    Ok(Vec::new())
}

#[tauri::command]
pub fn unlock(
    app: AppHandle,
    state: State<'_, VaultState>,
    password: String,
) -> Result<Vec<Entry>, String> {
    let path = vault_path(&app)?;
    if !path.exists() {
        return Err("Aucun coffre n'existe encore.".to_string());
    }
    let file = read_vault_file(&path)?;
    let salt_vec = B64
        .decode(&file.salt)
        .map_err(|_| "Coffre corrompu : sel invalide.".to_string())?;
    if salt_vec.len() != 16 {
        return Err("Coffre corrompu : sel invalide.".to_string());
    }
    let mut salt = [0u8; 16];
    salt.copy_from_slice(&salt_vec);
    let key = derive_key(&password, &salt)?;
    let entries = decrypt_entries(&key, &file.nonce, &file.data)?;
    let unlocked = Unlocked {
        key,
        salt,
        entries: entries.clone(),
        path,
    };
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "État du coffre indisponible.".to_string())?;
    *guard = Some(unlocked);
    Ok(entries)
}

#[tauri::command]
pub fn lock(state: State<'_, VaultState>) -> Result<(), String> {
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "État du coffre indisponible.".to_string())?;
    *guard = None;
    Ok(())
}

#[tauri::command]
pub fn add_entry(state: State<'_, VaultState>, input: EntryInput) -> Result<Entry, String> {
    validate_input(&input)?;
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "État du coffre indisponible.".to_string())?;
    let unlocked = guard
        .as_mut()
        .ok_or_else(|| "Le coffre est verrouillé.".to_string())?;
    let now = now_ts();
    let entry = Entry {
        id: new_id(),
        title: input.title.trim().to_string(),
        username: input.username.trim().to_string(),
        password: input.password,
        url: input.url.trim().to_string(),
        notes: input.notes.trim().to_string(),
        created_at: now,
        updated_at: now,
    };
    unlocked.entries.push(entry.clone());
    save_vault(unlocked)?;
    Ok(entry)
}

#[tauri::command]
pub fn update_entry(state: State<'_, VaultState>, entry: Entry) -> Result<Entry, String> {
    if entry.title.trim().is_empty() {
        return Err("Le titre est obligatoire.".to_string());
    }
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "État du coffre indisponible.".to_string())?;
    let unlocked = guard
        .as_mut()
        .ok_or_else(|| "Le coffre est verrouillé.".to_string())?;
    let existing = unlocked
        .entries
        .iter_mut()
        .find(|item| item.id == entry.id)
        .ok_or_else(|| "Entrée introuvable.".to_string())?;
    existing.title = entry.title.trim().to_string();
    existing.username = entry.username.trim().to_string();
    existing.password = entry.password;
    existing.url = entry.url.trim().to_string();
    existing.notes = entry.notes.trim().to_string();
    existing.updated_at = now_ts();
    let updated = existing.clone();
    save_vault(unlocked)?;
    Ok(updated)
}

#[tauri::command]
pub fn delete_entry(state: State<'_, VaultState>, id: String) -> Result<(), String> {
    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "État du coffre indisponible.".to_string())?;
    let unlocked = guard
        .as_mut()
        .ok_or_else(|| "Le coffre est verrouillé.".to_string())?;
    let before = unlocked.entries.len();
    unlocked.entries.retain(|item| item.id != id);
    if unlocked.entries.len() == before {
        return Err("Entrée introuvable.".to_string());
    }
    save_vault(unlocked)?;
    Ok(())
}

#[tauri::command]
pub fn generate_password(
    length: usize,
    uppercase: bool,
    digits: bool,
    symbols: bool,
) -> Result<String, String> {
    let length = length.clamp(4, 128);
    let mut sets: Vec<&str> = vec!["abcdefghijkmnopqrstuvwxyz"];
    if uppercase {
        sets.push("ABCDEFGHJKLMNPQRSTUVWXYZ");
    }
    if digits {
        sets.push("23456789");
    }
    if symbols {
        sets.push("!@#$%^&*()-_=+[]{};:,.?/");
    }
    let mut rng = rand::thread_rng();
    let mut chars: Vec<char> = Vec::with_capacity(length);
    for set in &sets {
        let pick = set
            .chars()
            .collect::<Vec<char>>()
            .choose(&mut rng)
            .copied()
            .unwrap_or('a');
        chars.push(pick);
    }
    let all: Vec<char> = sets.iter().flat_map(|set| set.chars()).collect();
    while chars.len() < length {
        let pick = all.choose(&mut rng).copied().unwrap_or('a');
        chars.push(pick);
    }
    chars.shuffle(&mut rng);
    let _ = rng.gen::<u8>();
    Ok(chars.into_iter().collect())
}
