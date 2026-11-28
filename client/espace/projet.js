import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyDSPUArpApBuK0Cn9VbeMtqk4JC-gqruJc",
    authDomain: "morgann-music-cp.firebaseapp.com",
    projectId: "morgann-music-cp",
    storageBucket: "morgann-music-cp.firebasestorage.app",
    messagingSenderId: "666812685196",
    appId: "1:666812685196:web:d33b0ba0ac444d7d8494a9",
    measurementId: "G-0VNWRZ4XC6"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

const API_URL = "https://api.d1.dev.mm-cp.uk";
const params = new URLSearchParams(window.location.search);
const PROJECT_ID = params.get("id");

if (!PROJECT_ID) {
    window.location.href = "projets.html";
}

const PROJECT_TYPE_LABELS = {
    landing: "Landing Page (1 page)",
    vitrine: "Site Vitrine Multi-pages",
    ecommerce: "Boutique E-commerce",
    webapp: "Application Web Métier",
    saas: "Plateforme SaaS Complète"
};

const STATUS_META = {
    en_attente: { label: "En attente", cls: "status-pending" },
    en_cours: { label: "En cours", cls: "status-progress" },
    termine: { label: "Terminé", cls: "status-done" }
};

let currentUserUid = null;
let projectFiles = [];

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
        throw new Error(`Réponse invalide (${res.status})`);
    }
    if (!res.ok || data.error) throw new Error(data.error || "Erreur serveur");
    return data;
}

// Téléchargement direct forcé via Blob (sans ouvrir d'onglet)
async function triggerDirectDownload(r2Key, fileName) {
    try {
        const fileUrl = `${API_URL}/file?key=${encodeURIComponent(r2Key)}&download=1`;
        const response = await fetch(fileUrl);
        if (!response.ok) throw new Error("Impossible de télécharger le fichier");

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
        ["json", "js", "ts", "html", "css", "sql", "md", "txt", "xml", "csv"].includes(ext)
    ) {
        try {
            const txtRes = await fetch(fileUrl);
            const text = await txtRes.text();
            const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
            body.innerHTML = `<pre class="viewer-code-pre"><code>${escaped}</code></pre>`;
        } catch {
            body.innerHTML = `<p>Impossible d'afficher le texte. Utilise le bouton Télécharger.</p>`;
        }
    } else {
        body.innerHTML = `
            <div class="viewer-unsupported">
                <p>Aperçu non disponible pour le format <strong>.${ext}</strong>.</p>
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

async function loadClientProject() {
    try {
        const data = await callWorker({ action: "GET_PROJECT_FULL", id: PROJECT_ID });
        const p = data.project;

        // Vérification stricte : le projet doit appartenir au client connecté
        if (!p || p.user_uid !== currentUserUid) {
            alert("Accès refusé ou projet introuvable.");
            window.location.href = "projets.html";
            return;
        }

        projectFiles = data.files || [];

        renderHeaderAndProgress(p);
        renderVersions(data.versions || []);
        renderDevlogs(data.devlogs || []);
        renderAllFiles(projectFiles);
        renderReadOnlyInfos(p);
    } catch (err) {
        document.getElementById("project-main-title").textContent = "Erreur de chargement";
        document.getElementById("project-subtitle").textContent = err.message;
    }
}

function renderHeaderAndProgress(p) {
    document.title = `${p.title} — Espace Client MDCP`;
    document.getElementById("project-main-title").textContent = p.title;

    const statusInfo = STATUS_META[p.status] || { label: p.status || "En cours", cls: "status-progress" };
    const badge = document.getElementById("project-status-badge");
    badge.textContent = statusInfo.label;
    badge.className = `client-status-pill ${statusInfo.cls}`;

    const progress = Math.min(100, Math.max(0, Number(p.progress) || 0));
    document.getElementById("progress-value-badge").textContent = `${progress} %`;
    document.getElementById("client-progress-fill").style.width = `${progress}%`;

    const ghBox = document.getElementById("github-box");
    if (p.github_url) {
        ghBox.innerHTML = `
            <a href="${p.github_url}" target="_blank" rel="noopener" class="github-readonly-btn">
                Consulter le dépôt GitHub ↗
            </a>
            <small class="url-caption">${p.github_url}</small>
        `;
    } else {
        ghBox.innerHTML = `<span class="empty-mini">Aucun dépôt GitHub associé pour le moment.</span>`;
    }
}

function renderVersions(versions) {
    const container = document.getElementById("versions-list");
    if (versions.length === 0) {
        container.innerHTML = `<p class="empty-mini">Aucune version publiée pour l'instant.</p>`;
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
        </div>
    `).join("");
}

function renderDevlogs(devlogs) {
    const container = document.getElementById("devlogs-list");
    if (devlogs.length === 0) {
        container.innerHTML = `<p class="empty-mini">Aucune mise à jour technique publiée.</p>`;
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
            </div>
        `;
    }).join("");
}

