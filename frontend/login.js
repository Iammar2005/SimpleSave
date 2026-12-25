document.addEventListener('DOMContentLoaded', function() {
    // Om användaren redan är inloggad, omdirigera till dashboard
    (async function() {
        if (window.Auth && await window.Auth.isAuthenticated()) {
            window.location.href = 'simpleSave.html';
            return;
        }
    })();
    
    document.getElementById('loginForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const email = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        const rememberMe = document.getElementById('remember').checked;
        
        try {
            // Skicka inloggningsförfrågan till API
            const response = await fetch('http://localhost:3000/api/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ 
                    username: email, 
                    password: password 
                })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                // Spara token och användarinformation
                if (rememberMe) {
                    localStorage.setItem('token', data.token);
                    localStorage.setItem('user', JSON.stringify(data.user));
                } else {
                    sessionStorage.setItem('token', data.token);
                    sessionStorage.setItem('user', JSON.stringify(data.user));
                }
                
                // Omdirigera till sparad sida eller dashboard
                const redirectPath = sessionStorage.getItem('redirectAfterLogin');
                if (redirectPath) {
                    sessionStorage.removeItem('redirectAfterLogin');
                    window.location.href = redirectPath;
                } else {
                    window.location.href = 'simpleSave.html';
                }
            } else {
                // Visa felmeddelande
                showError(data.error || 'Ett fel uppstod vid inloggning');
                // Rensa lösenordsfältet
                document.getElementById('password').value = '';
            }
        } catch (error) {
            showError('Kunde inte ansluta till servern. Kontrollera din internetanslutning.');
        }
    });

    // Funktion för att visa felmeddelanden
    function showError(message) {
        // Skapa eller uppdatera felmeddelande-element
        let errorDiv = document.querySelector('.error-message');
        if (!errorDiv) {
            errorDiv = document.createElement('div');
            errorDiv.className = 'error-message';
            const loginForm = document.getElementById('loginForm');
            loginForm.insertBefore(errorDiv, loginForm.firstChild);
        }
        
        // Uppdatera meddelandet och visa det
        errorDiv.textContent = message;
        errorDiv.style.display = 'block';
        errorDiv.style.opacity = '1';
        
        // Lägg till shake-animation
        errorDiv.style.animation = 'none';
        errorDiv.offsetHeight; // Trigger reflow
        errorDiv.style.animation = 'shake 0.5s ease-in-out';
        
        // Dölj felmeddelandet efter 5 sekunder
        setTimeout(() => {
            errorDiv.style.opacity = '0';
            setTimeout(() => {
                errorDiv.style.display = 'none';
            }, 300);
        }, 5000);
    }
}); 