const API_URL = "https://api.d1.dev.mm-cp.uk";

const params = new URLSearchParams(window.location.search);
const PROJECT_ID = params.get("id");

if (!PROJECT_ID) {
    alert("Aucun ID de projet spécifié dans l'URL.");
    window.location.href = "projets.html";
}

const CATALOG_OPTIONS = [
    { id: "opt-dns", title: "Nom de domaine & Configuration DNS" },
    { id: "opt-seo", title: "Référencement SEO Technique & Sitemap" },
    { id: "opt-analytics", title: "Tableau de bord Analytics & Audience" },
    { id: "opt-form", title: "Formulaire de contact & Notifications Email" },
    { id: "opt-blog", title: "Système d'Actualités / Blog administrable" },
    { id: "opt-auth", title: "Espace Membre & Authentification" },
    { id: "opt-booking", title: "Prise de rendez-vous / Agenda en ligne" },
    { id: "opt-payment", title: "Paiement en ligne Stripe (Cartes, Apple Pay)" },
    { id: "opt-subscriptions", title: "Abonnements récurrents & Facturation" },
    { id: "opt-multilang", title: "Site Multilingue (FR / EN / ES...)" },
    { id: "opt-ai-chat", title: "Assistant IA / Chatbot sur-mesure" },
    { id: "opt-api", title: "API REST sur-mesure & Webhooks" },
    { id: "opt-storage", title: "Stockage de fichiers Cloud sécurisé (R2)" },
    { id: "opt-admin", title: "Panel d'administration complet" },
    { id: "opt-pwa", title: "Application installable (PWA Mobile/Desktop)" },
    { id: "opt-perf", title: "Optimisation haute performance & Cache Edge" }
];

let currentProject = null;
let allUsers = [];
let projectFiles = [];
let selectedOptionIds = new Set();

async function callWorker(payload) {
    const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const text = await res.text();
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error(`Réponse non-JSON (${res.status}) : ${text.slice(0, 140)}`);
    }
    if (!res.ok || data.error) {
        throw new Error(data.error || `Erreur HTTP ${res.status}`);
    }
    return data;
}

// Téléchargement direct forcé via Blob (n'ouvre pas d'onglet)
async function triggerDirectDownload(r2Key, fileName) {
    try {
        const fileUrl = `${API_URL}/file?key=${encodeURIComponent(r2Key)}&download=1`;
        const response = await fetch(fileUrl);
        if (!response.ok) throw new Error("Échec du téléchargement R2");

        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
    } catch (err) {
        alert("Erreur téléchargement : " + err.message);
    }
}

// Visualiseur intégré
async function openFileViewer(file) {
    const modal = document.getElementById("file-viewer-modal");
    const body = document.getElementById("viewer-body");
    const titleEl = document.getElementById("viewer-file-title");
    const dlBtn = document.getElementById("viewer-download-btn");

    titleEl.textContent = file.file_name;
    dlBtn.onclick = () => triggerDirectDownload(file.r2_key, file.file_name);

    const fileUrl = `${API_URL}/file?key=${encodeURIComponent(file.r2_key)}`;
    const mime = (file.mime_type || "").toLowerCase();
    const ext = file.file_name.split(".").pop().toLowerCase();

    body.innerHTML = `<div class="viewer-loading">Chargement de l'aperçu...</div>`;
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");

    if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(ext)) {
        body.innerHTML = `<img src="${fileUrl}" alt="${file.file_name}" class="viewer-media-img">`;
    } else if (mime === "application/pdf" || ext === "pdf") {
        body.innerHTML = `<iframe src="${fileUrl}" class="viewer-iframe"></iframe>`;
    } else if (mime.startsWith("video/") || ["mp4", "webm", "mov"].includes(ext)) {
        body.innerHTML = `<video src="${fileUrl}" controls class="viewer-media-video"></video>`;
    } else if (mime.startsWith("audio/") || ["mp3", "wav", "ogg", "m4a"].includes(ext)) {
        body.innerHTML = `<audio src="${fileUrl}" controls style="width: 100%; max-width: 500px;"></audio>`;
    } else if (
        mime.startsWith("text/") ||
        ["json", "js", "ts", "html", "css", "sql", "md", "txt", "xml", "toml", "csv"].includes(ext)
    ) {
        try {
            const txtRes = await fetch(fileUrl);
            const text = await txtRes.text();
            const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
            body.innerHTML = `<pre class="viewer-code-pre"><code>${escaped}</code></pre>`;
        } catch {
            body.innerHTML = `<p>Impossible d'afficher le texte brut. Utilise le bouton Télécharger.</p>`;
        }
    } else {
        body.innerHTML = `
            <div class="viewer-unsupported">
                <p>Aucun aperçu visuel disponible pour ce format (<strong>.${ext}</strong>).</p>
                <button type="button" class="btn-primary" id="viewer-fallback-dl">Télécharger ${file.file_name}</button>
            </div>
        `;
        document.getElementById("viewer-fallback-dl").onclick = () => triggerDirectDownload(file.r2_key, file.file_name);
    }
}

