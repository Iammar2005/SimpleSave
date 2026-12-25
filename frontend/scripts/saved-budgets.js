class SavedBudgets {
    static getToken() {
        return localStorage.getItem('token') || sessionStorage.getItem('token');
    }

    static async loadSavedBudgets() {
        try {
            const token = this.getToken();
            if (!token) {
                throw new Error('Du måste logga in först');
            }

            const response = await fetch('http://localhost:3000/api/budgets', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                if (response.status === 401) {
                    // Om token är ogiltig, logga ut användaren
                    Auth.logout();
                    throw new Error('Din session har gått ut. Vänligen logga in igen.');
                }
                throw new Error('Kunde inte hämta sparade budgetar');
            }

            const budgets = await response.json();
            const container = document.getElementById('savedBudgets');
            container.innerHTML = ''; // Rensa existerande innehåll

            if (!budgets || budgets.length === 0) {
                container.innerHTML = `
                    <div class="empty-state">
                        <i class="fas fa-piggy-bank"></i>
                        <h3>Inga sparade budgetar</h3>
                        <p>Du har inte sparat några budgetar än. Gå till Budgeträknaren för att skapa din första budget!</p>
                        <a href="budgetraknare.html" class="create-budget-btn">
                            Skapa budget
                        </a>
                    </div>
                `;
                return;
            }

            budgets.forEach(budget => {
                const budgetCard = document.createElement('div');
                budgetCard.className = 'budget-card';
                budgetCard.innerHTML = `
                    <h3>${budget.name}</h3>
                    <p class="budget-date">${new Date(budget.month).toLocaleDateString('sv-SE', { year: 'numeric', month: 'long' })}</p>
                    <p class="budget-amount">${budget.total_amount.toLocaleString('sv-SE')} kr</p>
                    <div class="budget-categories">
                        ${budget.categories.map(cat => `
                            <div class="category-item">
                                <span>${cat.name}</span>
                                <span>${cat.amount.toLocaleString('sv-SE')} kr</span>
                            </div>
                        `).join('')}
                    </div>
                    <div class="budget-actions">
                        <button class="activate-btn ${budget.is_active ? 'active' : ''}" 
                                onclick="SavedBudgets.toggleBudgetActivation(${budget.budget_id}, ${budget.is_active})">
                            ${budget.is_active ? 'Inaktivera' : 'Aktivera'}
                        </button>
                        <button class="delete-btn" onclick="SavedBudgets.deleteBudget(${budget.budget_id})">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                `;
                container.appendChild(budgetCard);
            });

        } catch (error) {
            console.error('Error:', error);
            const container = document.getElementById('savedBudgets');
            container.innerHTML = `
                <div class="error-state">
                    <i class="fas fa-exclamation-circle"></i>
                    <h3>Något gick fel</h3>
                    <p>${error.message}</p>
                    <button onclick="SavedBudgets.loadSavedBudgets()" class="retry-btn">
                        <i class="fas fa-redo"></i>
                        Försök igen
                    </button>
                </div>
            `;
        }
    }

    static async toggleBudgetActivation(budgetId, isCurrentlyActive) {
        try {
            const token = this.getToken();
            if (!token) {
                throw new Error('Du måste logga in först');
            }

            const endpoint = isCurrentlyActive ? 
                `http://localhost:3000/api/budgets/${budgetId}/deactivate` :
                `http://localhost:3000/api/budgets/${budgetId}/set-current`;

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                if (response.status === 401) {
                    Auth.logout();
                    throw new Error('Din session har gått ut. Vänligen logga in igen.');
                }
                throw new Error(isCurrentlyActive ? 'Kunde inte inaktivera budgeten' : 'Kunde inte aktivera budgeten');
            }

            // Uppdatera vyn
            await this.loadSavedBudgets();

            // Visa bekräftelsemeddelande
            const notification = document.querySelector('.notification');
            notification.textContent = isCurrentlyActive ? 'Budget inaktiverad!' : 'Budget aktiverad!';
            notification.classList.add('show', 'success');
            setTimeout(() => notification.classList.remove('show'), 3000);

        } catch (error) {
            console.error('Error:', error);
            const notification = document.querySelector('.notification');
            notification.textContent = error.message;
            notification.classList.add('show', 'error');
            setTimeout(() => notification.classList.remove('show'), 3000);
        }
    }

    static async deleteBudget(budgetId) {
        if (!confirm('Är du säker på att du vill ta bort denna budget?')) {
            return;
        }

        try {
            const token = this.getToken();
            if (!token) {
                throw new Error('Du måste logga in först');
            }

            const response = await fetch(`http://localhost:3000/api/budgets/${budgetId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                if (response.status === 401) {
                    Auth.logout();
                    throw new Error('Din session har gått ut. Vänligen logga in igen.');
                }
                throw new Error('Kunde inte ta bort budgeten');
            }

            // Uppdatera vyn
            await this.loadSavedBudgets();

            // Visa bekräftelsemeddelande
            const notification = document.querySelector('.notification');
            notification.textContent = 'Budget borttagen!';
            notification.classList.add('show', 'success');
            setTimeout(() => notification.classList.remove('show'), 3000);

        } catch (error) {
            console.error('Error:', error);
            const notification = document.querySelector('.notification');
            notification.textContent = error.message;
            notification.classList.add('show', 'error');
            setTimeout(() => notification.classList.remove('show'), 3000);
        }
    }
}

// Vänta på att autentisering är klar innan budgetar laddas
document.addEventListener('DOMContentLoaded', async () => {
    // Vänta på att Auth.protectPage är klar
    if (await Auth.protectPage()) {
        await SavedBudgets.loadSavedBudgets();
    }
}); 