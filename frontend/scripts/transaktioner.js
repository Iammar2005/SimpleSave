document.addEventListener('DOMContentLoaded', () => {
    // DOM-element
    const transactionTableBody = document.getElementById('transactionTableBody');
    const addTransactionBtn = document.getElementById('addTransactionBtn');
    const transactionModal = document.getElementById('transactionModal');
    const closeModal = document.getElementById('closeModal');
    const transactionForm = document.getElementById('transactionForm');
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.getElementById('searchBtn');
    const dateFilter = document.getElementById('dateFilter');
    const categoryFilter = document.getElementById('categoryFilter');
    const monthFilter = document.getElementById('monthFilter');
    const cancelTransaction = document.getElementById('cancelTransaction');
    const totalIncomeElement = document.getElementById('totalIncome');
    const totalExpensesElement = document.getElementById('totalExpenses');
    const balanceElement = document.getElementById('balance');
    const categoryChartContainer = document.getElementById('categoryChart');
    const typeFilter = document.getElementById('typeFilter');
    const transactionMerchant = document.getElementById('transactionMerchant');
    const rememberMerchant = document.getElementById('rememberMerchant');
    const suggestionBox = document.getElementById('suggestion');
    const transactionCategory = document.getElementById('transactionCategory');

    // Promise som representerar när kategorierna är laddade
    let categoriesReadyResolve;
    let categoriesReady = new Promise((resolve) => { categoriesReadyResolve = resolve; });

    function showSuggestion(text) {
        if (!suggestionBox) return;
        if (text) { suggestionBox.style.display = 'block'; suggestionBox.textContent = text; }
        else { suggestionBox.style.display = 'none'; suggestionBox.textContent = ''; }
      }
    
      let suggestTimer;
      function debounce(fn, ms) {
        return (...args) => {
          clearTimeout(suggestTimer);
          suggestTimer = setTimeout(() => fn(...args), ms);
        };
      }

      if (transactionMerchant) {
        transactionMerchant.addEventListener('input', debounce(async (e) => {
          const merchant = e.target.value.trim();
          showSuggestion(null);
          if (!merchant) return;
      
          // Vänta in kategorier innan vi försöker välja
          try { await categoriesReady; } catch (_) {}
      
          try {
            const res = await fetch(`http://localhost:3000/api/suggest?merchant=${encodeURIComponent(merchant)}`, {
              headers: { 'Authorization': `Bearer ${getAuthToken()}` }
            });
            const data = await res.json();
            if (res.ok && data && data.category_name) {
              const sel = document.getElementById('transactionCategory');
              const want = String(data.category_name).trim().toLowerCase();
      
              // matcha både text och value (trim + case-insensitive)
              let opt = [...sel.options].find(o =>
                String(o.text).trim().toLowerCase() === want ||
                String(o.value).trim().toLowerCase() === want
              );
      
              // Om kategorin inte finns ännu → lägg till den
              if (!opt) {
                const o = document.createElement('option');
                o.value = data.category_name;
                o.text  = data.category_name;
                sel.appendChild(o);
                opt = o;
              }
      
              sel.value = opt.value;
              showSuggestion(data.explanation || `Föreslagen kategori: ${data.category_name}`);
            } else {
              showSuggestion(null);
            }
          } catch (err) {
            console.error('Fel vid förslag:', err);
          }
        }, 150));
      }

    // Variabler
    let currentPage = 1;
    const itemsPerPage = 10;
    let transactions = [];
    let filteredTransactions = [];
    let categoryChart = null;

    // Hämta auth token
    function getAuthToken() {
        return localStorage.getItem('token') || sessionStorage.getItem('token');
    }

    // Event listeners
    addTransactionBtn.addEventListener('click', () => openModal());
    closeModal.addEventListener('click', () => closeModalWindow());
    cancelTransaction.addEventListener('click', () => closeModalWindow());
    transactionForm.addEventListener('submit', handleTransactionSubmit);
    searchBtn.addEventListener('click', handleSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });
    dateFilter.addEventListener('change', applyFilters);
    categoryFilter.addEventListener('change', applyFilters);
    monthFilter.addEventListener('change', applyFilters);
    typeFilter.addEventListener('change', applyFilters);

    // Funktioner
    async function openModal(transaction = null) {
        const modalTitle = document.getElementById('modalTitle');
        const transactionId = document.getElementById('transactionId');
      
        // Vänta alltid in kategorierna innan vi jobbar med selecten
        try { await categoriesReady; } catch(_) {}
      
        if (transaction) {
          modalTitle.textContent = 'Redigera transaktion';
          transactionId.value = transaction.id;
      
          document.getElementById('transactionDate').value = transaction.date;
          document.getElementById('transactionDescription').value = transaction.description;
      
          const catSelect = document.getElementById('transactionCategory');
          // Sätt kategori via value (måste matcha option.value)
          catSelect.value = transaction.category;
      
          // Om värdet inte fanns i listan (edge-fall): lägg till on-the-fly och välj
          if (catSelect.value !== transaction.category && transaction.category) {
            const o = document.createElement('option');
            o.value = transaction.category;
            o.text  = transaction.category;
            catSelect.appendChild(o);
            catSelect.value = transaction.category;
          }
      
          document.getElementById('transactionAmount').value = Math.abs(transaction.amount);
          document.getElementById('transactionType').value =
            isIncomeCategory(transaction.category) ? 'inkomst' : 'utgift';
        } else {
          modalTitle.innerHTML = '<i class="fas fa-plus-circle"></i> Lägg till transaktion';
          transactionForm.reset();
          transactionId.value = '';
          document.getElementById('transactionDate').valueAsDate = new Date();
      
          const rememberEl = document.getElementById('rememberMerchant');
          if (rememberEl) rememberEl.checked = false;
          if (typeof showSuggestion === 'function') showSuggestion(null);
          const merchantEl = document.getElementById('transactionMerchant');
          if (merchantEl) merchantEl.value = '';
        }
      
        // Se till att selecten inte är disabled av misstag
        const sel = document.getElementById('transactionCategory');
        if (sel) sel.disabled = false;
      
        transactionModal.style.display = 'flex';
        setTimeout(() => { transactionModal.classList.add('show'); }, 10);
      }

    function closeModalWindow() {
        const modal = document.getElementById('transactionModal');
        modal.classList.remove('show');
        setTimeout(() => {
            modal.style.display = 'none';
        }, 300);
        transactionForm.reset();
    
        // Rensa hint-rutan när modalen stängs
        if (typeof showSuggestion === 'function') showSuggestion(null);
    }

    async function handleTransactionSubmit(e) {
        e.preventDefault();
        
        const transactionId = document.getElementById('transactionId').value;
        const date = document.getElementById('transactionDate').value;
        const description = document.getElementById('transactionDescription').value;
        const category = document.getElementById('transactionCategory').value; // OBS: detta är kategorins NAMN
        const amount = parseFloat(document.getElementById('transactionAmount').value);
        const type = document.getElementById('transactionType').value;
    
        // NYTT: merchant + remember
        const merchant = (document.getElementById('transactionMerchant')?.value || '').trim();
        const remember = !!document.getElementById('rememberMerchant')?.checked;
        
        // Dynamiskt beräkna belopp baserat på kategori/typ
        let finalAmount;
        if (isIncomeCategory(category)) {
            finalAmount = Math.abs(amount); // Inkomster positiva
        } else {
            finalAmount = -Math.abs(amount); // Utgifter negativa
        }
        
        const transactionData = {
            date,
            description,
            category,       // backend tar emot kategorins NAMN i din app
            amount: finalAmount,
            merchant,       // NYTT
            remember        // NYTT
        };
    
        try {
            const response = await fetch(`http://localhost:3000/api/transactions${transactionId ? `/${transactionId}` : ''}`, {
                method: transactionId ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${getAuthToken()}`
                },
                body: JSON.stringify(transactionData)
            });
    
            if (!response.ok) throw new Error('Något gick fel vid sparande av transaktion');
    
            // Nollställ hint efter lyckad sparning
            showSuggestion(null);
    
            closeModalWindow();
            loadTransactions();
            showNotification(transactionId ? 'Transaktion uppdaterad' : 'Transaktion tillagd', 'success');
        } catch (error) {
            console.error('Fel:', error);
            showNotification('Ett fel uppstod', 'error');
        }
    }

    async function loadTransactions() {
        try {
            const response = await fetch('http://localhost:3000/api/transactions', {
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });
            
            if (!response.ok) throw new Error('Kunde inte hämta transaktioner');
            
            transactions = await response.json();
            populateMonthFilter();
            updateStatistics();
            applyFilters();
        } catch (error) {
            console.error('Fel:', error);
            showNotification('Kunde inte ladda transaktioner', 'error');
        }
    }

    function populateMonthFilter() {
        const months = {};
        
        transactions.forEach(transaction => {
            const date = new Date(transaction.date);
            const month = date.toLocaleString('sv-SE', { year: 'numeric', month: 'long' });
            months[month] = true;
        });
        
        const currentValue = monthFilter.value;
        monthFilter.innerHTML = '<option value="">Alla månader</option>';
        
        Object.keys(months).sort((a, b) => {
            const dateA = new Date(a.split(' ')[1], getMonthNumber(a.split(' ')[0]) - 1);
            const dateB = new Date(b.split(' ')[1], getMonthNumber(b.split(' ')[0]) - 1);
            return dateB - dateA; // Nyaste först
        }).forEach(month => {
            const option = document.createElement('option');
            option.value = month;
            option.textContent = month;
            monthFilter.appendChild(option);
        });
        
        monthFilter.value = currentValue;
    }

    function getMonthNumber(monthName) {
        const months = {
            'januari': 1, 'februari': 2, 'mars': 3, 'april': 4, 'maj': 5, 'juni': 6,
            'juli': 7, 'augusti': 8, 'september': 9, 'oktober': 10, 'november': 11, 'december': 12
        };
        return months[monthName.toLowerCase()];
    }

    function updateStatistics() {
        let totalIncome = 0;
        let totalExpenses = 0;
        
        transactions.forEach(transaction => {
            if (isIncomeCategory(transaction.category)) {
                totalIncome += Math.abs(transaction.amount);
            } else {
                totalExpenses += Math.abs(transaction.amount);
            }
        });
        
        const balance = totalIncome - totalExpenses;
        
        totalIncomeElement.textContent = formatAmount(totalIncome);
        totalExpensesElement.textContent = formatAmount(totalExpenses);
        balanceElement.textContent = formatAmount(balance);
        balanceElement.className = balance >= 0 ? 'income' : 'expense';
        
        updateCategoryChart();
    }

    function updateCategoryChart() {
        const categoryTotals = {};
        const categoryColors = {
            'Mat': '#ef4444',
            'Transport': '#f97316',
            'Boende': '#3b82f6',
            'Nöjen': '#8b5cf6',
            'Hälsa': '#06b6d4',
            'Övriga utgifter': '#64748b'
        };

        // Om en kategori är vald, gruppera efter beskrivning
        if (categoryFilter.value) {
            filteredTransactions.forEach(transaction => {
                if (transaction.category === categoryFilter.value) {
                    const description = transaction.description;
                    categoryTotals[description] = (categoryTotals[description] || 0) + Math.abs(transaction.amount);
                }
            });
        } else {
            // Annars visa normal kategoristatistik
            transactions.filter(t => !isIncomeCategory(t.category)).forEach(transaction => {
                const category = transaction.category;
                categoryTotals[category] = (categoryTotals[category] || 0) + Math.abs(transaction.amount);
            });
        }
        
        // Skapa diagram om det finns data
        if (Object.keys(categoryTotals).length > 0) {
            const ctx = document.createElement('canvas');
            ctx.width = 100;
            ctx.height = 100;
            categoryChartContainer.innerHTML = '';
            categoryChartContainer.appendChild(ctx);
            
            // Ta bort befintligt diagram om det finns
            if (categoryChart) {
                categoryChart.destroy();
            }
            
            // Skapa labels och dataset
            const labels = Object.keys(categoryTotals);
            const data = Object.values(categoryTotals);
            
            // Generera färger baserat på om vi visar kategorier eller beskrivningar
            const backgroundColor = categoryFilter.value 
                ? generateColors(Object.keys(categoryTotals).length)
                : Object.keys(categoryTotals).map(category => categoryColors[category] || '#64748b');
            
            // Skapa nytt diagram
            categoryChart = new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: labels,
                    datasets: [{
                        data: data,
                        backgroundColor: backgroundColor,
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
                        },
                        title: {
                            display: false
                        },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    const value = context.raw;
                                    const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                    const percentage = Math.round((value / total) * 100);
                                    return `${context.label}: ${formatAmount(value)} (${percentage}%)`;
                                }
                            }
                        }
                    }
                }
            });
        } else {
            categoryChartContainer.innerHTML = '<p class="no-data">Inga utgifter att visa</p>';
        }
    }

    // Hjälpfunktion för att generera färger
    function generateColors(count) {
        const colors = [
            '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981',
            '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef',
            '#ec4899', '#f43f5e', '#eab308', '#22c55e', '#14b8a6',
            '#0ea5e9', '#2563eb', '#7c3aed', '#c026d3', '#db2777'
        ];
        
        // Om vi behöver fler färger än vad vi har, generera slumpmässiga färger
        while (colors.length < count) {
            const r = Math.floor(Math.random() * 200) + 55;
            const g = Math.floor(Math.random() * 200) + 55;
            const b = Math.floor(Math.random() * 200) + 55;
            colors.push(`rgb(${r}, ${g}, ${b})`);
        }
        
        return colors.slice(0, count);
    }

    function applyFilters() {
        const searchTerm = searchInput.value.toLowerCase();
        const selectedDate = dateFilter.value;
        const selectedCategory = categoryFilter.value;
        const selectedMonth = monthFilter.value;
        const selectedType = typeFilter.value;

        filteredTransactions = transactions.filter(transaction => {
            // Search term filter
            const matchesSearch = transaction.description.toLowerCase().includes(searchTerm);
            
            // Date filter - Compare dates properly by converting to same format
            const matchesDate = !selectedDate || new Date(transaction.date).toISOString().split('T')[0] === selectedDate;
            
            // Category filter
            const matchesCategory = !selectedCategory || transaction.category === selectedCategory;
            
            // Type filter
            const matchesType = !selectedType || 
                (selectedType === 'income' && isIncomeCategory(transaction.category)) ||
                (selectedType === 'expense' && !isIncomeCategory(transaction.category));
            
            // Month filter
            let matchesMonth = true;
            if (selectedMonth) {
                const transactionDate = new Date(transaction.date);
                const transactionMonth = transactionDate.toLocaleString('sv-SE', { year: 'numeric', month: 'long' });
                matchesMonth = transactionMonth === selectedMonth;
            }
            
            return matchesSearch && matchesDate && matchesCategory && matchesType && matchesMonth;
        });

        // Uppdatera statistik för filtrerade transaktioner
        updateFilteredStatistics();
        
        // Uppdatera diagrammet med de filtrerade transaktionerna
        updateCategoryChart();
        
        // Nollställ paginering och rendera transaktioner
        currentPage = 1;
        renderTransactions();
    }
    
    function updateFilteredStatistics() {
        let totalIncome = 0;
        let totalExpenses = 0;
        
        filteredTransactions.forEach(transaction => {
            if (transaction.amount >= 0) {
                totalIncome += transaction.amount;
            } else {
                totalExpenses += Math.abs(transaction.amount);
            }
        });
        
        const balance = totalIncome - totalExpenses;
        
        // Uppdatera alltid statistikrutorna med de filtrerade värdena
        totalIncomeElement.textContent = formatAmount(totalIncome);
        totalExpensesElement.textContent = formatAmount(totalExpenses);
        balanceElement.textContent = formatAmount(balance);
        balanceElement.className = balance >= 0 ? 'income' : 'expense';
    }

    function handleSearch() {
        applyFilters();
    }

    function renderTransactions() {
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        const paginatedTransactions = filteredTransactions.slice(startIndex, endIndex);

        transactionTableBody.innerHTML = paginatedTransactions.length ? 
            paginatedTransactions.map(transaction => `
                <tr>
                    <td>${formatDate(transaction.date)}</td>
                    <td>${transaction.description}</td>
                    <td>${formatCategory(transaction.category)}</td>
                    <td class="${transaction.amount >= 0 ? 'income' : 'expense'}">
                        ${formatAmount(transaction.amount)}
                    </td>
                    <td>
                        <button class="action-btn edit-btn" data-transaction='${JSON.stringify(transaction)}'>
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="action-btn delete-btn" onclick="window.deleteTransaction(${transaction.id})">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                </tr>
            `).join('') : 
            '<tr><td colspan="5" class="no-data">Inga transaktioner hittades</td></tr>';

        // Lägg till event listeners för redigeringsknappar
        document.querySelectorAll('.edit-btn').forEach(button => {
            button.addEventListener('click', function() {
                const transaction = JSON.parse(this.getAttribute('data-transaction'));
                openModal(transaction);
            });
        });

        renderPagination();
    }

    function renderPagination() {
        const totalPages = Math.ceil(filteredTransactions.length / itemsPerPage);
        const pagination = document.getElementById('pagination');
        
        let paginationHTML = '';
        
        if (totalPages > 1) {
            paginationHTML += `
                <button onclick="window.changePage(1)" ${currentPage === 1 ? 'disabled' : ''}>
                    <i class="fas fa-angle-double-left"></i>
                </button>
                <button onclick="window.changePage(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''}>
                    <i class="fas fa-angle-left"></i>
                </button>
            `;

            for (let i = 1; i <= totalPages; i++) {
                if (
                    i === 1 || 
                    i === totalPages || 
                    (i >= currentPage - 1 && i <= currentPage + 1)
                ) {
                    paginationHTML += `
                        <button class="${i === currentPage ? 'active' : ''}" onclick="window.changePage(${i})">
                            ${i}
                        </button>
                    `;
                } else if (
                    i === currentPage - 2 || 
                    i === currentPage + 2
                ) {
                    paginationHTML += '<span>...</span>';
                }
            }

            paginationHTML += `
                <button onclick="window.changePage(${currentPage + 1})" ${currentPage === totalPages ? 'disabled' : ''}>
                    <i class="fas fa-angle-right"></i>
                </button>
                <button onclick="window.changePage(${totalPages})" ${currentPage === totalPages ? 'disabled' : ''}>
                    <i class="fas fa-angle-double-right"></i>
                </button>
            `;
        }

        pagination.innerHTML = paginationHTML;
    }

    async function deleteTransaction(id) {
        const deleteModal = document.getElementById('deleteModal');
        document.getElementById('deleteTransactionId').value = id;
        
        // Show delete modal
        deleteModal.style.display = 'flex';
        setTimeout(() => {
            deleteModal.classList.add('show');
        }, 10);

        // Add event listeners for delete modal buttons
        document.getElementById('confirmDeleteBtn').onclick = async function() {
            try {
                const response = await fetch(`http://localhost:3000/api/transactions/${id}`, {
                    method: 'DELETE',
                    headers: {
                        'Authorization': `Bearer ${getAuthToken()}`
                    }
                });

                if (!response.ok) throw new Error('Kunde inte ta bort transaktion');

                closeDeleteModal();
                loadTransactions();
                showNotification('Transaktion borttagen', 'success');
            } catch (error) {
                console.error('Fel:', error);
                showNotification('Kunde inte ta bort transaktion', 'error');
            }
        };

        document.getElementById('cancelDeleteBtn').onclick = closeDeleteModal;
        document.getElementById('closeDeleteModal').onclick = closeDeleteModal;
    }

    function closeDeleteModal() {
        const deleteModal = document.getElementById('deleteModal');
        deleteModal.classList.remove('show');
        setTimeout(() => {
            deleteModal.style.display = 'none';
        }, 300);
    }

    function changePage(page) {
        currentPage = page;
        renderTransactions();
    }

    // Hjälpfunktioner
    function formatDate(dateString) {
        const options = { year: 'numeric', month: 'short', day: 'numeric' };
        return new Date(dateString).toLocaleDateString('sv-SE', options);
    }

    function formatAmount(amount) {
        return new Intl.NumberFormat('sv-SE', {
            style: 'currency',
            currency: 'SEK'
        }).format(amount);
    }

    function formatCategory(category) {
        // Kategorierna är redan formaterade korrekt från backend
        return category;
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

    // Exponera funktioner globalt för onclick-hanterare
    window.openModal = openModal;
    window.deleteTransaction = deleteTransaction;
    window.changePage = changePage;

    // Hjälpfunktion för att avgöra om en kategori är inkomst
    function isIncomeCategory(category) {
        const incomeCategories = ['Lön', 'Bidrag', 'Övriga inkomster'];
        return incomeCategories.includes(category);
    }

    async function loadCategories() {
        try {
          const response = await fetch('http://localhost:3000/api/categories', {
            headers: { 'Authorization': `Bearer ${getAuthToken()}` }
          });
      
          if (!response.ok) throw new Error('Kunde inte hämta kategorier');
      
          const categories = await response.json();
          const categorySelect = document.getElementById('transactionCategory');
          if (!categorySelect) return;
      
          const prevValue = categorySelect.value;
      
          // (Valfritt) lägg in en "Välj..."-option överst
          categorySelect.innerHTML = '<option value="" disabled selected>Välj kategori</option>' +
            categories
              .filter(c => c.name && c.name.trim() !== '' && c.name !== 'Lön')
              .map(c => `<option value="${c.name}">${c.name}</option>`)
              .join('');
      
          // Återställ tidigare valt värde om möjligt
          if (prevValue) {
            const opt = [...categorySelect.options].find(o => o.value === prevValue);
            if (opt) categorySelect.value = prevValue;
          }
      
          // Markera att kategorierna är redo (bara första gången)
          if (categoriesReadyResolve) { categoriesReadyResolve(); categoriesReadyResolve = null; }
        } catch (error) {
          console.error(error);
        }
      }

    // Initial laddning
    loadTransactions();
    loadCategories();
}); 