document.getElementById("viewer-close-btn").addEventListener("click", () => {
    const modal = document.getElementById("file-viewer-modal");
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.getElementById("viewer-body").innerHTML = "";
});

async function loadProjectData() {
    try {
        const data = await callWorker({ action: "GET_PROJECT_FULL", id: PROJECT_ID });
        if (!data.project) {
            alert("Projet introuvable dans D1.");
            window.location.href = "projets.html";
            return;
        }

        currentProject = data.project;
        allUsers = data.users || [];
        projectFiles = data.files || [];

        renderHeaderAndProgress(currentProject);
        renderVersions(data.versions || []);
        renderDevlogs(data.devlogs || []);
        renderAccounts(data.accounts || []);
        renderAllFiles(projectFiles);
        renderProjectInfos(currentProject, allUsers);
    } catch (err) {
        console.error(err);
        document.getElementById("project-main-title").textContent = "Erreur de chargement";
        document.getElementById("project-client-subtitle").textContent = err.message;
    }
}

function renderHeaderAndProgress(p) {
    document.title = `${p.title} — Admin MDCP`;
    document.getElementById("project-main-title").textContent = p.title;
    const clientName = p.user_name || p.user_email || p.user_uid || "Non assigné";
    document.getElementById("project-client-subtitle").textContent =
        `Client : ${clientName}${p.user_company ? ` (${p.user_company})` : ""}`;

    document.getElementById("project-status-select").value = p.status || "en_cours";

    const progress = Number(p.progress) || 0;
    document.getElementById("project-progress-slider").value = progress;
    document.getElementById("progress-value-badge").textContent = `${progress} %`;

    const ghInput = document.getElementById("project-github-input");
    const ghLink = document.getElementById("github-open-link");
    ghInput.value = p.github_url || "";
    if (p.github_url) {
        ghLink.href = p.github_url;
        ghLink.style.display = "inline-block";
    } else {
        ghLink.style.display = "none";
    }
}

// --- CURSEUR D'AVANCEMENT & STATUT (SAUVEGARDE AUTO) ---
const slider = document.getElementById("project-progress-slider");
const badge = document.getElementById("progress-value-badge");

slider.addEventListener("input", () => {
    badge.textContent = `${slider.value} %`;
});

slider.addEventListener("change", async () => {
    const newProgress = Number(slider.value);
    badge.textContent = `${newProgress} % ⏳`;
    try {
        await callWorker({
            action: "UPDATE_PROJECT_PROGRESS",
            id: PROJECT_ID,
            progress: newProgress,
            status: document.getElementById("project-status-select").value
        });
        badge.textContent = `${newProgress} % ✓`;
        setTimeout(() => {
            badge.textContent = `${newProgress} %`;
        }, 1200);
    } catch (err) {
        badge.textContent = `${newProgress} % ✕`;
        alert("Impossible d'enregistrer l'avancement : " + err.message);
    }
});

document.getElementById("project-status-select").addEventListener("change", async (e) => {
    try {
        await callWorker({
            action: "UPDATE_PROJECT_PROGRESS",
            id: PROJECT_ID,
            progress: Number(slider.value),
            status: e.target.value
        });
    } catch (err) {
        alert("Erreur changement de statut : " + err.message);
    }
});

// --- SAUVEGARDE COMPLÈTE DE TOUTES LES INFOS DU PROJET ---
async function saveAllProjectFields(btnEl) {
    const oldText = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = "Enregistrement...";

    const selectedOptionsPayload = CATALOG_OPTIONS
        .filter(opt => selectedOptionIds.has(opt.id))
        .map(opt => ({ id: opt.id, title: opt.title }));

    try {
        await callWorker({
            action: "UPDATE_PROJECT_FULL",
            id: PROJECT_ID,
            title: document.getElementById("edit-title").value.trim(),
            user_uid: document.getElementById("edit-user-uid").value,
            progress: Number(slider.value),
            status: document.getElementById("project-status-select").value,
            github_url: document.getElementById("project-github-input").value.trim(),
            project_type: document.getElementById("edit-project-type").value,
            pages_count: document.getElementById("edit-pages-count").value,
            discount: document.getElementById("edit-discount").value,
            work_time: document.getElementById("edit-worktime").value.trim(),
            budget: document.getElementById("edit-budget").value,
            monthly_maintenance: document.getElementById("edit-maint").value,
            description: document.getElementById("edit-description").value.trim(),
            options: selectedOptionsPayload
        });

        await loadProjectData();
        btnEl.textContent = "Enregistré !";
        setTimeout(() => { btnEl.textContent = oldText; }, 1600);
    } catch (err) {
        alert("Erreur sauvegarde : " + err.message);
        btnEl.textContent = oldText;
    } finally {
        btnEl.disabled = false;
    }
}

