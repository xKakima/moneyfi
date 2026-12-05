CREATE TABLE public.paycheck_split_templates (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  essentials_percentage NUMERIC NOT NULL CHECK (essentials_percentage BETWEEN 0 AND 100),
  fun_percentage NUMERIC NOT NULL CHECK (fun_percentage BETWEEN 0 AND 100),
  debt_percentage NUMERIC NOT NULL CHECK (debt_percentage BETWEEN 0 AND 100),
  save_percentage NUMERIC NOT NULL CHECK (save_percentage BETWEEN 0 AND 100),
  invest_percentage NUMERIC NOT NULL CHECK (invest_percentage BETWEEN 0 AND 100),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    essentials_percentage + fun_percentage + debt_percentage +
    save_percentage + invest_percentage <= 100
  )
);

ALTER TABLE public.paycheck_split_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own paycheck split template"
  ON public.paycheck_split_templates FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own paycheck split template"
  ON public.paycheck_split_templates FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own paycheck split template"
  ON public.paycheck_split_templates FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.paycheck_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  essentials_percentage NUMERIC NOT NULL CHECK (essentials_percentage BETWEEN 0 AND 100),
  fun_percentage NUMERIC NOT NULL CHECK (fun_percentage BETWEEN 0 AND 100),
  debt_percentage NUMERIC NOT NULL CHECK (debt_percentage BETWEEN 0 AND 100),
  save_percentage NUMERIC NOT NULL CHECK (save_percentage BETWEEN 0 AND 100),
  invest_percentage NUMERIC NOT NULL CHECK (invest_percentage BETWEEN 0 AND 100),
  category_mappings JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (jsonb_typeof(category_mappings) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, user_id),
  CHECK (end_date >= start_date),
  CHECK (
    essentials_percentage + fun_percentage + debt_percentage +
    save_percentage + invest_percentage <= 100
  )
);

CREATE INDEX paycheck_budgets_user_period_idx
  ON public.paycheck_budgets (user_id, start_date DESC, end_date);

ALTER TABLE public.paycheck_budgets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own paycheck budgets"
  ON public.paycheck_budgets FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own paycheck budgets"
  ON public.paycheck_budgets FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own paycheck budgets"
  ON public.paycheck_budgets FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own paycheck budgets"
  ON public.paycheck_budgets FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE TABLE public.paycheck_budget_manual_spending (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  paycheck_budget_id UUID NOT NULL,
  split_category TEXT NOT NULL CHECK (split_category IN ('essentials', 'fun', 'debt', 'save', 'invest')),
  amount NUMERIC NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 120),
  spent_on DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (paycheck_budget_id, user_id)
    REFERENCES public.paycheck_budgets (id, user_id)
    ON DELETE CASCADE
);

CREATE INDEX paycheck_budget_manual_spending_budget_idx
  ON public.paycheck_budget_manual_spending (paycheck_budget_id, spent_on);

ALTER TABLE public.paycheck_budget_manual_spending ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own paycheck budget manual spending"
  ON public.paycheck_budget_manual_spending FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own paycheck budget manual spending"
  ON public.paycheck_budget_manual_spending FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own paycheck budget manual spending"
  ON public.paycheck_budget_manual_spending FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.paycheck_split_templates, public.paycheck_budgets, public.paycheck_budget_manual_spending FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.paycheck_split_templates, public.paycheck_budgets TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.paycheck_budget_manual_spending TO authenticated;