function formatBytes(bytes) {
    if (!bytes) return "0 Ko";
    const k = 1024;
    const sizes = ["o", "Ko", "Mo", "Go"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function renderAllFiles(files) {
    const categories = ["client_file", "screenshot", "app_folder"];

    categories.forEach(cat => {
        const container = document.getElementById(`files-${cat}`);
        const catFiles = files.filter(f => f.category === cat);

        if (catFiles.length === 0) {
            container.innerHTML = `<p class="empty-mini">Aucun fichier dans cette section.</p>`;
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
}

// --- UPLOAD FICHIERS CLIENT VERS R2 ---
async function uploadFilesToR2(filesList) {
    for (const file of filesList) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("project_id", PROJECT_ID);
        formData.append("category", "client_file");

        const res = await fetch(API_URL, { method: "POST", body: formData });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error || "Erreur lors de l'envoi");
    }
    await loadClientProject();
}

const uploadInput = document.getElementById("upload-client-file");
uploadInput.addEventListener("change", async (e) => {
    const filesList = Array.from(e.target.files || []);
    if (filesList.length === 0) return;

    const label = uploadInput.closest("label");
    const originalHtml = label.innerHTML;
    label.style.pointerEvents = "none";
    label.textContent = `Envoi (${filesList.length})...`;

    try {
        await uploadFilesToR2(filesList);
    } catch (err) {
        alert("Erreur envoi fichier : " + err.message);
    } finally {
        label.innerHTML = originalHtml;
        label.style.pointerEvents = "auto";
        const newInput = label.querySelector("input[type='file']");
        if (newInput) {
            newInput.addEventListener("change", (ev) => {
                const fl = Array.from(ev.target.files || []);
                if (fl.length > 0) uploadFilesToR2(fl);
            });
        }
    }
});

// --- CONVERTISSEUR TEXTE -> FICHIER .TXT ET ENVOI R2 ---
document.getElementById("form-text-to-txt").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btn-send-txt");
    const rawTitle = document.getElementById("txt-file-title").value.trim();
    const content = document.getElementById("txt-file-content").value;

    if (!rawTitle || !content.trim()) return;

    const cleanName = rawTitle
        .toLowerCase()
        .replace(/\.txt$/i, "")
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "note-client";

    const finalFileName = `${cleanName}.txt`;
    const txtBlob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const txtFile = new File([txtBlob], finalFileName, { type: "text/plain;charset=utf-8" });

    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Conversion & Envoi...";

    try {
        await uploadFilesToR2([txtFile]);
        e.target.reset();
    } catch (err) {
        alert("Impossible d'envoyer la note .txt : " + err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = oldText;
    }
});

// --- INFOS DÉTAILLÉES EN LECTURE SEULE ---
function renderReadOnlyInfos(p) {
    document.getElementById("info-created-at").textContent = p.created_at
        ? `Dossier créé le ${new Date(p.created_at).toLocaleDateString("fr-FR")}`
        : "Récapitulatif de ton projet";

    document.getElementById("info-project-type").textContent =
        PROJECT_TYPE_LABELS[p.project_type] || p.project_type || "Projet sur-mesure";
    document.getElementById("info-pages-count").textContent = `${p.pages_count || 1} page(s) / écran(s)`;

    document.getElementById("info-worktime").textContent = p.work_time || "Selon planning convenu";

    const discountLabels = {
        asso1901: "Tarif Association loi 1901 (-90 %)",
        condrieu: "Tarif Ville de Condrieu (-75 %)"
    };
    document.getElementById("info-discount").textContent = discountLabels[p.discount] || "Tarif standard";

    document.getElementById("info-budget").textContent = `${Number(p.budget || 0).toLocaleString("fr-FR")} € HT`;
    document.getElementById("info-maint").textContent = `Maintenance : ${Number(p.monthly_maintenance || 0).toLocaleString("fr-FR")} €/mois`;

    document.getElementById("info-description").textContent =
        p.description && p.description.trim() !== ""
            ? p.description
            : "Aucune description détaillée renseignée.";

    let options = [];
    try {
        options = typeof p.options === "string" ? JSON.parse(p.options) : (p.options || []);
    } catch { }

    const tagsContainer = document.getElementById("info-options-tags");
    if (options.length === 0) {
        tagsContainer.innerHTML = `<span class="empty-mini">Aucune option supplémentaire sélectionnée.</span>`;
    } else {
        tagsContainer.innerHTML = options.map(o => `
            <span class="option-summary-pill">${o.title || o}</span>
        `).join("");
    }
}

onAuthStateChanged(auth, (user) => {
    if (!user) return;
    currentUserUid = user.uid;
    loadClientProject();
});