document.getElementById("btn-save-general").addEventListener("click", (e) => saveAllProjectFields(e.target));
document.getElementById("btn-save-github").addEventListener("click", (e) => saveAllProjectFields(e.target));
document.getElementById("btn-save-infos").addEventListener("click", (e) => saveAllProjectFields(e.target));

// --- VERSIONS ---
function renderVersions(versions) {
    const container = document.getElementById("versions-list");
    if (versions.length === 0) {
        container.innerHTML = `<p class="empty-mini">Aucune version enregistrée.</p>`;
        return;
    }

    container.innerHTML = versions.map(v => `
        <div class="list-row-card">
            <div class="row-main">
                <div class="row-top-line">
                    <span class="version-tag">${v.version}</span>
                    ${v.url ? `<a href="${v.url}" target="_blank" rel="noopener" class="version-url-link">${v.url} ↗</a>` : ""}
                </div>
                ${v.notes ? `<p class="row-desc">${v.notes}</p>` : ""}
            </div>
            <button type="button" class="btn-icon-del" data-del-version="${v.id}" title="Supprimer">&times;</button>
        </div>
    `).join("");

    container.querySelectorAll("[data-del-version]").forEach(btn => {
        btn.addEventListener("click", async () => {
            await callWorker({ action: "DELETE_PROJECT_VERSION", id: btn.dataset.delVersion });
            loadProjectData();
        });
    });
}

document.getElementById("form-add-version").addEventListener("submit", async (e) => {
    e.preventDefault();
    await callWorker({
        action: "ADD_PROJECT_VERSION",
        project_id: PROJECT_ID,
        version: document.getElementById("ver-number").value.trim(),
        url: document.getElementById("ver-url").value.trim(),
        notes: document.getElementById("ver-notes").value.trim()
    });
    e.target.reset();
    loadProjectData();
});

// --- DEVLOG ---
function renderDevlogs(devlogs) {
    const container = document.getElementById("devlogs-list");
    if (devlogs.length === 0) {
        container.innerHTML = `<p class="empty-mini">Aucune entrée dans le devlog.</p>`;
        return;
    }

    container.innerHTML = devlogs.map(d => {
        const dateStr = d.created_at ? new Date(d.created_at).toLocaleDateString("fr-FR") : "";
        return `
            <div class="list-row-card">
                <div class="row-main">
                    <div class="row-top-line">
                        <strong>${d.title}</strong>
                        <small class="date-muted">${dateStr}</small>
                    </div>
                    <p class="row-desc">${d.content}</p>
                </div>
                <button type="button" class="btn-icon-del" data-del-devlog="${d.id}" title="Supprimer">&times;</button>
            </div>
        `;
    }).join("");

    container.querySelectorAll("[data-del-devlog]").forEach(btn => {
        btn.addEventListener("click", async () => {
            await callWorker({ action: "DELETE_PROJECT_DEVLOG", id: btn.dataset.delDevlog });
            loadProjectData();
        });
    });
}

document.getElementById("form-add-devlog").addEventListener("submit", async (e) => {
    e.preventDefault();
    await callWorker({
        action: "ADD_PROJECT_DEVLOG",
        project_id: PROJECT_ID,
        title: document.getElementById("devlog-title").value.trim(),
        content: document.getElementById("devlog-content").value.trim()
    });
    e.target.reset();
    loadProjectData();
});

