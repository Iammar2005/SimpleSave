const translations = {
    sv: {
        title: "Inställningar",
        general: "Allmänna inställningar",
        "language-label": "Språk:",
        "theme-label": "Tema:",
        "notifications-label": "Tillåt notifikationer",
        "currency-label": "Standardvaluta:",
        "security-header": "Konto & säkerhet",
        "change-password": "Ändra lösenord:",
        "email-label": "E-postadress:",
        "2fa-label": "Aktivera tvåfaktorsautentisering",
        "delete-account": "Radera mitt konto",
        "finance-header": "Ekonomirelaterade inställningar",
        "default-budget": "Standardbudgetbelopp:",
        "goal-reminders": "Aktivera sparmålspåminnelser",
        "auto-transfers": "Tillåt automatiska överföringar",
        "privacy-header": "Integritet & säkerhet",
        "allow-tracking": "Tillåt spårning",
        "allow-data": "Tillåt datainsamling",
        "view-data": "Visa sparad information",
        "clear-data": "Rensa all data",
        "footer-terms": "Användarvillkor",
        "footer-privacy": "Integritetspolicy",
        "footer-support": "Support",
        "email-placeholder": "Ange din e-postadress"
    },
    en: {
        title: "Settings",
        general: "General Settings",
        "language-label": "Language:",
        "theme-label": "Theme:",
        "notifications-label": "Allow notifications",
        "currency-label": "Default currency:",
        "security-header": "Account & Security",
        "change-password": "Change password:",
        "email-label": "Email address:",
        "2fa-label": "Enable two-factor authentication",
        "delete-account": "Delete my account",
        "finance-header": "Financial Settings",
        "default-budget": "Default budget amount:",
        "goal-reminders": "Enable savings goal reminders",
        "auto-transfers": "Allow automatic transfers",
        "privacy-header": "Privacy & Security",
        "allow-tracking": "Allow tracking",
        "allow-data": "Allow data collection",
        "view-data": "View saved information",
        "clear-data": "Clear all data",
        "footer-terms": "Terms of Service",
        "footer-privacy": "Privacy Policy",
        "footer-support": "Support",
        "email-placeholder": "Enter your email address"
    }
};

document.addEventListener("DOMContentLoaded", () => {
    const languageSelect = document.getElementById('language-select');
    const themeSelect = document.getElementById('theme-select');
    const notificationsCheckbox = document.getElementById('notifications-checkbox');

    // Sätt språk
    const savedLanguage = localStorage.getItem('language') || 'sv';
    languageSelect.value = savedLanguage;
    applyLanguage(savedLanguage);

    // Tema
    const savedTheme = localStorage.getItem('theme') || 'Ljust läge';
    themeSelect.value = savedTheme;
    applyTheme(savedTheme);

    // Checkbox
    const savedNotifications = localStorage.getItem('notifications');
    if (savedNotifications !== null) {
        notificationsCheckbox.checked = savedNotifications === 'true';
    }

    // Event listeners
    languageSelect.addEventListener('change', () => {
        const lang = languageSelect.value;
        localStorage.setItem('language', lang);
        applyLanguage(lang);
    });

    themeSelect.addEventListener('change', () => {
        const theme = themeSelect.value;
        localStorage.setItem('theme', theme);
        applyTheme(theme);
    });

    notificationsCheckbox.addEventListener('change', () => {
        localStorage.setItem('notifications', notificationsCheckbox.checked);
    });
});

function applyTheme(theme) {
    document.body.classList.remove('light-theme', 'dark-theme');
    if (theme === 'Mörkt läge') {
        document.body.classList.add('dark-theme');
    } else {
        document.body.classList.add('light-theme');
    }
}

function applyLanguage(lang) {
    const elements = document.querySelectorAll('[data-lang-key]');
    elements.forEach(el => {
        const key = el.getAttribute('data-lang-key');
        const translation = translations[lang][key];

        if (!translation) {
            console.warn(`Saknar översättning för: ${key}`);
            return;
        }

        if (key === "title") {
            document.title = translation; // Uppdatera sidans titel
        } else if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
            el.placeholder = translation; // Uppdatera placeholder
        } else if (el.tagName === "LABEL" && el.querySelector('input[type="checkbox"]')) {
            // För checkbox: ändra innerHTML och bibehåll tillståndet
            const checkbox = el.querySelector('input[type="checkbox"]');
            el.innerHTML = `<input type="checkbox" ${checkbox.checked ? "checked" : ""} id="${checkbox.id}"> ${translation}`;
        } else if (el.tagName === "BUTTON" || el.tagName === "A") {
            el.innerText = translation; // För knappar och länkar
        } else {
            el.innerText = translation; // För andra element
        }
    });
}

