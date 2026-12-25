document.addEventListener('DOMContentLoaded', function() {
    // DOM Elements
    const incomeForm = document.getElementById('incomeForm');
    const resultSection = document.querySelector('.result-section');
    const totalIncomeElement = document.getElementById('totalIncome');
    const savingsAmountElement = document.getElementById('savingsAmount');
    const budgetAmountElement = document.getElementById('budgetAmount');
    const budgetCategoriesElement = document.getElementById('budgetCategories');
    const saveBudgetBtn = document.getElementById('saveBudgetBtn');
    const adjustBudgetBtn = document.getElementById('adjustBudgetBtn');
    const totalPercentageElement = document.getElementById('totalPercentage');
    const percentageWarning = document.querySelector('.percentage-warning');
    const budgetChartElement = document.getElementById('budgetChart');

    // Standardkategorier för utgifter med rekommenderade procentsatser
    const expenseCategories = [
        { name: 'Boende', percentage: 30, icon: 'home', slider: 'housingSlider' },
        { name: 'Mat', percentage: 15, icon: 'utensils', slider: 'foodSlider' },
        { name: 'Transport', percentage: 10, icon: 'car', slider: 'transportSlider' },
        { name: 'Nöjen', percentage: 10, icon: 'smile', slider: 'entertainmentSlider' },
        { name: 'Hälsa', percentage: 5, icon: 'heart', slider: 'healthSlider' }
    ];

    let budgetChart = null;

    // Event Listeners
    incomeForm.addEventListener('submit', handleIncomeSubmit);
    saveBudgetBtn.addEventListener('click', showSaveBudgetModal);
    adjustBudgetBtn.addEventListener('click', () => {
        resultSection.style.display = 'none';
    });
    document.getElementById('cancelSaveBtn').addEventListener('click', hideSaveBudgetModal);
    document.getElementById('saveBudgetForm').addEventListener('submit', handleSaveBudget);

    // Lägg till event listeners för alla sliders
    expenseCategories.forEach(category => {
        const slider = document.getElementById(category.slider);
        const percentageDisplay = slider.parentElement.querySelector('.slider-percentage');
        const amountDisplay = slider.parentElement.querySelector('.slider-amount');
        
        slider.addEventListener('input', () => {
            const monthlyIncome = parseFloat(document.getElementById('monthlyIncome').value) || 0;
            const savingsGoal = parseFloat(document.getElementById('savingsGoal').value) || 0;
            const availableForBudget = monthlyIncome - savingsGoal;
            const percentage = parseInt(slider.value);
            const amount = (availableForBudget * (percentage / 100));
            
            percentageDisplay.textContent = `${percentage}%`;
            amountDisplay.textContent = formatAmount(amount);
            updateTotalPercentage();
        });
    });

    function updateTotalPercentage() {
        const total = expenseCategories.reduce((sum, category) => {
            const slider = document.getElementById(category.slider);
            return sum + parseInt(slider.value);
        }, 0);

        totalPercentageElement.textContent = total;
        
        if (total !== 100) {
            percentageWarning.style.display = 'block';
            percentageWarning.textContent = 'Den totala fördelningen måste vara exakt 100%';
            document.querySelector('.calculate-btn').disabled = true;
        } else {
            percentageWarning.style.display = 'none';
            document.querySelector('.calculate-btn').disabled = false;
        }

        return total;
    }

    function handleIncomeSubmit(e) {
        e.preventDefault();
        
        const monthlyIncome = parseFloat(document.getElementById('monthlyIncome').value);
        const savingsGoal = parseFloat(document.getElementById('savingsGoal').value);

        if (savingsGoal > monthlyIncome) {
            showNotification('Sparmålet kan inte vara högre än inkomsten', 'error');
            return;
        }

        const totalPercentage = updateTotalPercentage();
        if (totalPercentage !== 100) {
            showNotification('Justera kategorierna så att den totala fördelningen blir exakt 100%', 'error');
            return;
        }

        // Beräkna tillgängligt belopp för budget
        const availableForBudget = monthlyIncome - savingsGoal;

        // Uppdatera summor
        totalIncomeElement.textContent = formatAmount(monthlyIncome);
        savingsAmountElement.textContent = formatAmount(savingsGoal);
        budgetAmountElement.textContent = formatAmount(availableForBudget);

        // Uppdatera kategorier med värden från sliders
        expenseCategories.forEach(category => {
            const slider = document.getElementById(category.slider);
            category.percentage = parseInt(slider.value);
        });

        // Beräkna och visa budgetfördelning
        updateBudgetCategories(availableForBudget);
        updateBudgetChart(availableForBudget);

        // Visa resultatsektionen
        resultSection.style.display = 'block';
    }

    function updateBudgetCategories(availableAmount) {
        budgetCategoriesElement.innerHTML = expenseCategories.map(category => {
            const amount = (availableAmount * (category.percentage / 100));
            return `
                <div class="budget-category">
                    <div class="category-info">
                        <i class="fas fa-${category.icon} category-icon"></i>
                        <span>${category.name}</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress" style="width: ${category.percentage}%"></div>
                    </div>
                    <div class="category-details">
                        <span class="category-percentage">${category.percentage}%</span>
                        <span class="category-amount">${formatAmount(amount)}</span>
                    </div>
                </div>
            `;
        }).join('');
    }

    function updateBudgetChart(availableAmount) {
        const data = {
            labels: expenseCategories.map(c => c.name),
            datasets: [{
                data: expenseCategories.map(c => (availableAmount * (c.percentage / 100))),
                backgroundColor: [
                    '#3b82f6', // Boende - Blå
                    '#ef4444', // Mat - Röd
                    '#f97316', // Transport - Orange
                    '#8b5cf6', // Nöjen - Lila
                    '#10b981'  // Hälsa - Grön
                ]
            }]
        };

        if (budgetChart) {
            budgetChart.destroy();
        }

        budgetChart = new Chart(budgetChartElement, {
            type: 'doughnut',
            data: data,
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
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const value = context.raw;
                                const percentage = context.dataset.data[context.dataIndex];
                                return `${context.label}: ${formatAmount(value)} (${expenseCategories[context.dataIndex].percentage}%)`;
                            }
                        }
                    }
                }
            }
        });
    }

    function showSaveBudgetModal() {
        const modal = document.getElementById('saveBudgetModal');
        const monthlyIncome = parseFloat(document.getElementById('monthlyIncome').value);
        const savingsGoal = parseFloat(document.getElementById('savingsGoal').value);
        const availableForBudget = monthlyIncome - savingsGoal;

        // Uppdatera förhandsvisningen
        document.getElementById('previewIncome').textContent = formatAmount(monthlyIncome);
        document.getElementById('previewSavings').textContent = formatAmount(savingsGoal);
        document.getElementById('previewBudget').textContent = formatAmount(availableForBudget);

        // Föreslå ett standardnamn baserat på aktuell månad
        const currentDate = new Date();
        const monthNames = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 
                          'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
        const defaultName = `Budget för ${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
        document.getElementById('budgetName').value = defaultName;
        
        // Visa modalen med animation
        modal.style.display = 'flex';
        setTimeout(() => {
            modal.classList.add('show');
        }, 10);

        // Fokusera på input-fältet så användaren kan börja skriva direkt
        document.getElementById('budgetName').focus();
        document.getElementById('budgetName').select();
    }

    function hideSaveBudgetModal() {
        const modal = document.getElementById('saveBudgetModal');
        modal.classList.remove('show');
        setTimeout(() => {
            modal.style.display = 'none';
        }, 300);
    }

    // Lägg till event listener för att stänga modalen när man klickar utanför
    window.addEventListener('click', (e) => {
        const modal = document.getElementById('saveBudgetModal');
        if (e.target === modal) {
            hideSaveBudgetModal();
        }
    });

    async function handleSaveBudget(e) {
        e.preventDefault();
        
        const monthlyIncome = parseFloat(document.getElementById('monthlyIncome').value);
        const savingsGoal = parseFloat(document.getElementById('savingsGoal').value);
        const budgetName = document.getElementById('budgetName').value;
        const currentDate = new Date();

        // Uppdatera kategorierna med aktuella värden från sliders
        expenseCategories.forEach(category => {
            const slider = document.getElementById(category.slider);
            category.percentage = parseInt(slider.value);
        });

        const availableForBudget = monthlyIncome - savingsGoal;

        const requestData = {
            budget: {
                name: budgetName,
                month: currentDate.toISOString().split('T')[0],
                total_amount: monthlyIncome
            },
            savings_goal: savingsGoal,
            categories: expenseCategories.map(category => ({
                name: category.name,
                amount: (category.percentage / 100) * availableForBudget
            }))
        };

        try {
            const response = await fetch('http://localhost:3000/api/budgets', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${getAuthToken()}`
                },
                body: JSON.stringify(requestData)
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Kunde inte spara budgeten');
            }

            showNotification('Budget sparad', 'success');
            hideSaveBudgetModal();

            // Redirect to saved budgets page
            window.location.href = 'sparade-budgets.html';

        } catch (error) {
            console.error('Fel vid sparande av budget:', error);
            showNotification(error.message, 'error');
        }
    }

    // Helper functions
    function formatAmount(amount) {
        return new Intl.NumberFormat('sv-SE', {
            style: 'currency',
            currency: 'SEK'
        }).format(amount);
    }

    function getAuthToken() {
        return localStorage.getItem('token') || sessionStorage.getItem('token');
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
}); 