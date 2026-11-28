const API_URL = "https://api.d1.dev.mm-cp.uk";
const CACHE_KEY = "mdcp_user_profile_cache";

const PROJECT_TYPE_LABELS = {
    landing: "Landing Page",
    vitrine: "Site Vitrine",
    ecommerce: "E-commerce",
    webapp: "Application Web",
    saas: "Plateforme SaaS"
};

function getStatusBadge(status) {
    const map = {
        en_attente: { label: "En attente", cls: "status-pending" },
        en_cours: { label: "En cours", cls: "status-progress" },
        termine: { label: "Terminé", cls: "status-done" }
    };
    const item = map[status] || { label: status || "En cours", cls: "status-progress" };
    return `<span class="client-status-badge ${item.cls}">${item.label}</span>`;
}

async function fetchUserProjects(uid) {
    const container = document.getElementById("client-projects-list");

    try {
        const res = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                action: "GET_USER_PROJECTS",
                user_uid: uid
            })
        });

        const data = await res.json();
        if (!res.ok || data.error) {
            throw new Error(data.error || "Erreur serveur");
        }

        renderClientProjects(data.projects || []);
    } catch (err) {
        container.innerHTML = `<div class="client-empty-box error">Impossible de charger tes projets : ${err.message}</div>`;
    }
}

function renderClientProjects(projects) {
    const container = document.getElementById("client-projects-list");

    if (projects.length === 0) {
        container.innerHTML = `
            <div class="client-empty-box">
                Tu n'as aucun projet enregistré pour le moment.
            </div>
        `;
        return;
    }

    container.innerHTML = projects.map(p => {
        const typeLabel = PROJECT_TYPE_LABELS[p.project_type] || p.project_type || "Projet";
        const budgetFormatted = Number(p.budget || 0).toLocaleString("fr-FR") + " €";
        const progress = Math.min(100, Math.max(0, Number(p.progress) || 0));

        return `
            <a href="projet.html?id=${p.id}" class="client-project-card">
                <div class="client-card-top">
                    <span class="client-type-pill">${typeLabel}</span>
                    ${getStatusBadge(p.status)}
                </div>

                <h3 class="client-card-title">${p.title}</h3>
                ${p.description ? `<p class="client-card-desc">${p.description}</p>` : ""}

                <div class="client-card-meta">
                    <span>⏱ ${p.work_time || "Estimation en cours"}</span>
                    <strong>${budgetFormatted}</strong>
                </div>

                <div class="client-progress-wrap">
                    <div class="client-progress-header">
                        <span>Avancement</span>
                        <span>${progress} %</span>
                    </div>
                    <div class="client-progress-bar">
                        <div class="client-progress-fill" style="width: ${progress}%"></div>
                    </div>
                </div>
            </a>
        `;
    }).join("");
}

// Initialisation via le cache immédiat ou l'événement Firebase Auth de layout.js
let loadedForUid = null;

function initProjectsPage(uid) {
    if (!uid || loadedForUid === uid) return;
    loadedForUid = uid;
    fetchUserProjects(uid);
}

try {
    const cachedUser = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (cachedUser?.uid) {
        initProjectsPage(cachedUser.uid);
    }
} catch { }

window.addEventListener("mdcp:userLoaded", (e) => {
    if (e.detail?.uid) {
        initProjectsPage(e.detail.uid);
    }
});