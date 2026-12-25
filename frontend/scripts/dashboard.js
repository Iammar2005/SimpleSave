document.addEventListener('DOMContentLoaded', async function() {
    // DOM Elements
    const quickTransactionForm = document.getElementById('quickTransactionForm');
    const monthlyBalanceElement = document.getElementById('monthlyBalance');
    const balanceTrendElement = document.getElementById('balanceTrend');
    const recentTransactionsElement = document.getElementById('recentTransactions');
    const expensesChartElement = document.getElementById('expensesChart');
    const categoryBudgetsElement = document.getElementById('categoryBudgets');
    const currentMonthElement = document.getElementById('currentMonth');
    const remainingBudgetElement = document.getElementById('remainingBudget');
    const savedAmountElement = document.getElementById('savedAmount');

    // Chart instance
    let expensesChart = null;

    // Hämta auth token
    function getAuthToken() {
        return localStorage.getItem('token') || sessionStorage.getItem('token');
    }

    // Event Listeners
    quickTransactionForm.addEventListener('submit', handleQuickTransaction);

    // Initialize dashboard
    initializeDashboard();

    async function handleQuickTransaction(e) {
        e.preventDefault();

        const amount = document.getElementById('quickAmount').value;
        const description = document.getElementById('quickDescription').value;
        const category = document.getElementById('quickCategory').value;

        // Always treat quick transactions as expenses (negative amount)
        const finalAmount = -Math.abs(amount);

        const transactionData = {
            date: new Date().toISOString().split('T')[0],
            description,
            category,
            amount: finalAmount
        };

        try {
            const response = await fetch('http://localhost:3000/api/transactions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${getAuthToken()}`
                },
                body: JSON.stringify(transactionData)
            });

            if (!response.ok) throw new Error('Kunde inte spara transaktionen');

            // Reset form
            quickTransactionForm.reset();

            // Show success notification
            showNotification('Transaktion sparad', 'success');

            // Refresh dashboard data
            await initializeDashboard();

        } catch (error) {
            console.error('Fel:', error);
            showNotification('Kunde inte spara transaktionen', 'error');
        }
    }

    async function initializeDashboard() {
        try {
            // Fetch transactions
            const response = await fetch('http://localhost:3000/api/transactions', {
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });

            if (!response.ok) throw new Error('Kunde inte hämta transaktioner');

            const transactions = await response.json();

            // Hämta aktuell budget
            const budgetResponse = await fetch('http://localhost:3000/api/budgets/current', {
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });

            let currentBudget = null;
            if (budgetResponse.ok) {
                currentBudget = await budgetResponse.json();
            }

            // Update UI components
            updateMonthlyBalance(transactions);
            updateExpensesChart(transactions);
            updateRecentTransactions(transactions);
            updateBudgetOverview(transactions, currentBudget);

        } catch (error) {
            console.error('Fel vid initialisering av dashboard:', error);
            showNotification('Kunde inte ladda dashboard', 'error');
        }
    }

    function updateMonthlyBalance(transactions) {
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();

        // Filter transactions for current month
        const monthlyTransactions = transactions.filter(t => {
            const date = new Date(t.date);
            return date.getMonth() === currentMonth && date.getFullYear() === currentYear;
        });

        // Calculate total
        const monthlyTotal = monthlyTransactions.reduce((sum, t) => sum + t.amount, 0);

        // Calculate previous month's total for trend
        const previousMonth = currentMonth === 0 ? 11 : currentMonth - 1;
        const previousYear = currentMonth === 0 ? currentYear - 1 : currentYear;
        const previousMonthTransactions = transactions.filter(t => {
            const date = new Date(t.date);
            return date.getMonth() === previousMonth && date.getFullYear() === previousYear;
        });
        const previousMonthTotal = previousMonthTransactions.reduce((sum, t) => sum + t.amount, 0);

        // Calculate trend percentage
        let trendPercentage = 0;
        if (previousMonthTotal !== 0) {
            trendPercentage = ((monthlyTotal - previousMonthTotal) / Math.abs(previousMonthTotal)) * 100;
        }

        // Update UI
        monthlyBalanceElement.textContent = formatAmount(monthlyTotal);
        monthlyBalanceElement.className = monthlyTotal >= 0 ? 'stat-value income' : 'stat-value expense';

        const trendIcon = balanceTrendElement.previousElementSibling;
        if (trendPercentage > 0) {
            trendIcon.className = 'fas fa-arrow-up trend-up';
        } else if (trendPercentage < 0) {
            trendIcon.className = 'fas fa-arrow-down trend-down';
        }

        balanceTrendElement.textContent = `${Math.abs(trendPercentage).toFixed(1)}% från förra månaden`;
    }

    function updateExpensesChart(transactions) {
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();

        // Filter current month's expenses
        const monthlyExpenses = transactions.filter(t => {
            const date = new Date(t.date);
            return date.getMonth() === currentMonth && 
                   date.getFullYear() === currentYear && 
                   !isIncomeCategory(t.category);
        });

        // Group by category
        const categoryTotals = {};
        monthlyExpenses.forEach(t => {
            categoryTotals[t.category] = (categoryTotals[t.category] || 0) + Math.abs(t.amount);
        });

        // Prepare chart data
        const labels = Object.keys(categoryTotals);
        const data = Object.values(categoryTotals);
        const colors = [
            '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981',
            '#06b6d4', '#3b82f6', '#6366f1'
        ];

        // Create or update chart
        if (expensesChart) {
            expensesChart.destroy();
        }

        expensesChart = new Chart(expensesChartElement, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: colors,
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: {
                            font: {
                                size: 12
                            }
                        }
                    }
                }
            }
        });
    }

    function updateRecentTransactions(transactions) {
        // Sort by date descending and take last 5
        const recentTransactions = transactions
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 5);

        // Update UI
        recentTransactionsElement.innerHTML = recentTransactions.map(t => `
            <div class="transaction-item">
                <span>${t.description}</span>
                <span class="amount ${t.amount >= 0 ? 'income' : 'expense'}">
                    ${formatAmount(t.amount)}
                </span>
            </div>
        `).join('');
    }

    function updateBudgetOverview(transactions, budget) {
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();

        // Update current month display
        currentMonthElement.textContent = new Date().toLocaleString('sv-SE', { 
            year: 'numeric', 
            month: 'long' 
        });

        // Calculate monthly totals
        const monthlyTransactions = transactions.filter(t => {
            const date = new Date(t.date);
            return date.getMonth() === currentMonth && date.getFullYear() === currentYear;
        });

        const monthlyIncome = monthlyTransactions
            .filter(t => isIncomeCategory(t.category))
            .reduce((sum, t) => sum + t.amount, 0);

        const monthlyExpenses = monthlyTransactions
            .filter(t => !isIncomeCategory(t.category))
            .reduce((sum, t) => sum + Math.abs(t.amount), 0);

        // Om vi har en sparad budget, använd den
        if (budget && !budget.message) {
            const totalBudget = budget.total_amount;
            const remaining = totalBudget - monthlyExpenses;
            remainingBudgetElement.textContent = formatAmount(remaining);
            savedAmountElement.textContent = formatAmount(Math.max(0, remaining));

            // Visa budgetkategorier från den sparade budgeten
            categoryBudgetsElement.innerHTML = budget.categories.map(category => {
                const spent = monthlyTransactions
                    .filter(t => t.category === category.name)
                    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
                
                const percentage = Math.min((spent / category.amount) * 100, 100);
                const icon = getCategoryIcon(category.name);

                return `
                    <div class="budget-item">
                        <div class="category-info">
                            <i class="fas fa-${icon} category-icon"></i>
                            <span>${category.name}</span>
                        </div>
                        <div class="progress-bar">
                            <div class="progress" style="width: ${percentage}%"></div>
                        </div>
                        <span class="amount">${formatAmount(spent)} / ${formatAmount(category.amount)}</span>
                    </div>
                `;
            }).join('');
        } else {
            // Om ingen budget finns, visa standardvy
            const remaining = monthlyIncome - monthlyExpenses;
            remainingBudgetElement.textContent = formatAmount(remaining);
            savedAmountElement.textContent = formatAmount(Math.max(0, remaining));

            const categories = ['Boende', 'Mat', 'Transport', 'Nöjen', 'Hälsa', 'Övriga utgifter'];
            categoryBudgetsElement.innerHTML = categories.map(category => {
                const spent = monthlyTransactions
                    .filter(t => t.category === category)
                    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
                
                const budget = monthlyIncome * 0.2; // Example budget allocation
                const percentage = Math.min((spent / budget) * 100, 100);
                const icon = getCategoryIcon(category);

                return `
                    <div class="budget-item">
                        <div class="category-info">
                            <i class="fas fa-${icon} category-icon"></i>
                            <span>${category}</span>
                        </div>
                        <div class="progress-bar">
                            <div class="progress" style="width: ${percentage}%"></div>
                        </div>
                        <span class="amount">${formatAmount(spent)}</span>
                    </div>
                `;
            }).join('');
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

    // Helper functions
    function formatAmount(amount) {
        return new Intl.NumberFormat('sv-SE', {
            style: 'currency',
            currency: 'SEK'
        }).format(amount);
    }

    function isIncomeCategory(category) {
        return ['Lön', 'Bidrag', 'Övriga inkomster'].includes(category);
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

    // Funktion för att hämta och visa den aktiva budgeten
    async function loadActiveBudget() {
        try {
            const response = await fetch('http://localhost:3000/api/budgets/current', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (!response.ok) {
                if (response.status === 404) {
                    // Ingen aktiv budget hittades
                    document.getElementById('remainingBudget').textContent = '0 kr';
                    document.getElementById('savedAmount').textContent = '0 kr';
                    document.getElementById('categoryBudgets').innerHTML = '<p>Ingen aktiv budget. Gå till Sparade Budgetar för att aktivera en budget.</p>';
                    return;
                }
                throw new Error('Kunde inte hämta aktiv budget');
            }

            const budget = await response.json();
            
            // Uppdatera budgetöversikten
            document.getElementById('currentMonth').textContent = new Date(budget.month).toLocaleDateString('sv-SE', { year: 'numeric', month: 'long' });
            
            // Beräkna och visa återstående budget
            const totalSpent = 0; // TODO: Implementera uträkning av spenderat belopp
            const remaining = budget.total_amount - totalSpent;
            document.getElementById('remainingBudget').textContent = `${remaining.toLocaleString('sv-SE')} kr`;
            
            // Visa sparat belopp (kan implementeras senare)
            document.getElementById('savedAmount').textContent = '0 kr';
            
            // Visa kategorier
            const categoryBudgetsContainer = document.getElementById('categoryBudgets');
            categoryBudgetsContainer.innerHTML = budget.categories.map(category => `
                <div class="category-budget">
                    <div class="category-info">
                        <span class="category-name">${category.name}</span>
                        <span class="category-amount">${category.amount.toLocaleString('sv-SE')} kr</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress" style="width: ${category.percentage}%"></div>
                    </div>
                </div>
            `).join('');

        } catch (error) {
            console.error('Error:', error);
            // Visa felmeddelande till användaren
            const notification = document.querySelector('.notification');
            notification.textContent = error.message;
            notification.classList.add('show', 'error');
            setTimeout(() => notification.classList.remove('show'), 3000);
        }
    }

    // Ladda aktiv budget när sidan laddas
    document.addEventListener('DOMContentLoaded', () => {
        loadActiveBudget();
    });
}); 