// --- COMPTES & IDENTIFIANTS ---
function renderAccounts(accounts) {
    const container = document.getElementById("accounts-list");
    if (accounts.length === 0) {
        container.innerHTML = `<p class="empty-mini">Aucun compte enregistré (Cloudflare, Brevo, Firebase...).</p>`;
        return;
    }

    container.innerHTML = accounts.map(acc => `
        <div class="account-card">
            <div class="account-card-top">
                <span class="service-badge">${acc.service_name}</span>
                <button type="button" class="btn-icon-del" data-del-acc="${acc.id}" title="Supprimer">&times;</button>
            </div>
            <div class="cred-line">
                <span>Mail :</span>
                <code>${acc.email}</code>
                <button type="button" class="btn-copy-mini" data-copy="${acc.email}">Copier</button>
            </div>
            <div class="cred-line">
                <span>MDP :</span>
                <code class="pwd-mask" data-pwd="${acc.password}">••••••••</code>
                <button type="button" class="btn-copy-mini" data-toggle-pwd>Voir</button>
                <button type="button" class="btn-copy-mini" data-copy="${acc.password}">Copier</button>
            </div>
            ${acc.description ? `<p class="acc-desc">${acc.description}</p>` : ""}
        </div>
    `).join("");

    container.querySelectorAll("[data-toggle-pwd]").forEach(btn => {
        btn.addEventListener("click", () => {
            const codeEl = btn.previousElementSibling;
            const isMasked = codeEl.textContent === "••••••••";
            codeEl.textContent = isMasked ? codeEl.dataset.pwd : "••••••••";
            btn.textContent = isMasked ? "Masquer" : "Voir";
        });
    });

    container.querySelectorAll("[data-copy]").forEach(btn => {
        btn.addEventListener("click", async () => {
            await navigator.clipboard.writeText(btn.dataset.copy);
            const prev = btn.textContent;
            btn.textContent = "OK !";
            setTimeout(() => { btn.textContent = prev; }, 1200);
        });
    });

    container.querySelectorAll("[data-del-acc]").forEach(btn => {
        btn.addEventListener("click", async () => {
            await callWorker({ action: "DELETE_PROJECT_ACCOUNT", id: btn.dataset.delAcc });
            loadProjectData();
        });
    });
}

document.getElementById("form-add-account").addEventListener("submit", async (e) => {
    e.preventDefault();
    await callWorker({
        action: "ADD_PROJECT_ACCOUNT",
        project_id: PROJECT_ID,
        service_name: document.getElementById("acc-service").value.trim(),
        email: document.getElementById("acc-email").value.trim(),
        password: document.getElementById("acc-password").value.trim(),
        description: document.getElementById("acc-desc").value.trim()
    });
    e.target.reset();
    loadProjectData();
});

