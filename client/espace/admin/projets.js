const API_URL = "https://api.d1.dev.mm-cp.uk";

const HOURLY_RATE = 65;
const HOURS_PER_DAY = 7.5;
const SAFETY_MARGIN_RATIO = 0.15;

const PROJECT_TYPES = {
    landing: { name: "Landing Page", minPages: 1, maxPages: 1, defaultPages: 1, standardCap: 1, setupHours: 10, setupPrice: 650, maintBase: 20, maintPerExtraPage: 0, defaults: ["contact", "legal", "seo"] },
    vitrine: { name: "Site Vitrine", minPages: 3, maxPages: 30, defaultPages: 4, standardCap: 7, setupHours: 12, setupPrice: 780, maintBase: 39, maintPerExtraPage: 3, defaults: ["contact", "legal", "seo", "blog"] },
    ecommerce: { name: "E-commerce", minPages: 5, maxPages: 50, defaultPages: 6, standardCap: 10, setupHours: 18, setupPrice: 1170, maintBase: 79, maintPerExtraPage: 5, defaults: ["auth", "stripe_checkout", "catalog", "emails", "legal", "seo"] },
    webapp: { name: "Application Web", minPages: 6, maxPages: 80, defaultPages: 8, standardCap: 12, setupHours: 20, setupPrice: 1300, maintBase: 119, maintPerExtraPage: 6, defaults: ["auth", "dashboard", "api_rest", "emails", "legal"] },
    saas: { name: "Plateforme SaaS", minPages: 10, maxPages: 150, defaultPages: 12, standardCap: 18, setupHours: 28, setupPrice: 1820, maintBase: 199, maintPerExtraPage: 8, defaults: ["auth", "stripe_sub", "dashboard", "admin", "api_rest", "emails", "legal", "monitoring"] }
};

// Catalogue exact des 20 options de tarifs.html
const PROJECT_OPTIONS = [
    { id: "auth", title: "Système de connexion & Comptes", price: 150, hours: 8, maint: 12 },
    { id: "stripe_checkout", title: "Paiement : Stripe Checkout (Redirection)", price: 250, hours: 38, maint: 18 },
    { id: "stripe_intent", title: "Paiement : Stripe Payment Intent (Sur-mesure)", price: 350, hours: 54, maint: 25 },
    { id: "stripe_sub", title: "Abonnements récurrents (Stripe Billing)", price: 450, hours: 75, maint: 35 },
    { id: "catalog", title: "Catalogue E-commerce & Panier", price: 350, hours: 65, maint: 25 },
    { id: "dashboard", title: "Dashboard Utilisateur / Espace Client", price: 300, hours: 60, maint: 20 },
    { id: "admin", title: "Panel Administrateur (Back-office)", price: 350, hours: 70, maint: 25 },
    { id: "api_rest", title: "API REST / Edge Workers & Webhooks", price: 250, hours: 45, maint: 20 },
    { id: "ai_integration", title: "Intégration IA (LLM / Génération / RAG)", price: 300, hours: 48, maint: 28 },
    { id: "storage_r2", title: "Upload & Stockage Médias (Cloudflare R2)", price: 180, hours: 24, maint: 12 },
    { id: "blog", title: "Blog / Actualités (CMS dynamique)", price: 180, hours: 28, maint: 12 },
    { id: "contact", title: "Formulaire de contact sécurisé", price: 90, hours: 6, maint: 3 },
    { id: "quote_form", title: "Simulateur / Formulaire multi-étapes", price: 180, hours: 26, maint: 10 },
    { id: "booking", title: "Prise de rendez-vous & Calendrier", price: 140, hours: 18, maint: 10 },
    { id: "emails", title: "Emails transactionnels & DNS (Brevo/Resend)", price: 120, hours: 14, maint: 8 },
    { id: "pdf_invoices", title: "Génération automatique de PDF / Factures", price: 160, hours: 20, maint: 10 },
    { id: "i18n", title: "Site Multilingue (FR / EN + Routing SEO)", price: 150, hours: 22, maint: 8 },
    { id: "seo", title: "SEO Technique & Google Search Console", price: 90, hours: 10, maint: 5 },
    { id: "monitoring", title: "Monitoring, Logs & Sauvegardes D1", price: 140, hours: 16, maint: 15 },
    { id: "legal", title: "Pages légales & Conformité RGPD", price: 60, hours: 6, maint: 0 }
];

