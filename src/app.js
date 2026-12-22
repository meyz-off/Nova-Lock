import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import "./style.css";
import appIconUrl from "../app-icon.svg?url";

const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
document.documentElement.classList.toggle("is-mobile", isMobile);

const appEl = document.querySelector("#app");

const state = {
  screen: "loading",
  entries: [],
  view: "vault",
  search: "",
  revealed: new Set(),
  editingId: null,
  modal: null,
  toast: null,
  generator: {
    password: "",
    length: 20,
    uppercase: true,
    digits: true,
    symbols: true,
  },
  error: "",
};

let toastTimer = null;
let clipboardTimer = null;

const icons = {
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/><path d="M9.5 12.5l1.8 1.8 3.4-3.6"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l16 16"/><path d="M9.9 5.9A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.1 3.9M6.4 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9.3 9.3 0 0 0 4-.9"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 6.5l3 3"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6.5 7l.8 12a2 2 0 0 0 2 1.8h5.4a2 2 0 0 0 2-1.8l.8-12"/></svg>`,
  key: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2.5 2.5M14 9l2 2"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  minimize: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 12h12"/></svg>`,
  maximize: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>`,
  globe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 3.8 5.3 3.8 8.5s-1.3 6.1-3.8 8.5c-2.5-2.4-3.8-5.3-3.8-8.5S9.5 5.9 12 3.5z"/></svg>`,
};

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showToast(message, kind = "info") {
  state.toast = { message, kind };
  clearTimeout(toastTimer);
  renderToast();
  toastTimer = setTimeout(() => {
    state.toast = null;
    renderToast();
  }, 2600);
}

function renderToast() {
  let host = document.querySelector("#toast-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "toast-host";
    document.body.appendChild(host);
  }
  host.innerHTML = state.toast
    ? `<div class="toast toast-${state.toast.kind}">${esc(state.toast.message)}</div>`
    : "";
}

async function copyText(text, label) {
  try {
    await writeText(text);
    clearTimeout(clipboardTimer);
    clipboardTimer = setTimeout(async () => {
      try {
        await writeText("");
        showToast("Presse-papiers effacé", "info");
      } catch {
        /* ignore */
      }
    }, 30000);
    showToast(`${label} copié`, "success");
  } catch {
    showToast("Copie impossible", "error");
  }
}

function titlebarHtml() {
  if (isMobile) return "";
  return `
    <header class="titlebar" data-tauri-drag-region>
      <div class="titlebar-brand" data-tauri-drag-region>
        <img class="titlebar-logo" src="${appIconUrl}" alt="" />
        <span data-tauri-drag-region>NovaLock</span>
      </div>
      <div class="titlebar-controls">
        <button class="win-btn" data-action="win-minimize" aria-label="Réduire">${icons.minimize}</button>
        <button class="win-btn" data-action="win-maximize" aria-label="Agrandir">${icons.maximize}</button>
        <button class="win-btn win-close" data-action="win-close" aria-label="Fermer">${icons.close}</button>
      </div>
    </header>
  `;
}

function authScreenHtml() {
  const isSetup = state.screen === "setup";
  return `
    ${titlebarHtml()}
    <main class="auth">
      <form class="auth-card" id="auth-form">
        <img class="auth-logo" src="${appIconUrl}" alt="NovaLock" />
        <h1>${isSetup ? "Créer votre coffre" : "Déverrouiller NovaLock"}</h1>
        <p class="auth-sub">
          ${
            isSetup
              ? "Choisissez un mot de passe maître. Il protège toutes vos entrées et ne peut pas être récupéré."
              : "Entrez votre mot de passe maître pour accéder à vos mots de passe."
          }
        </p>
        <label class="field">
          <span>Mot de passe maître</span>
          <input type="password" id="master-password" autocomplete="${isSetup ? "new-password" : "current-password"}" placeholder="••••••••••" ${isSetup ? "minlength=\"8\"" : ""} required />
        </label>
        ${
          isSetup
            ? `<label class="field">
                 <span>Confirmer le mot de passe</span>
                 <input type="password" id="master-confirm" autocomplete="new-password" placeholder="••••••••••" required />
               </label>`
            : ""
        }
        ${state.error ? `<div class="form-error">${esc(state.error)}</div>` : ""}
        <button class="btn btn-primary btn-block" type="submit">
          ${isSetup ? "Créer le coffre" : "Déverrouiller"}
        </button>
      </form>
    </main>
  `;
}

