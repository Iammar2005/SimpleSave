-- PostgreSQL database dump
--

-- Dumped from database version 13.11 (Debian 13.11-0+deb11u1)
-- Dumped by pg_dump version 13.11 (Debian 13.11-0+deb11u1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

-- Skapa funktion för att uppdatera updated_at kolumnen
CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

-- Skapa users-tabell
CREATE TABLE public.users (
    user_id SERIAL PRIMARY KEY,
    fullname VARCHAR(255),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    last_login TIMESTAMP WITH TIME ZONE,
    reset_token VARCHAR(255),
    reset_token_expires TIMESTAMP WITH TIME ZONE
);

-- Skapa categories-tabell
CREATE TABLE public.categories (
    category_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Skapa budget_templates-tabell
CREATE TABLE public.budget_templates (
    template_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Skapa template_categories-tabell
CREATE TABLE public.template_categories (
    template_category_id SERIAL PRIMARY KEY,
    template_id INTEGER REFERENCES public.budget_templates(template_id),
    category_id INTEGER REFERENCES public.categories(category_id),
    percentage NUMERIC(5,2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Skapa user_categories-tabell
CREATE TABLE public.user_categories (
    user_category_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES public.users(user_id),
    category_id INTEGER REFERENCES public.categories(category_id),
    name VARCHAR(100) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, name)
);

-- Skapa user_budgets-tabell
CREATE TABLE public.user_budgets (
    budget_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES public.users(user_id),
    template_id INTEGER REFERENCES public.budget_templates(template_id),
    name VARCHAR(255) NOT NULL,
    month DATE NOT NULL,
    total_amount NUMERIC(10,2) NOT NULL,
    is_active BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, month)
);

-- Skapa budget_categories-tabell
CREATE TABLE public.budget_categories (
    budget_category_id SERIAL PRIMARY KEY,
    budget_id INTEGER REFERENCES public.user_budgets(budget_id),
    category_id INTEGER REFERENCES public.categories(category_id),
    amount NUMERIC(10,2) NOT NULL,
    percentage NUMERIC(5,2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Skapa transactions-tabell
CREATE TABLE public.transactions (
    transaction_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES public.users(user_id),
    category_id INTEGER REFERENCES public.categories(category_id),
    amount NUMERIC(10,2) NOT NULL,
    description TEXT,
    date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Skapa monthly_incomes-tabell
CREATE TABLE public.monthly_incomes (
    income_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES public.users(user_id),
    amount NUMERIC(10,2) NOT NULL,
    month DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, month)
);

-- Skapa savings_goals-tabell
CREATE TABLE public.savings_goals (
    goal_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES public.users(user_id),
    name VARCHAR(100) NOT NULL,
    target_amount NUMERIC(10,2) NOT NULL,
    current_amount NUMERIC(10,2) DEFAULT 0,
    deadline DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Skapa savings_transactions-tabell
CREATE TABLE public.savings_transactions (
    savings_transaction_id SERIAL PRIMARY KEY,
    goal_id INTEGER REFERENCES public.savings_goals(goal_id),
    amount NUMERIC(10,2) NOT NULL,
    transaction_type VARCHAR(20) NOT NULL,
    date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT savings_transactions_transaction_type_check CHECK (transaction_type IN ('deposit', 'withdrawal'))
);

-- Skapa monthly_reports-tabell
CREATE TABLE public.monthly_reports (
    report_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES public.users(user_id),
    month DATE NOT NULL,
    total_income NUMERIC(10,2) NOT NULL,
    total_expenses NUMERIC(10,2) NOT NULL,
    total_savings NUMERIC(10,2) NOT NULL,
    report_data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, month)
);

-- Skapa index
CREATE INDEX idx_users_email ON public.users USING btree (email);
CREATE INDEX idx_transactions_user_date ON public.transactions USING btree (user_id, date);
CREATE INDEX idx_budget_categories_budget ON public.budget_categories USING btree (budget_id);
CREATE INDEX idx_savings_goals_user ON public.savings_goals USING btree (user_id);
CREATE INDEX idx_monthly_reports_user_month ON public.monthly_reports USING btree (user_id, month);

-- Skapa triggers för att uppdatera updated_at kolumnen
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_user_budgets_updated_at BEFORE UPDATE ON public.user_budgets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_transactions_updated_at BEFORE UPDATE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_monthly_incomes_updated_at BEFORE UPDATE ON public.monthly_incomes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_savings_goals_updated_at BEFORE UPDATE ON public.savings_goals FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ------------------------------------------------------------
-- Merchant rules: "Kom ihåg kategori per mottagare"
-- ------------------------------------------------------------
-- Tabell som mappar (user_id + normaliserad merchant) -> category_id
-- Normalisering (merchant_norm): lowercase + trim + komprimerade mellanslag
-- ------------------------------------------------------------

-- Skapa tabellen
CREATE TABLE public.merchant_rules (
    rule_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    merchant_raw TEXT NOT NULL,    -- exakt som användaren skrev
    merchant_norm TEXT NOT NULL,   -- normaliserad variant (för unika uppslag)
    category_id INTEGER NOT NULL REFERENCES public.categories(category_id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT uq_user_merchant UNIQUE (user_id, merchant_norm)
);

-- Index för snabb uppslagning (matchar hur API:t kommer fråga)
CREATE INDEX idx_rules_user_merchant
    ON public.merchant_rules (user_id, merchant_norm);

-- Trigger: uppdatera updated_at vid ändring (återanvänder din befintliga funktion)
DROP TRIGGER IF EXISTS update_merchant_rules_updated_at ON public.merchant_rules;
CREATE TRIGGER update_merchant_rules_updated_at
BEFORE UPDATE ON public.merchant_rules
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();


-- Skapa standardkategorier
INSERT INTO public.categories (name, description, is_default) VALUES
    ('Lön', 'Månadslön från arbete', true),
    ('Bidrag', 'Bidrag från staten eller kommunen', true),
    ('Övriga inkomster', 'Övriga inkomster som inte passar i andra kategorier', true),
    ('Boende', 'Hyra, ränta, amortering, försäkring', true),
    ('Mat', 'Livsmedel och mat', true),
    ('Transport', 'Kollektivtrafik, bränsle, parkering', true),
    ('Nöjen', 'Underhållning, fritid, hobby', true),
    ('Hälsa', 'Vård, medicin, träning', true),
    ('Övriga utgifter', 'Övriga utgifter som inte passar i andra kategorier', true)
ON CONFLICT DO NOTHING;

-- Skapa standardbudgetmall
INSERT INTO public.budget_templates (name, description, is_default) VALUES
    ('Standardmall', 'Standardmall för månadsbudget', true)
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.merchant_rules (
    rule_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    merchant_raw TEXT NOT NULL,
    merchant_norm TEXT NOT NULL,
    category_id INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT uq_user_merchant UNIQUE (user_id, merchant_norm)
);

CREATE INDEX IF NOT EXISTS idx_rules_user_merchant
    ON public.merchant_rules (user_id, merchant_norm);