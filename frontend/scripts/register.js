document.addEventListener('DOMContentLoaded', function() {
    const registerForm = document.getElementById('registerForm');
    
    registerForm.addEventListener('submit', async function(event) {
        event.preventDefault();
        
        // Hämta formulärdata
        const fullname = document.getElementById('fullname').value;
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;
        const terms = document.getElementById('terms').checked;
        
        // Validera att lösenorden matchar
        if (password !== confirmPassword) {
            showError('Lösenorden matchar inte. Försök igen.');
            return;
        }
        
        // Validera att användaren godkänt villkoren
        if (!terms) {
            showError('Du måste godkänna villkoren för att skapa ett konto.');
            return;
        }
        
        try {
            // Skicka registreringsförfrågan till API
            const response = await fetch('http://localhost:3000/api/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ 
                    fullname: fullname,
                    email: email, 
                    password: password 
                })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                // Spara token i localStorage
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                
                // Visa bekräftelse och omdirigera
                alert('Konto skapat! Du är nu inloggad.');
                window.location.href = 'simpleSave.html';
            } else {
                // Visa felmeddelande från API
                showError(data.error || 'Ett fel uppstod vid registrering.');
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
            const registerForm = document.getElementById('registerForm');
            registerForm.insertBefore(errorDiv, registerForm.firstChild);
        }
        
        // Lägg till stiltilldelning om det inte redan finns i CSS
        errorDiv.style.color = '#f44336';
        errorDiv.style.backgroundColor = '#ffebee';
        errorDiv.style.padding = '10px';
        errorDiv.style.borderRadius = '4px';
        errorDiv.style.marginBottom = '15px';
        errorDiv.style.transition = 'opacity 0.3s';
        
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