function filteredEntries() {
  const query = state.search.trim().toLowerCase();
  const sorted = [...state.entries].sort((a, b) => a.title.localeCompare(b.title, "fr"));
  if (!query) return sorted;
  return sorted.filter((entry) =>
    [entry.title, entry.username, entry.url, entry.notes].some((value) =>
      String(value || "").toLowerCase().includes(query),
    ),
  );
}

function entryCardHtml(entry) {
  const revealed = state.revealed.has(entry.id);
  const initial = (entry.title || "?").trim().charAt(0).toUpperCase() || "?";
  const passwordDisplay = revealed
    ? esc(entry.password || "—")
    : "•".repeat(Math.min(Math.max((entry.password || "").length, 8), 18));
  return `
    <article class="entry-card" data-id="${esc(entry.id)}">
      <div class="entry-avatar">${esc(initial)}</div>
      <div class="entry-main">
        <div class="entry-top">
          <h3>${esc(entry.title)}</h3>
          ${entry.url ? `<span class="entry-url">${icons.globe}${esc(entry.url)}</span>` : ""}
        </div>
        <div class="entry-user">${entry.username ? esc(entry.username) : "<span class=\"muted\">Aucun identifiant</span>"}</div>
        <div class="entry-pass-row">
          <code class="entry-pass ${revealed ? "revealed" : ""}">${passwordDisplay}</code>
          <button class="icon-btn" data-action="toggle-reveal" data-id="${esc(entry.id)}" title="${revealed ? "Masquer" : "Afficher"}">
            ${revealed ? icons.eyeOff : icons.eye}
          </button>
        </div>
        ${entry.notes ? `<p class="entry-notes">${esc(entry.notes)}</p>` : ""}
      </div>
      <div class="entry-actions">
        <button class="icon-btn" data-action="copy-password" data-id="${esc(entry.id)}" title="Copier le mot de passe">${icons.copy}</button>
        ${entry.username ? `<button class="icon-btn" data-action="copy-username" data-id="${esc(entry.id)}" title="Copier l'identifiant">${icons.key}</button>` : ""}
        <button class="icon-btn" data-action="edit-entry" data-id="${esc(entry.id)}" title="Modifier">${icons.edit}</button>
        <button class="icon-btn danger" data-action="delete-entry" data-id="${esc(entry.id)}" title="Supprimer">${icons.trash}</button>
      </div>
    </article>
  `;
}

function vaultViewHtml() {
  const entries = filteredEntries();
  const emptyVault = state.entries.length === 0;
  return `
    <div class="view-head">
      <div>
        <h1>Mon coffre</h1>
        <p class="muted">${state.entries.length} entr${state.entries.length === 1 ? "ée" : "ées"} enregistrée${state.entries.length === 1 ? "" : "s"}</p>
      </div>
      <button class="btn btn-primary" data-action="new-entry">${icons.plus}<span>Nouvelle entrée</span></button>
    </div>
    ${
      emptyVault
        ? `<div class="empty-state">
             <img class="empty-app-icon" src="${appIconUrl}" alt="" />
             <h2>Votre coffre est vide</h2>
             <p>Ajoutez votre premier mot de passe. Il sera chiffré et stocké uniquement sur cet appareil.</p>
             <button class="btn btn-primary" data-action="new-entry">${icons.plus}<span>Ajouter une entrée</span></button>
           </div>`
        : `<div class="search-box">
             ${icons.search}
             <input type="search" id="search-input" placeholder="Rechercher un titre, un identifiant, un site…" value="${esc(state.search)}" />
           </div>
           <div class="entry-list">
             ${
               entries.length
                 ? entries.map(entryCardHtml).join("")
                 : `<div class="empty-state small"><h2>Aucun résultat</h2><p>Aucune entrée ne correspond à votre recherche.</p></div>`
             }
           </div>`
    }
  `;
}