let allProjects = [];
let allUsers = [];
let currentFilter = "all";
let searchQuery = "";
let selectedOptions = new Set(PROJECT_TYPES.landing.defaults);

// Appel générique vers le Worker D1
async function callWorker(payload) {
    const cachedAdmin = JSON.parse(localStorage.getItem("mdcp_admin_profile_cache") || "null");
    const headers = { "Content-Type": "application/json" };
    if (cachedAdmin?.token) {
        headers["Authorization"] = `Bearer ${cachedAdmin.token}`;
    }

    const res = await fetch(API_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok || data.error) {
        throw new Error(data.error || "Erreur serveur D1");
    }
    return data;
}

// Chargement initial des projets et des utilisateurs
async function loadData() {
    const container = document.getElementById("projects-list-container");
    try {
        const [projRes, usersRes] = await Promise.all([
            callWorker({ action: "GET_PROJECTS" }),
            callWorker({ action: "GET_ALL_USERS" })
        ]);

        allProjects = projRes.projects || [];
        allUsers = usersRes.users || [];

        populateUsersDropdown();
        renderProjectsList();
    } catch (err) {
        container.innerHTML = `<div class="empty-state-box error">Erreur lors du chargement D1 : ${err.message}</div>`;
    }
}

function populateUsersDropdown() {
    const select = document.getElementById("proj-user");
    if (allUsers.length === 0) {
        select.innerHTML = `<option value="">Aucun compte trouvé dans la table users</option>`;
        return;
    }

    select.innerHTML = `<option value="">-- Sélectionner un compte client --</option>` +
        allUsers.map(u => {
            const label = u.displayName
                ? `${u.displayName} (${u.email || u.uid})`
                : (u.email || u.uid);
            const company = u.company ? ` — ${u.company}` : "";
            return `<option value="${u.uid}">${label}${company}</option>`;
        }).join("");
}

function getStatusBadge(status) {
    const map = {
        en_attente: { label: "En attente", cls: "status-pending" },
        en_cours: { label: "En cours", cls: "status-progress" },
        termine: { label: "Terminé", cls: "status-done" }
    };
    const item = map[status] || { label: status || "En cours", cls: "status-progress" };
    return `<span class="project-status-badge ${item.cls}">${item.label}</span>`;
}

