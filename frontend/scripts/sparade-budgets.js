document.addEventListener('DOMContentLoaded', async function() {
    const savedBudgetsGrid = document.querySelector('.saved-budgets-grid');

    // Hämta auth token
    function getAuthToken() {
        return localStorage.getItem('token') || sessionStorage.getItem('token');
    }

    async function loadSavedBudgets() {
        try {
            const response = await fetch('http://localhost:3000/api/budgets', {
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });

            if (!response.ok) throw new Error('Kunde inte hämta sparade budgets');

            const budgets = await response.json();
            displaySavedBudgets(budgets);
        } catch (error) {
            console.error('Fel vid hämtning av budgets:', error);
            showNotification('Kunde inte hämta sparade budgets', 'error');
        }
    }

    function displaySavedBudgets(budgets) {
        savedBudgetsGrid.innerHTML = budgets.map(budget => `
            <div class="budget-card">
                <div class="budget-card-header">
                    <h3>${budget.name}</h3>
                    <span class="budget-date">${formatDate(budget.month)}</span>
                </div>
                <div class="budget-card-content">
                    <div class="budget-total">
                        <span class="label">Total budget:</span>
                        <span class="value">${formatAmount(budget.total_amount)}</span>
                    </div>
                    <div class="budget-categories">
                        ${budget.categories.map(category => `
                            <div class="category-item">
                                <i class="fas fa-${getCategoryIcon(category.name)}"></i>
                                <span>${category.name}</span>
                                <span>${formatAmount(category.amount)}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
                <div class="budget-card-actions">
                    <button class="use-budget-btn" data-budget-id="${budget.budget_id}">
                        <i class="fas fa-check"></i>
                        Använd denna budget
                    </button>
                    <button class="delete-budget-btn" data-budget-id="${budget.budget_id}">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');

        // Lägg till event listeners för knapparna
        document.querySelectorAll('.use-budget-btn').forEach(btn => {
            btn.addEventListener('click', () => setAsCurrentBudget(btn.dataset.budgetId));
        });

        document.querySelectorAll('.delete-budget-btn').forEach(btn => {
            btn.addEventListener('click', () => deleteBudget(btn.dataset.budgetId));
        });
    }

    async function setAsCurrentBudget(budgetId) {
        try {
            const response = await fetch(`http://localhost:3000/api/budgets/${budgetId}/set-current`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });

            if (!response.ok) throw new Error('Kunde inte sätta budget som aktiv');

            showNotification('Budget satt som aktiv', 'success');
        } catch (error) {
            console.error('Fel vid aktivering av budget:', error);
            showNotification('Kunde inte sätta budget som aktiv', 'error');
        }
    }

    async function deleteBudget(budgetId) {
        if (!confirm('Är du säker på att du vill ta bort denna budget?')) return;

        try {
            const response = await fetch(`http://localhost:3000/api/budgets/${budgetId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });

            if (!response.ok) throw new Error('Kunde inte ta bort budgeten');

            showNotification('Budget borttagen', 'success');
            loadSavedBudgets();
        } catch (error) {
            console.error('Fel vid borttagning av budget:', error);
            showNotification('Kunde inte ta bort budgeten', 'error');
        }
    }

    function getCategoryIcon(category) {
        const icons = {
            'Boende': 'home',
            'Mat': 'utensils',
            'Transport': 'car',
            'Nöjen': 'smile',
            'Hälsa': 'heart',
            'Övriga utgifter': 'ellipsis-h'
        };
        return icons[category] || 'tag';
    }

    function formatAmount(amount) {
        return new Intl.NumberFormat('sv-SE', {
            style: 'currency',
            currency: 'SEK'
        }).format(amount);
    }

    function formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleString('sv-SE', { year: 'numeric', month: 'long' });
    }

    function showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.classList.add('show');
        }, 100);
        
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => {
                notification.remove();
            }, 300);
        }, 3000);
    }

    // Ladda sparade budgets när sidan laddas
    loadSavedBudgets();
}); 