function generatorViewHtml() {
  const gen = state.generator;
  return `
    <div class="view-head">
      <div>
        <h1>Générateur</h1>
        <p class="muted">Créez un mot de passe fort et aléatoire.</p>
      </div>
    </div>
    <div class="generator-card">
      <div class="generated-box">
        <code id="generated-password">${esc(gen.password || "Cliquez sur Générer")}</code>
        <button class="btn btn-ghost" data-action="generate">${icons.refresh}<span>Générer</span></button>
      </div>
      <div class="gen-options">
        <label class="range-row">
          <span>Longueur</span>
          <input type="range" id="gen-length" min="6" max="64" value="${gen.length}" />
          <strong id="gen-length-value">${gen.length}</strong>
        </label>
        <label class="check-row"><input type="checkbox" id="gen-upper" ${gen.uppercase ? "checked" : ""} /><span>Majuscules (A-Z)</span></label>
        <label class="check-row"><input type="checkbox" id="gen-digits" ${gen.digits ? "checked" : ""} /><span>Chiffres (0-9)</span></label>
        <label class="check-row"><input type="checkbox" id="gen-symbols" ${gen.symbols ? "checked" : ""} /><span>Symboles (!@#$…)</span></label>
      </div>
      <div class="gen-actions">
        <button class="btn btn-ghost" data-action="copy-generated">${icons.copy}<span>Copier</span></button>
        <button class="btn btn-primary" data-action="use-generated">${icons.plus}<span>Nouvelle entrée avec ce mot de passe</span></button>
      </div>
    </div>
  `;
}

function vaultScreenHtml() {
  return `
    ${titlebarHtml()}
    <div class="workspace">
      <aside class="sidebar">
        <nav class="nav">
          <button class="nav-item ${state.view === "vault" ? "active" : ""}" data-action="go-vault">${icons.shield}<span>Coffre</span></button>
          <button class="nav-item ${state.view === "generator" ? "active" : ""}" data-action="go-generator">${icons.key}<span>Générateur</span></button>
        </nav>
        <div class="sidebar-footer">
          <button class="btn btn-ghost btn-block" data-action="lock">${icons.lock}<span>Verrouiller</span></button>
        </div>
      </aside>
      <section class="content">${state.view === "vault" ? vaultViewHtml() : generatorViewHtml()}</section>
    </div>
    ${state.modal ? modalHtml() : ""}
  `;
}

function entryModalHtml() {
  const entry = state.modal.entry;
  const isEdit = Boolean(state.editingId);
  return `
    <div class="modal-overlay" data-action="close-modal">
      <form class="modal" id="entry-form" data-stop="1">
        <div class="modal-head">
          <h2>${isEdit ? "Modifier l'entrée" : "Nouvelle entrée"}</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Fermer">${icons.close}</button>
        </div>
        <label class="field">
          <span>Titre *</span>
          <input type="text" id="entry-title" value="${esc(entry.title)}" placeholder="Ex. Banque, Gmail…" required autofocus />
        </label>
        <label class="field">
          <span>Identifiant</span>
          <input type="text" id="entry-username" value="${esc(entry.username)}" placeholder="Nom d'utilisateur ou e-mail" autocomplete="off" />
        </label>
        <label class="field">
          <span>Mot de passe</span>
          <div class="input-with-actions">
            <input type="password" id="entry-password" value="${esc(entry.password)}" placeholder="Mot de passe" autocomplete="off" />
            <button type="button" class="icon-btn" data-action="toggle-modal-password" title="Afficher / masquer">${icons.eye}</button>
            <button type="button" class="icon-btn" data-action="fill-generated" title="Générer un mot de passe">${icons.key}</button>
          </div>
        </label>
        <label class="field">
          <span>Site web</span>
          <input type="text" id="entry-url" value="${esc(entry.url)}" placeholder="https://exemple.com" autocomplete="off" />
        </label>
        <label class="field">
          <span>Notes</span>
          <textarea id="entry-notes" rows="3" placeholder="Informations complémentaires…">${esc(entry.notes)}</textarea>
        </label>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">Annuler</button>
          <button type="submit" class="btn btn-primary">${isEdit ? "Enregistrer" : "Ajouter"}</button>
        </div>
      </form>
    </div>
  `;
}

function confirmModalHtml() {
  return `
    <div class="modal-overlay" data-action="close-modal">
      <div class="modal modal-small" data-stop="1">
        <div class="modal-head">
          <h2>Supprimer l'entrée ?</h2>
        </div>
        <p class="muted">« ${esc(state.modal.title)} » sera définitivement supprimée de votre coffre.</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">Annuler</button>
          <button type="button" class="btn btn-danger" data-action="confirm-delete">Supprimer</button>
        </div>
      </div>
    </div>
  `;
}

