-- Expenses (spec R33). The owner's own record of what the shop spent, so unlike sales they
-- can be changed and deleted. Only the server writes them.

-- 1. Records.
CREATE TABLE IF NOT EXISTS public.repeating_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN (
    'rent', 'supplies', 'resale_products', 'wages', 'insurance', 'licenses_training',
    'marketing', 'software_phone', 'equipment', 'repairs', 'other')),
  supplier text CHECK (length(supplier) BETWEEN 1 AND 120),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  day_of_month integer NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  -- Months are saved as their first day.
  start_month date NOT NULL CHECK (extract(day FROM start_month) = 1),
  end_month date CHECK (extract(day FROM end_month) = 1),
  -- The last month added. Without it, one the owner deleted would come back.
  added_through date CHECK (extract(day FROM added_through) = 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_month >= start_month)
);
CREATE INDEX IF NOT EXISTS repeating_expenses_shop_idx ON public.repeating_expenses (shop_id);

CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  expense_date date NOT NULL,
  category text NOT NULL CHECK (category IN (
    'rent', 'supplies', 'resale_products', 'wages', 'insurance', 'licenses_training',
    'marketing', 'software_phone', 'equipment', 'repairs', 'other')),
  supplier text CHECK (length(supplier) BETWEEN 1 AND 120),
  note text CHECK (length(note) BETWEEN 1 AND 500),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  repeating_expense_id uuid REFERENCES public.repeating_expenses(id) ON DELETE SET NULL,
  repeating_month date CHECK (extract(day FROM repeating_month) = 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (repeating_expense_id, repeating_month),
  CHECK (repeating_expense_id IS NULL OR repeating_month IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS expenses_shop_date_idx ON public.expenses (shop_id, expense_date);

-- 2. Owners read their own shop's records. Only the server writes.
ALTER TABLE public.repeating_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.repeating_expenses, public.expenses
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.repeating_expenses, public.expenses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.repeating_expenses, public.expenses
  TO service_role;

DROP POLICY IF EXISTS "Owners can view their shop's repeating expenses" ON public.repeating_expenses;
CREATE POLICY "Owners can view their shop's repeating expenses" ON public.repeating_expenses
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.shops s
          WHERE s.id = repeating_expenses.shop_id AND s.owner_id = (SELECT auth.uid()))
);
DROP POLICY IF EXISTS "Owners can view their shop's expenses" ON public.expenses;
CREATE POLICY "Owners can view their shop's expenses" ON public.expenses
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.shops s
          WHERE s.id = expenses.shop_id AND s.owner_id = (SELECT auth.uid()))
);

-- 3. Adds every repeating expense that has come due on the shop's clock, and returns how
--    many. Locking the shop first makes two pages opening at once take turns.
CREATE OR REPLACE FUNCTION public.add_repeating_expenses(p_shop_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := public.lock_shop_today(p_shop_id);
  v_added integer;
BEGIN
  WITH due AS (
    SELECT r.id, r.category, r.supplier, r.amount_cents, m.month::date AS month,
      -- A day past the end of the month becomes its last day.
      least(m.month + (r.day_of_month - 1) * interval '1 day',
            m.month + interval '1 month - 1 day')::date AS due_date
    FROM public.repeating_expenses r,
      LATERAL generate_series(
        greatest(r.start_month, r.added_through + interval '1 month')::timestamp,
        least(r.end_month, v_today)::timestamp,
        interval '1 month') AS m(month)
    WHERE r.shop_id = p_shop_id
  ), added AS (
    INSERT INTO public.expenses
      (shop_id, expense_date, category, supplier, amount_cents, repeating_expense_id, repeating_month)
    SELECT p_shop_id, due_date, category, supplier, amount_cents, id, month
    FROM due WHERE due_date <= v_today
    RETURNING repeating_expense_id, repeating_month
  ), marked AS (
    UPDATE public.repeating_expenses r SET added_through = a.last_month
    FROM (SELECT repeating_expense_id, max(repeating_month) AS last_month
          FROM added GROUP BY repeating_expense_id) a
    WHERE r.id = a.repeating_expense_id
  )
  SELECT count(*) INTO v_added FROM added;
  RETURN v_added;
END;
$$;

-- Supabase lets signed-in users call new functions by default. Only the server may.
REVOKE ALL ON FUNCTION public.add_repeating_expenses(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.add_repeating_expenses(uuid) TO service_role;
