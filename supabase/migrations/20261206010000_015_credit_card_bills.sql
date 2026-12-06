CREATE TABLE public.credit_card_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT CHECK (name IS NULL OR length(trim(name)) BETWEEN 1 AND 80),
  amount NUMERIC NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  due_date DATE NOT NULL,
  paid BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX credit_card_bills_user_due_idx
  ON public.credit_card_bills (user_id, paid, due_date);

ALTER TABLE public.credit_card_bills ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own credit card bills"
  ON public.credit_card_bills FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own credit card bills"
  ON public.credit_card_bills FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own credit card bills"
  ON public.credit_card_bills FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own credit card bills"
  ON public.credit_card_bills FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.credit_card_bills FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.credit_card_bills TO authenticated;