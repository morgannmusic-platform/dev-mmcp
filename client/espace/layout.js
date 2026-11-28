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
const CACHE_KEY = "mdcp_user_profile_cache";

function getDynamicGreeting(firstName) {
    const hour = new Date().getHours();
    let salutation = "Bonjour";

    if (hour >= 0 && hour < 5) salutation = "Bonne nuit";
    else if (hour >= 5 && hour < 12) salutation = "Bonjour";
    else if (hour >= 12 && hour < 14) salutation = "Bon appétit";
    else if (hour >= 14 && hour < 18) salutation = "Bon après-midi";
    else if (hour >= 18 && hour < 22) salutation = "Bonsoir";
    else salutation = "Bonne soirée";

    return firstName ? `${salutation} ${firstName} !` : `${salutation} !`;
}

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

function parseAdminFlag(value) {
    return value === 1 || value === "1" || value === true || String(value).toLowerCase() === "oui";
}

function updateNavbarUI(firstName, isAdmin) {
    const greetingEl = document.getElementById("user-greeting");
    if (greetingEl) {
        greetingEl.textContent = getDynamicGreeting(firstName);
    }

    const adminBtn = document.getElementById("admin-dashboard-btn");
    if (adminBtn) {
        adminBtn.style.display = isAdmin ? "inline-flex" : "none";
    }
}

async function loadAndInjectComponents() {
    const navbarContainer = document.getElementById("navbar-container");
    const sidebarContainer = document.getElementById("sidebar-container");

    try {
        const [navbarRes, sidebarRes] = await Promise.all([
            navbarContainer ? fetch("components/navbar.html") : Promise.resolve(null),
            sidebarContainer ? fetch("components/sidebar.html") : Promise.resolve(null)
        ]);

        if (navbarRes && navbarRes.ok) {
            navbarContainer.innerHTML = await navbarRes.text();
            applyCachedUserUI();
        }

        if (sidebarRes && sidebarRes.ok) {
            sidebarContainer.innerHTML = await sidebarRes.text();
            highlightActiveSidebarLink();
            bindLogoutButton();
        }
    } catch (error) {
        console.error("Erreur lors de l'injection de la navbar/sidebar :", error);
    }
}

function applyCachedUserUI() {
    try {
        const cachedData = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
        updateNavbarUI(cachedData?.firstName || "", Boolean(cachedData?.isAdmin));
    } catch {
        updateNavbarUI("", false);
    }
}

function highlightActiveSidebarLink() {
    const currentPath = window.location.pathname;
    document.querySelectorAll(".sidebar-item[data-page]").forEach((link) => {
        const targetPage = link.getAttribute("data-page");
        const isHome = targetPage === "index.html" && (currentPath.endsWith("/") || currentPath.endsWith("index.html"));
        link.classList.toggle("active", isHome || currentPath.endsWith(targetPage));
    });
}

function bindLogoutButton() {
    const logoutBtn = document.getElementById("logout-btn");
    if (!logoutBtn) return;

    logoutBtn.addEventListener("click", async () => {
        try {
            await signOut(auth);
            localStorage.removeItem(CACHE_KEY);
            window.location.href = "../connexion.html";
        } catch (error) {
            console.error("Erreur de déconnexion :", error);
        }
    });
}

async function fetchUserFromD1(user) {
    try {
        const res = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "GET_USER", uid: user.uid })
        });
        const data = await res.json();

        // Si l'utilisateur n'existe pas encore dans D1, on l'initialise
        if (data.success && !data.user) {
            await fetch(API_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "SAVE_USER",
                    uid: user.uid,
                    email: user.email || "",
                    displayName: user.displayName || ""
                })
            });
            return null;
        }
        return data.user || null;
    } catch (err) {
        console.warn("Impossible de récupérer le profil D1 :", err);
        return null;
    }
}

function syncFirebaseAuthCache() {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            try { localStorage.removeItem(CACHE_KEY); } catch { }
            window.location.href = "../connexion.html";
            return;
        }

        const d1User = await fetchUserFromD1(user);
        const firstName = d1User?.displayName
            ? d1User.displayName.trim().split(" ")[0]
            : extractFirstName(user);
        const isAdmin = parseAdminFlag(d1User?.admin);

        const userPayload = {
            uid: user.uid,
            firstName: firstName,
            displayName: d1User?.displayName || user.displayName || "",
            email: user.email || "",
            phone: d1User?.phone || "",
            company: d1User?.company || "",
            isAdmin: isAdmin,
            updatedAt: Date.now()
        };

        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(userPayload));
        } catch (e) {
            console.warn("Cache local indisponible :", e);
        }

        updateNavbarUI(firstName, isAdmin);
        window.dispatchEvent(new CustomEvent("mdcp:userLoaded", { detail: userPayload }));
    });
}

loadAndInjectComponents().then(() => {
    syncFirebaseAuthCache();
});