function modalHtml() {
  return state.modal.type === "entry" ? entryModalHtml() : confirmModalHtml();
}

function render() {
  if (state.screen === "loading") {
    appEl.innerHTML = `${titlebarHtml()}<main class="auth"><div class="auth-card"><img class="auth-logo" src="${appIconUrl}" alt="NovaLock" /><p class="muted">Chargement…</p></div></main>`;
    return;
  }
  if (state.screen === "setup" || state.screen === "unlock") {
    appEl.innerHTML = authScreenHtml();
    const input = document.querySelector("#master-password");
    if (input) input.focus();
    return;
  }
  appEl.innerHTML = vaultScreenHtml();
  if (state.view === "vault") {
    const searchInput = document.querySelector("#search-input");
    if (searchInput && document.activeElement !== searchInput) {
      const pos = searchInput.value.length;
      searchInput.focus();
      searchInput.setSelectionRange(pos, pos);
    }
  }
  if (state.modal?.type === "entry") {
    const titleInput = document.querySelector("#entry-title");
    if (titleInput && !state.modal.focused) {
      titleInput.focus();
      state.modal.focused = true;
    }
  }
}

function updateVaultView() {
  const content = document.querySelector(".content");
  if (!content || state.view !== "vault") return;
  const searchInput = document.querySelector("#search-input");
  const focused = document.activeElement === searchInput;
  const pos = searchInput?.selectionStart ?? null;
  content.innerHTML = vaultViewHtml();
  const nextSearch = document.querySelector("#search-input");
  if (focused && nextSearch) {
    nextSearch.focus();
    if (pos !== null) nextSearch.setSelectionRange(pos, pos);
  }
}

async function generatePassword() {
  const gen = state.generator;
  try {
    gen.password = await invoke("generate_password", {
      length: gen.length,
      uppercase: gen.uppercase,
      digits: gen.digits,
      symbols: gen.symbols,
    });
  } catch (error) {
    showToast(String(error), "error");
  }
}

async function refreshGenerator() {
  await generatePassword();
  render();
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const password = document.querySelector("#master-password").value;
  state.error = "";
  if (state.screen === "setup") {
    const confirm = document.querySelector("#master-confirm").value;
    if (password.length < 8) {
      state.error = "Le mot de passe maître doit contenir au moins 8 caractères.";
      render();
      return;
    }
    if (password !== confirm) {
      state.error = "Les deux mots de passe ne correspondent pas.";
      render();
      return;
    }
    try {
      state.entries = await invoke("create_vault", { password });
      state.screen = "vault";
      state.view = "vault";
      render();
      showToast("Coffre créé", "success");
    } catch (error) {
      state.error = String(error);
      render();
    }
    return;
  }
  try {
    state.entries = await invoke("unlock", { password });
    state.screen = "vault";
    state.view = "vault";
    state.search = "";
    render();
  } catch (error) {
    state.error = String(error);
    render();
  }
}

function openEntryModal(entry = null) {
  state.editingId = entry?.id ?? null;
  state.modal = {
    type: "entry",
    entry: entry
      ? { ...entry }
      : { title: "", username: "", password: "", url: "", notes: "" },
    focused: false,
  };
  render();
}

async function handleEntrySubmit(event) {
  event.preventDefault();
  const payload = {
    title: document.querySelector("#entry-title").value,
    username: document.querySelector("#entry-username").value,
    password: document.querySelector("#entry-password").value,
    url: document.querySelector("#entry-url").value,
    notes: document.querySelector("#entry-notes").value,
  };
  if (!payload.title.trim()) {
    showToast("Le titre est obligatoire", "error");
    return;
  }
  try {
    if (state.editingId) {
      const existing = state.entries.find((item) => item.id === state.editingId);
      const updated = await invoke("update_entry", {
        entry: {
          ...existing,
          ...payload,
        },
      });
      state.entries = state.entries.map((item) =>
        item.id === updated.id ? updated : item,
      );
      showToast("Entrée modifiée", "success");
    } else {
      const added = await invoke("add_entry", { input: payload });
      state.entries = [...state.entries, added];
      showToast("Entrée ajoutée", "success");
    }
    state.modal = null;
    state.editingId = null;
    render();
  } catch (error) {
    showToast(String(error), "error");
  }
}