// --- FICHIERS R2 ---
function formatBytes(bytes) {
    if (!bytes) return "0 Ko";
    const k = 1024;
    const sizes = ["o", "Ko", "Mo", "Go"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function renderAllFiles(files) {
    const categories = ["app_folder", "client_file", "screenshot"];

    categories.forEach(cat => {
        const container = document.getElementById(`files-${cat}`);
        const catFiles = files.filter(f => f.category === cat);

        if (catFiles.length === 0) {
            container.innerHTML = `<p class="empty-mini">Aucun fichier importé dans cette section.</p>`;
            return;
        }

        if (cat === "screenshot") {
            container.innerHTML = catFiles.map(f => {
                const imgUrl = `${API_URL}/file?key=${encodeURIComponent(f.r2_key)}`;
                return `
                    <div class="screenshot-card">
                        <div class="screenshot-thumb" data-view-file="${f.id}">
                            <img src="${imgUrl}" alt="${f.file_name}" loading="lazy">
                        </div>
                        <div class="screenshot-footer">
                            <span class="file-name-truncate" title="${f.file_name}">${f.file_name}</span>
                            <div class="file-actions-row">
                                <button type="button" class="btn-file-action" data-view-file="${f.id}">Voir</button>
                                <button type="button" class="btn-file-action primary" data-dl-file="${f.id}">Télécharger</button>
                                <button type="button" class="btn-icon-del" data-del-file="${f.id}">&times;</button>
                            </div>
                        </div>
                    </div>
                `;
            }).join("");
        } else {
            container.innerHTML = catFiles.map(f => `
                <div class="file-card">
                    <div class="file-card-info">
                        <strong class="file-name-truncate" title="${f.file_name}">${f.file_name}</strong>
                        <small>${formatBytes(f.file_size)}</small>
                    </div>
                    <div class="file-actions-row">
                        <button type="button" class="btn-file-action" data-view-file="${f.id}">Visualiser</button>
                        <button type="button" class="btn-file-action primary" data-dl-file="${f.id}">Télécharger</button>
                        <button type="button" class="btn-icon-del" data-del-file="${f.id}">&times;</button>
                    </div>
                </div>
            `).join("");
        }
    });

    document.querySelectorAll("[data-view-file]").forEach(btn => {
        btn.addEventListener("click", () => {
            const file = projectFiles.find(x => String(x.id) === btn.dataset.viewFile);
            if (file) openFileViewer(file);
        });
    });

    document.querySelectorAll("[data-dl-file]").forEach(btn => {
        btn.addEventListener("click", () => {
            const file = projectFiles.find(x => String(x.id) === btn.dataset.dlFile);
            if (file) triggerDirectDownload(file.r2_key, file.file_name);
        });
    });

    document.querySelectorAll("[data-del-file]").forEach(btn => {
        btn.addEventListener("click", async () => {
            const file = projectFiles.find(x => String(x.id) === btn.dataset.delFile);
            if (!file) return;
            await callWorker({ action: "DELETE_PROJECT_FILE", id: file.id, r2_key: file.r2_key });
            loadProjectData();
        });
    });
}

async function handleFileUpload(inputEl, category) {
    const filesList = Array.from(inputEl.files || []);
    if (filesList.length === 0) return;

    const label = inputEl.closest("label");
    const originalHtml = label.innerHTML;
    label.style.pointerEvents = "none";
    label.textContent = `Importation (${filesList.length})...`;

    try {
        for (const file of filesList) {
            const formData = new FormData();
            formData.append("file", file);
            formData.append("project_id", PROJECT_ID);
            formData.append("category", category);

            const res = await fetch(API_URL, { method: "POST", body: formData });
            const data = await res.json();
            if (!res.ok || data.error) throw new Error(data.error || "Erreur upload R2");
        }
        await loadProjectData();
    } catch (err) {
        alert("Erreur lors de l'importation R2 : " + err.message);
    } finally {
        label.innerHTML = originalHtml;
        label.style.pointerEvents = "auto";
        const newInput = label.querySelector("input[type='file']");
        if (newInput) {
            newInput.addEventListener("change", () => handleFileUpload(newInput, category));
        }
    }
}

document.getElementById("upload-app-folder").addEventListener("change", (e) => handleFileUpload(e.target, "app_folder"));
document.getElementById("upload-client-file").addEventListener("change", (e) => handleFileUpload(e.target, "client_file"));
document.getElementById("upload-screenshot").addEventListener("change", (e) => handleFileUpload(e.target, "screenshot"));

// --- TOUTES LES INFOS DU PROJET (ÉDITABLES) ---
function renderProjectInfos(p, users) {
    document.getElementById("info-created-at").textContent = p.created_at
        ? `Créé le ${new Date(p.created_at).toLocaleDateString("fr-FR")} • Modifie librement chaque paramètre.`
        : "Modifie librement chaque paramètre du dossier.";

    document.getElementById("edit-title").value = p.title || "";

    const userSelect = document.getElementById("edit-user-uid");
    userSelect.innerHTML = users.map(u => {
        const label = `${u.displayName || "Sans nom"} (${u.email || u.uid})`;
        return `<option value="${u.uid}" ${u.uid === p.user_uid ? "selected" : ""}>${label}</option>`;
    }).join("");

    document.getElementById("edit-project-type").value = p.project_type || "landing";
    document.getElementById("edit-pages-count").value = p.pages_count || 1;
    document.getElementById("edit-discount").value = p.discount || "";
    document.getElementById("edit-worktime").value = p.work_time || "";
    document.getElementById("edit-budget").value = p.budget || 0;
    document.getElementById("edit-maint").value = p.monthly_maintenance || 0;
    document.getElementById("edit-description").value = p.description || "";

    let parsedOpts = [];
    try {
        parsedOpts = typeof p.options === "string" ? JSON.parse(p.options) : (p.options || []);
    } catch { }

    selectedOptionIds = new Set(parsedOpts.map(o => o.id || o));

    const optionsGrid = document.getElementById("edit-options-grid");
    optionsGrid.innerHTML = CATALOG_OPTIONS.map(opt => {
        const checked = selectedOptionIds.has(opt.id);
        return `
            <label class="edit-option-pill ${checked ? "active" : ""}">
                <input type="checkbox" value="${opt.id}" ${checked ? "checked" : ""}>
                <span>${opt.title}</span>
            </label>
        `;
    }).join("");

    optionsGrid.querySelectorAll("input[type='checkbox']").forEach(cb => {
        cb.addEventListener("change", () => {
            if (cb.checked) selectedOptionIds.add(cb.value);
            else selectedOptionIds.delete(cb.value);
            cb.closest("label").classList.toggle("active", cb.checked);
        });
    });
}

loadProjectData();