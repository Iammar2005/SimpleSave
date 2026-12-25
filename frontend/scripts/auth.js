// auth.js - Hantera autentisering för SimpleSave

/**
 * Kontrollerar om användaren är inloggad genom att verifiera token
 * @returns {Promise<boolean>} Sant om användaren är inloggad, annars falskt
 */
async function isAuthenticated() {
    // Hämta token från localStorage eller sessionStorage
    const token = localStorage.getItem('token') || sessionStorage.getItem('token');
    
    if (!token) {
        return false;
    }
    
    try {
        // Verifiera token med backend
        const response = await fetch('http://localhost:3000/api/verify-token', {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        return response.ok && data.valid;
    } catch (error) {
        console.error('Fel vid tokenverifiering:', error);
        return false;
    }
}

/**
 * Skyddar sidor som kräver inloggning, omdirigerar till login vid behov
 */
async function protectPage() {
    const authenticated = await isAuthenticated();
    
    if (!authenticated) {
        // Spara aktuell sökväg för att kunna återgå efter inloggning
        const currentPath = window.location.pathname;
        sessionStorage.setItem('redirectAfterLogin', currentPath);
        
        // Använd relativ sökväg som fungerar oavsett var applikationen körs
        window.location.href = 'login.html';
        return false;
    }
    
    return true;
}

/**
 * Hämtar inloggad användares information
 * @returns {Object|null} Användarobjekt eller null om inte inloggad
 */
function getCurrentUser() {
    const userStr = localStorage.getItem('user') || sessionStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
}

/**
 * Loggar ut användaren genom att ta bort tokens och användardata
 */
function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    
    // Omdirigera till inloggningssidan med relativ sökväg
    window.location.href = 'index.html';
}

/**
 * Uppdaterar UI-element baserat på inloggningsstatus
 */
async function updateAuthUI() {
    const authenticated = await isAuthenticated();
    const authLinks = document.querySelectorAll('.auth-dependent');
    const nonAuthLinks = document.querySelectorAll('.non-auth-dependent');
    const userInfoElements = document.querySelectorAll('.user-info');
    
    // Visa/dölj element beroende på inloggningsstatus
    authLinks.forEach(el => el.style.display = authenticated ? 'inline-block' : 'none');
    nonAuthLinks.forEach(el => el.style.display = authenticated ? 'none' : 'inline-block');
    
    // Uppdatera användarinformation om inloggad
    if (authenticated) {
        const user = getCurrentUser();
        userInfoElements.forEach(el => {
            if (user) {
                const displayName = user.fullname || user.email;
                // Visa som "Välkommen, [Användarnamn]" med ikon
                el.innerHTML = `<i class="fas fa-user-circle"></i> ${displayName}`;
                el.style.display = 'inline-block';
            }
        });
    }
}

// Exportera funktioner
window.Auth = {
    isAuthenticated,
    protectPage,
    getCurrentUser,
    logout,
    updateAuthUI
}; 