async function handleAction(action, target) {
  const id = target.dataset.id;
  const entry = id ? state.entries.find((item) => item.id === id) : null;
  switch (action) {
    case "win-minimize":
      await getCurrentWindow().minimize();
      break;
    case "win-maximize":
      await getCurrentWindow().toggleMaximize();
      break;
    case "win-close":
      await getCurrentWindow().close();
      break;
    case "new-entry":
      openEntryModal();
      break;
    case "edit-entry":
      if (entry) openEntryModal(entry);
      break;
    case "delete-entry":
      if (entry) {
        state.modal = { type: "confirm", id: entry.id, title: entry.title };
        render();
      }
      break;
    case "confirm-delete": {
      const deletingId = state.modal.id;
      try {
        await invoke("delete_entry", { id: deletingId });
        state.entries = state.entries.filter((item) => item.id !== deletingId);
        state.revealed.delete(deletingId);
        state.modal = null;
        render();
        showToast("Entrée supprimée", "success");
      } catch (error) {
        showToast(String(error), "error");
      }
      break;
    }
    case "toggle-reveal":
      if (entry) {
        if (state.revealed.has(entry.id)) state.revealed.delete(entry.id);
        else state.revealed.add(entry.id);
        updateVaultView();
      }
      break;
    case "copy-password":
      if (entry) await copyText(entry.password || "", "Mot de passe");
      break;
    case "copy-username":
      if (entry) await copyText(entry.username || "", "Identifiant");
      break;
    case "lock":
      await invoke("lock");
      state.screen = "unlock";
      state.entries = [];
      state.revealed.clear();
      state.search = "";
      state.view = "vault";
      state.modal = null;
      state.error = "";
      render();
      break;
    case "go-vault":
      state.view = "vault";
      render();
      break;
    case "go-generator":
      state.view = "generator";
      render();
      if (!state.generator.password) await refreshGenerator();
      break;
    case "generate":
      await refreshGenerator();
      break;
    case "copy-generated":
      if (state.generator.password) await copyText(state.generator.password, "Mot de passe");
      break;
    case "use-generated": {
      if (!state.generator.password) await generatePassword();
      state.editingId = null;
      state.modal = {
        type: "entry",
        entry: { title: "", username: "", password: state.generator.password, url: "", notes: "" },
        focused: false,
      };
      render();
      break;
    }
    case "toggle-modal-password": {
      const input = document.querySelector("#entry-password");
      if (input) input.type = input.type === "password" ? "text" : "password";
      break;
    }
    case "fill-generated": {
      if (!state.generator.password) await generatePassword();
      const input = document.querySelector("#entry-password");
      if (input) {
        input.value = state.generator.password;
        input.type = "text";
      }
      state.modal.entry.password = state.generator.password;
      break;
    }
    case "close-modal":
      state.modal = null;
      state.editingId = null;
      render();
      break;
    default:
      break;
  }
}

appEl.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;
  if (action === "close-modal" && event.target.closest("[data-stop]") && event.target !== target) {
    return;
  }
  handleAction(action, target);
});

appEl.addEventListener("submit", (event) => {
  if (event.target.id === "auth-form") {
    handleAuthSubmit(event);
  } else if (event.target.id === "entry-form") {
    handleEntrySubmit(event);
  }
});

appEl.addEventListener("input", (event) => {
  if (event.target.id === "search-input") {
    state.search = event.target.value;
    updateVaultView();
  } else if (event.target.id === "gen-length") {
    state.generator.length = Number(event.target.value);
    const label = document.querySelector("#gen-length-value");
    if (label) label.textContent = String(state.generator.length);
    generatePassword().then(() => {
      const out = document.querySelector("#generated-password");
      if (out) out.textContent = state.generator.password;
    });
  }
});

appEl.addEventListener("change", (event) => {
  const gen = state.generator;
  if (event.target.id === "gen-upper") gen.uppercase = event.target.checked;
  else if (event.target.id === "gen-digits") gen.digits = event.target.checked;
  else if (event.target.id === "gen-symbols") gen.symbols = event.target.checked;
  else return;
  generatePassword().then(() => {
    const out = document.querySelector("#generated-password");
    if (out) out.textContent = gen.password;
  });
});

appEl.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.modal) {
    state.modal = null;
    state.editingId = null;
    render();
  }
});

async function init() {
  render();
  try {
    const exists = await invoke("vault_exists");
    state.screen = exists ? "unlock" : "setup";
  } catch {
    state.screen = "unlock";
  }
  render();
}

init();
