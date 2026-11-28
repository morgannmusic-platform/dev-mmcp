import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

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
const ADMIN_CACHE_KEY = "mdcp_admin_profile_cache";

/**
 * Retourne la salutation adaptée selon l'heure de la journée
 */
function getDynamicGreeting(firstName) {
    const hour = new Date().getHours();
    let salutation = "Bonjour";

    if (hour >= 0 && hour < 5) {
        salutation = "Bonne nuit";
    } else if (hour >= 5 && hour < 12) {
        salutation = "Bonjour";
    } else if (hour >= 12 && hour < 14) {
        salutation = "Bon appétit";
    } else if (hour >= 14 && hour < 18) {
        salutation = "Bon après-midi";
    } else if (hour >= 18 && hour < 22) {
        salutation = "Bonsoir";
    } else {
        salutation = "Bonne soirée";
    }

    return firstName ? `${salutation} ${firstName} !` : `${salutation} !`;
}

/**
 * Extrait le prénom depuis displayName ou l'adresse email
 */
function extractFirstName(user) {
    if (user.displayName && user.displayName.trim() !== "") {
        return user.displayName.trim().split(" ")[0];
    }
    if (user.email) {
        const prefix = user.email.split("@")[0].split(".")[0];
        return prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
    return "";
}

/**
 * Vérifie si la valeur de la colonne admin vaut oui / 1 / true
 */
function parseAdminFlag(value) {
    return value === 1 || value === "1" || value === true || String(value).toLowerCase() === "oui";
}

/**
 * Charge et injecte components/navbar.html et components/sidebar.html
 */
async function loadAndInjectAdminComponents() {
    const navbarContainer = document.getElementById("navbar-container");
    const sidebarContainer = document.getElementById("sidebar-container");

    try {
        const [navbarRes, sidebarRes] = await Promise.all([
            navbarContainer ? fetch("components/navbar.html") : Promise.resolve(null),
            sidebarContainer ? fetch("components/sidebar.html") : Promise.resolve(null)
        ]);

        if (navbarRes && navbarRes.ok) {
            navbarContainer.innerHTML = await navbarRes.text();
            applyCachedAdminGreeting();
        }

        if (sidebarRes && sidebarRes.ok) {
            sidebarContainer.innerHTML = await sidebarRes.text();
            highlightActiveSidebarLink();
            bindLogoutButton();
        }
    } catch (error) {
        console.error("Erreur lors de l'injection des composants admin :", error);
    }
}

/**
 * Affiche immédiatement la salutation depuis le cache localStorage
 */
function applyCachedAdminGreeting() {
    const greetingEl = document.getElementById("user-greeting");
    if (!greetingEl) return;

    try {
        const cached = JSON.parse(localStorage.getItem(ADMIN_CACHE_KEY) || "null");
        greetingEl.textContent = getDynamicGreeting(cached?.firstName || "");
    } catch {
        greetingEl.textContent = getDynamicGreeting("");
    }
}

/**
 * Active le lien correspondant à la page courante dans la sidebar
 */
function highlightActiveSidebarLink() {
    const currentPath = window.location.pathname;
    document.querySelectorAll(".sidebar-item[data-page]").forEach((link) => {
        const page = link.getAttribute("data-page");
        const isHome = page === "index.html" && (currentPath.endsWith("/") || currentPath.endsWith("index.html"));
        link.classList.toggle("active", isHome || currentPath.endsWith(page));
    });
}

/**
 * Gère le bouton de déconnexion de la sidebar
 */
function bindLogoutButton() {
    const logoutBtn = document.getElementById("logout-btn");
    if (!logoutBtn) return;

    logoutBtn.addEventListener("click", async () => {
        try {
            await signOut(auth);
            localStorage.removeItem(ADMIN_CACHE_KEY);
            window.location.href = "../connexion.html";
        } catch (error) {
            console.error("Erreur lors de la déconnexion :", error);
        }
    });
}

/**
 * Vérifie Firebase Auth + le statut admin dans D1 et met à jour le cache
 */
function syncAdminAuth() {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            try { localStorage.removeItem(ADMIN_CACHE_KEY); } catch { }
            window.location.href = "../connexion.html";
            return;
        }

        try {
            const [tokenResult, d1Res] = await Promise.all([
                user.getIdTokenResult(),
                fetch(API_URL, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "GET_USER", uid: user.uid })
                })
            ]);

            const d1Data = await d1Res.json();
            const dbUser = d1Data?.user;
            const isAdmin = tokenResult.claims?.admin === true || parseAdminFlag(dbUser?.admin);

            if (!isAdmin) {
                try { localStorage.removeItem(ADMIN_CACHE_KEY); } catch { }
                window.location.href = "../espace/index.html";
                return;
            }

            const firstName = dbUser?.displayName
                ? dbUser.displayName.trim().split(" ")[0]
                : extractFirstName(user);

            const adminPayload = {
                uid: user.uid,
                firstName: firstName,
                displayName: dbUser?.displayName || user.displayName || "",
                email: user.email || "",
                isAdmin: true,
                token: tokenResult.token,
                updatedAt: Date.now()
            };

            try {
                localStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify(adminPayload));
            } catch (e) {
                console.warn("Cache local indisponible :", e);
            }

            const greetingEl = document.getElementById("user-greeting");
            if (greetingEl) {
                greetingEl.textContent = getDynamicGreeting(firstName);
            }

            window.dispatchEvent(new CustomEvent("mdcp:adminReady", { detail: adminPayload }));
        } catch (err) {
            console.error("Erreur vérification droits admin :", err);
            window.location.href = "../espace/index.html";
        }
    });
}

// Exécution
loadAndInjectAdminComponents().then(() => {
    syncAdminAuth();
});