function renderProjectsList() {
    const container = document.getElementById("projects-list-container");
    const q = searchQuery.toLowerCase().trim();

    const filtered = allProjects.filter(p => {
        const matchesStatus = currentFilter === "all" || p.status === currentFilter;
        const clientText = `${p.user_name || ""} ${p.user_email || ""} ${p.user_company || ""} ${p.user_uid || ""}`.toLowerCase();
        const matchesSearch = !q || (p.title || "").toLowerCase().includes(q) || clientText.includes(q);
        return matchesStatus && matchesSearch;
    });

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="empty-state-box">
                Aucun projet trouvé. Clique sur <strong>« + Créer un projet »</strong> pour en ajouter un.
            </div>
        `;
        return;
    }

    container.innerHTML = filtered.map(p => {
        let parsedOptions = [];
        try {
            parsedOptions = typeof p.options === "string" ? JSON.parse(p.options) : (p.options || []);
        } catch { }

        const clientDisplay = p.user_name || p.user_email || p.user_uid || "Client non défini";
        const typeLabel = PROJECT_TYPES[p.project_type]?.name || p.project_type || "Projet";
        const budgetFormatted = Number(p.budget || 0).toLocaleString("fr-FR") + " €";
        const progress = Math.min(100, Math.max(0, Number(p.progress) || 0));

        return `
            <a href="projet.html?id=${p.id}" class="project-item-card">
                <div class="project-card-top">
                    <span class="project-type-pill">${typeLabel}</span>
                    ${getStatusBadge(p.status)}
                </div>

                <h3 class="project-card-title">${p.title}</h3>
                <p class="project-card-client">
                    Client : <strong>${clientDisplay}</strong>${p.user_company ? ` (${p.user_company})` : ""}
                </p>

                <div class="project-meta-row">
                    <span>⏱ ${p.work_time || "Non estimé"}</span>
                    <span>🧩 ${parsedOptions.length} option${parsedOptions.length > 1 ? "s" : ""}</span>
                    <strong>${budgetFormatted}</strong>
                </div>

                <div class="project-progress-wrap">
                    <div class="project-progress-header">
                        <span>Avancement</span>
                        <span>${progress} %</span>
                    </div>
                    <div class="project-progress-bar">
                        <div class="project-progress-fill" style="width: ${progress}%"></div>
                    </div>
                </div>
            </a>
        `;
    }).join("");
}

// --- LOGIQUE POP-UP & CALCULATEUR (tarifs.html) ---

function calculatePagesMetrics(totalPages, standardCap) {
    let cost = 0;
    let hours = 0;
    const standardCount = Math.min(totalPages, standardCap);
    const extraCount = Math.max(0, totalPages - standardCap);

    for (let i = 0; i < standardCount; i++) {
        const factor = Math.pow(0.92, i);
        cost += Math.max(240, 450 * factor);
        hours += Math.max(5, Math.round(9 * factor));
    }
    cost += extraCount * 520;
    hours += extraCount * 9;
    return { cost: Math.round(cost), hours: Math.round(hours) };
}

function recalculateEstimate() {
    const typeKey = document.getElementById("proj-type").value;
    const type = PROJECT_TYPES[typeKey] || PROJECT_TYPES.landing;
    const pagesInput = document.getElementById("proj-pages");
    const pages = Math.max(1, parseInt(pagesInput.value, 10) || 1);

    const pagesMetrics = calculatePagesMetrics(pages, type.standardCap);

    let optionsPrice = 0;
    let optionsHours = 0;
    let optionsMaint = 0;

    PROJECT_OPTIONS.forEach(opt => {
        if (selectedOptions.has(opt.id)) {
            optionsPrice += opt.price;
            optionsHours += opt.hours;
            optionsMaint += opt.maint;
        }
    });

    const rawHours = pagesMetrics.hours + optionsHours + type.setupHours;
    const billableHours = rawHours + Math.ceil(rawHours * SAFETY_MARGIN_RATIO);
    const baseTotal = pagesMetrics.cost + type.setupPrice + optionsPrice + (billableHours * HOURLY_RATE);

    const extraPages = Math.max(0, pages - type.minPages);
    const baseMaint = type.maintBase + (extraPages * type.maintPerExtraPage) + optionsMaint;

    const discountVal = document.querySelector('input[name="proj-discount"]:checked')?.value || "";
    const multiplier = discountVal === "asso1901" ? 0.10 : discountVal === "condrieu" ? 0.25 : 1;

    const finalBudget = Math.round(baseTotal * multiplier);
    const finalMaint = Math.max(2, Math.round(baseMaint * multiplier));

    const totalDays = billableHours / HOURS_PER_DAY;
    let durationHuman = "";
    if (totalDays >= 20) {
        durationHuman = `${billableHours} h (~${(totalDays / 20).toFixed(1).replace(".", ",")} mois)`;
    } else if (totalDays >= 5) {
        durationHuman = `${billableHours} h (~${(totalDays / 5).toFixed(1).replace(".", ",")} sem.)`;
    } else {
        durationHuman = `${billableHours} h (~${totalDays.toFixed(1).replace(".", ",")} j)`;
    }

    document.getElementById("proj-worktime").value = durationHuman;
    document.getElementById("proj-budget").value = finalBudget;
    document.getElementById("proj-maint").value = finalMaint;
    document.getElementById("selected-options-count").textContent =
        `${selectedOptions.size} sélectionnée${selectedOptions.size > 1 ? "s" : ""}`;
}

function renderModalOptions(filterText = "") {
    const grid = document.getElementById("modal-options-grid");
    const q = filterText.toLowerCase().trim();

    const filtered = q
        ? PROJECT_OPTIONS.filter(o => o.title.toLowerCase().includes(q))
        : PROJECT_OPTIONS;

    grid.innerHTML = filtered.map(opt => {
        const checked = selectedOptions.has(opt.id);
        return `
            <label class="modal-option-item ${checked ? "active" : ""}">
                <input type="checkbox" value="${opt.id}" ${checked ? "checked" : ""}>
                <div class="option-item-info">
                    <span class="option-item-title">${opt.title}</span>
                    <small>+${opt.price} € • +${opt.hours} h${opt.maint ? ` • +${opt.maint} €/m` : ""}</small>
                </div>
            </label>
        `;
    }).join("");

    grid.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.addEventListener("change", () => {
            if (cb.checked) selectedOptions.add(cb.value);
            else selectedOptions.delete(cb.value);
            cb.closest(".modal-option-item").classList.toggle("active", cb.checked);
            recalculateEstimate();
        });
    });
}

// Ouverture / Fermeture Modale
const modal = document.getElementById("create-project-modal");

function openModal() {
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    renderModalOptions();
    recalculateEstimate();
}

function closeModal() {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
}

document.getElementById("btn-open-create").addEventListener("click", openModal);
document.getElementById("btn-close-modal").addEventListener("click", closeModal);
document.getElementById("btn-cancel-modal").addEventListener("click", closeModal);
modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
});

// Événements du formulaire de simulation dans la modale
document.getElementById("proj-type").addEventListener("change", (e) => {
    const type = PROJECT_TYPES[e.target.value];
    if (!type) return;
    document.getElementById("proj-pages").value = type.defaultPages;
    selectedOptions = new Set(type.defaults);
    renderModalOptions(document.getElementById("modal-option-search").value);
    recalculateEstimate();
});

document.getElementById("proj-pages").addEventListener("input", recalculateEstimate);

document.querySelectorAll('input[name="proj-discount"]').forEach(radio => {
    radio.addEventListener("change", recalculateEstimate);
});

document.getElementById("modal-option-search").addEventListener("input", (e) => {
    renderModalOptions(e.target.value);
});

// Soumission vers D1 (CREATE_PROJECT)
document.getElementById("create-project-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById("btn-submit-project");
    submitBtn.disabled = true;
    submitBtn.textContent = "Création en cours...";

    const selectedOptionsDetails = PROJECT_OPTIONS
        .filter(o => selectedOptions.has(o.id))
        .map(o => ({ id: o.id, title: o.title, price: o.price, hours: o.hours, maint: o.maint }));

    const payload = {
        action: "CREATE_PROJECT",
        title: document.getElementById("proj-title").value.trim(),
        user_uid: document.getElementById("proj-user").value,
        project_type: document.getElementById("proj-type").value,
        pages_count: parseInt(document.getElementById("proj-pages").value, 10) || 1,
        work_time: document.getElementById("proj-worktime").value.trim(),
        budget: parseFloat(document.getElementById("proj-budget").value) || 0,
        monthly_maintenance: parseFloat(document.getElementById("proj-maint").value) || 0,
        discount: document.querySelector('input[name="proj-discount"]:checked')?.value || "",
        options: selectedOptionsDetails,
        description: document.getElementById("proj-description").value.trim(),
        status: "en_cours",
        progress: 0
    };

    try {
        await callWorker(payload);
        closeModal();
        document.getElementById("create-project-form").reset();
        selectedOptions = new Set(PROJECT_TYPES.landing.defaults);
        await loadData();
    } catch (err) {
        alert("Erreur lors de la création du projet : " + err.message);
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Enregistrer le projet";
    }
});

// Recherche et filtres sur la liste principale
document.getElementById("search-projects").addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderProjectsList();
});

document.querySelectorAll("#status-filters .filter-pill").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll("#status-filters .filter-pill").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        currentFilter = btn.dataset.status;
        renderProjectsList();
    });
});

// Démarrage
loadData();