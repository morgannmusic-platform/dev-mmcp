import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, onAuthStateChanged, updateEmail } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDSPUArpApBuK0Cn9VbeMtqk4JC-gqruJc",
    authDomain: "morgann-music-cp.firebaseapp.com",
    projectId: "morgann-music-cp",
    storageBucket: "morgann-music-cp.firebasestorage.app",
    messagingSenderId: "666812685196",
    appId: "1:666812685196:web:d33b0ba0ac444d7d8494a9",
    measurementId: "G-0VNWRZ4XC6"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const profileForm = document.getElementById('profile-form');
const statusMsg = document.getElementById('status-msg');
const uidInput = document.getElementById('uid');
const emailInput = document.getElementById('email');
const displayNameInput = document.getElementById('displayName');
const phoneInput = document.getElementById('phone');
const companyInput = document.getElementById('company');

function showMessage(text, isError = false) {
    statusMsg.textContent = text;
    statusMsg.style.display = 'block';
    statusMsg.style.background = isError ? 'rgba(255, 0, 0, 0.1)' : 'rgba(0, 255, 0, 0.1)';
    statusMsg.style.color = isError ? '#ff6b6b' : '#51cf66';
    statusMsg.style.border = isError ? '1px solid rgba(255, 0, 0, 0.2)' : '1px solid rgba(0, 255, 0, 0.2)';
}

onAuthStateChanged(auth, async (user) => {
    if (user) {
        uidInput.value = user.uid;
        emailInput.value = user.email || '';

        // Récupération des données supplémentaires depuis Firestore
        try {
            const docRef = doc(db, "users", user.uid);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                const data = docSnap.data();
                displayNameInput.value = data.displayName || user.displayName || '';
                phoneInput.value = data.phone || '';
                companyInput.value = data.company || '';
            } else {
                displayNameInput.value = user.displayName || '';
            }
        } catch (error) {
            console.error("Erreur lors de la récupération Firestore :", error);
        }
    } else {
        window.location.href = '../login.html'; // Redirige vers le login si non connecté
    }
});

profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    statusMsg.style.display = 'none';

    const user = auth.currentUser;
    if (!user) return;

    try {
        // Mise à jour de l'email si modifié
        if (emailInput.value !== user.email) {
            await updateEmail(user, emailInput.value);
        }

        // Mise à jour ou création du document utilisateur dans Firestore
        const userRef = doc(db, "users", user.uid);
        await setDoc(userRef, {
            email: emailInput.value,
            displayName: displayNameInput.value,
            phone: phoneInput.value,
            company: companyInput.value,
            updatedAt: new Date().toISOString()
        }, { merge: true });

        showMessage("Profil mis à jour avec succès !");
    } catch (error) {
        console.error("Erreur de mise à jour :", error);
        showMessage("Erreur lors de la mise à jour : " + error.message, true);
    }
});