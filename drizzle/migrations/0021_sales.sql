-- Checkout and daily totals (spec R31, R32). A sale, its lines and its payments are saved
-- together by the functions below, and never changed afterwards: a void or a refund is a new
-- entry with negative amounts, so adding up a day's rows gives that day's money.

-- 1. The owner's settings. Owners can write to shops directly, so the limits live here.
ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS tax_rate_thousandths integer NOT NULL DEFAULT 0
    CHECK (tax_rate_thousandths BETWEEN 0 AND 30000),
  ADD COLUMN IF NOT EXISTS tax_services boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tax_products boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS cash_discount_basis_points integer NOT NULL DEFAULT 0
    CHECK (cash_discount_basis_points BETWEEN 0 AND 2000);

-- 2. The days online money arrived and went back. Older rows never recorded them: a payment
--    came within the booking's hold, so the time it was made is close.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS refunded_at timestamptz;

UPDATE public.bookings SET
  paid_at = COALESCE(paid_at, created_at),
  refunded_at = CASE WHEN refunded_cents > 0
    THEN COALESCE(refunded_at, cancelled_at, updated_at) END
WHERE amount_paid_cents > 0 AND paid_at IS NULL;

CREATE INDEX IF NOT EXISTS bookings_shop_paid_at_idx
  ON public.bookings (shop_id, paid_at) WHERE paid_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS bookings_shop_refunded_at_idx
  ON public.bookings (shop_id, refunded_at) WHERE refunded_at IS NOT NULL;

-- 3. Records.
CREATE TABLE IF NOT EXISTS public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('sale', 'void', 'refund')),
  corrects_sale_id uuid REFERENCES public.sales(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  shop_date date NOT NULL,
  subtotal_cents integer NOT NULL,
  discount_cents integer NOT NULL,
  cash_discount_cents integer NOT NULL,
  tax_cents integer NOT NULL,
  tax_rate_thousandths integer NOT NULL,
  tip_cents integer NOT NULL,
  tip_provider_id uuid REFERENCES public.providers(id) ON DELETE SET NULL,
  tip_provider_name text,
  total_cents integer NOT NULL,
  deposit_cents integer NOT NULL,
  due_cents integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, request_id),
  CHECK ((kind = 'sale') = (corrects_sale_id IS NULL)),
  CHECK (total_cents = subtotal_cents - discount_cents - cash_discount_cents + tax_cents + tip_cents),
  CHECK (due_cents = total_cents - deposit_cents),
  CHECK (CASE WHEN kind = 'sale'
    THEN least(subtotal_cents, discount_cents, cash_discount_cents, tax_cents, tip_cents, deposit_cents, due_cents) >= 0
    ELSE greatest(subtotal_cents, discount_cents, cash_discount_cents, tax_cents, tip_cents, deposit_cents, due_cents) <= 0
  END)
);
CREATE INDEX IF NOT EXISTS sales_shop_date_idx ON public.sales (shop_id, shop_date);
CREATE INDEX IF NOT EXISTS sales_booking_idx ON public.sales (booking_id);
CREATE INDEX IF NOT EXISTS sales_corrects_idx ON public.sales (corrects_sale_id);
CREATE INDEX IF NOT EXISTS sales_tip_provider_idx ON public.sales (tip_provider_id);

CREATE TABLE IF NOT EXISTS public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  -- On a void or refund: the line it gives back. Once each.
  corrects_item_id uuid UNIQUE REFERENCES public.sale_items(id) ON DELETE CASCADE,
  position integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('service', 'product')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  provider_id uuid REFERENCES public.providers(id) ON DELETE SET NULL,
  provider_name text,
  unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 0),
  quantity integer NOT NULL CHECK (quantity <> 0),
  discount_cents integer NOT NULL,
  tax_cents integer NOT NULL,
  total_cents integer NOT NULL,
  CHECK (total_cents = unit_price_cents * quantity - discount_cents + tax_cents)
);
CREATE INDEX IF NOT EXISTS sale_items_sale_idx ON public.sale_items (sale_id);
CREATE INDEX IF NOT EXISTS sale_items_provider_idx ON public.sale_items (provider_id);

CREATE TABLE IF NOT EXISTS public.sale_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('cash', 'own_card', 'other')),
  amount_cents integer NOT NULL CHECK (amount_cents <> 0)
);
CREATE INDEX IF NOT EXISTS sale_payments_sale_idx ON public.sale_payments (sale_id);

-- One row per count: closing a day again adds a row, and the latest one counts.
CREATE TABLE IF NOT EXISTS public.day_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  shop_date date NOT NULL,
  expected_cash_cents integer NOT NULL,
  counted_cash_cents integer NOT NULL CHECK (counted_cash_cents >= 0),
  note text CHECK (length(note) <= 500),
  closed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS day_closings_shop_date_idx
  ON public.day_closings (shop_id, shop_date, closed_at DESC);

-- 4. Owners read their own shop's records. Nobody can change one, not even the server,
--    which can add them only through the functions below.
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.day_closings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.sales, public.sale_items, public.sale_payments, public.day_closings
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.sales, public.sale_items, public.sale_payments, public.day_closings
  TO authenticated;
GRANT SELECT, DELETE ON public.sales, public.sale_items, public.sale_payments, public.day_closings
  TO service_role;

DROP POLICY IF EXISTS "Owners can view their shop's sales" ON public.sales;
CREATE POLICY "Owners can view their shop's sales" ON public.sales
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.shops s
          WHERE s.id = sales.shop_id AND s.owner_id = (SELECT auth.uid()))
);
DROP POLICY IF EXISTS "Owners can view their shop's sale items" ON public.sale_items;
CREATE POLICY "Owners can view their shop's sale items" ON public.sale_items
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.sales x JOIN public.shops s ON s.id = x.shop_id
          WHERE x.id = sale_items.sale_id AND s.owner_id = (SELECT auth.uid()))
);
DROP POLICY IF EXISTS "Owners can view their shop's sale payments" ON public.sale_payments;
CREATE POLICY "Owners can view their shop's sale payments" ON public.sale_payments
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.sales x JOIN public.shops s ON s.id = x.shop_id
          WHERE x.id = sale_payments.sale_id AND s.owner_id = (SELECT auth.uid()))
);
DROP POLICY IF EXISTS "Owners can view their shop's day closings" ON public.day_closings;
CREATE POLICY "Owners can view their shop's day closings" ON public.day_closings
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.shops s
          WHERE s.id = day_closings.shop_id AND s.owner_id = (SELECT auth.uid()))
);

-- 5. An appointment with a sale keeps its status until the sale is voided, whichever way
--    the change comes. Otherwise cancelling would refund a deposit the sale has used.
CREATE OR REPLACE FUNCTION public.booking_has_open_sale(p_booking_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.sales s
    WHERE s.booking_id = p_booking_id AND s.kind = 'sale'
      AND NOT EXISTS (SELECT 1 FROM public.sales v
                      WHERE v.corrects_sale_id = s.id AND v.kind = 'void')
  );
$$;

CREATE OR REPLACE FUNCTION public.keep_checked_out_booking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.booking_has_open_sale(OLD.id) THEN
    RAISE EXCEPTION 'This appointment is checked out. Void its sale first.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_keep_checked_out ON public.bookings;
CREATE TRIGGER bookings_keep_checked_out
BEFORE UPDATE OF status ON public.bookings
FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status)
EXECUTE FUNCTION public.keep_checked_out_booking();

-- 6. The writes. Each locks the shop's row first, so a shop's money changes one at a time:
--    two checkouts, or a void and a closing, can't pass each other's checks.
CREATE OR REPLACE FUNCTION public.lock_shop_today(p_shop_id uuid)
RETURNS date LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_zone text;
BEGIN
  SELECT timezone INTO v_zone FROM public.shops WHERE id = p_shop_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Shop not found'; END IF;
  RETURN (clock_timestamp() AT TIME ZONE v_zone)::date;
END;
$$;

-- Every total is worked out by the server; this refuses one that doesn't add up, and a
-- provider from another shop.
CREATE OR REPLACE FUNCTION public.require_sale_adds_up(p_sale_id uuid)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.sales;
  v_items record;
  v_paid bigint;
BEGIN
  SELECT * INTO s FROM public.sales WHERE id = p_sale_id;
  SELECT count(*) AS n, COALESCE(sum(unit_price_cents * quantity), 0) AS subtotal,
    COALESCE(sum(discount_cents), 0) AS discount, COALESCE(sum(tax_cents), 0) AS tax
  INTO v_items FROM public.sale_items WHERE sale_id = p_sale_id;
  SELECT COALESCE(sum(amount_cents), 0) INTO v_paid
  FROM public.sale_payments WHERE sale_id = p_sale_id;

  IF (s.kind = 'sale' AND v_items.n = 0)
     OR v_items.subtotal <> s.subtotal_cents
     OR v_items.discount <> s.discount_cents + s.cash_discount_cents
     OR v_items.tax <> s.tax_cents
     OR v_paid <> s.due_cents
     OR EXISTS (SELECT 1 FROM public.sale_items i WHERE i.sale_id = s.id AND sign(i.quantity) <> CASE s.kind WHEN 'sale' THEN 1 ELSE -1 END)
     OR EXISTS (SELECT 1 FROM public.sale_payments p WHERE p.sale_id = s.id AND sign(p.amount_cents) <> CASE s.kind WHEN 'sale' THEN 1 ELSE -1 END)
  THEN
    RAISE EXCEPTION 'The sale doesn''t add up.' USING ERRCODE = 'check_violation';
  END IF;

  IF EXISTS (
    SELECT 1 FROM (
      SELECT provider_id FROM public.sale_items WHERE sale_id = s.id
      UNION ALL SELECT s.tip_provider_id
    ) used JOIN public.providers p ON p.id = used.provider_id
    WHERE p.shop_id <> s.shop_id
  ) THEN
    RAISE EXCEPTION 'Selected provider does not belong to this shop' USING ERRCODE = 'check_violation';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_sale(
  p_shop_id uuid, p_request_id uuid, p_sale jsonb, p_items jsonb, p_payments jsonb,
  p_booking_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := public.lock_shop_today(p_shop_id);
  v_booking public.bookings;
  v_sale public.sales;
BEGIN
  -- The same request again, for example after a lost connection: the sale it already made.
  -- If the ticket was changed in between, say so rather than pass the old one off as it.
  SELECT * INTO v_sale FROM public.sales WHERE shop_id = p_shop_id AND request_id = p_request_id;
  IF FOUND THEN
    IF v_sale.total_cents <> (p_sale ->> 'total_cents')::integer
       OR v_sale.due_cents <> (p_sale ->> 'due_cents')::integer
       OR EXISTS (
         SELECT method, amount_cents FROM public.sale_payments WHERE sale_id = v_sale.id
         EXCEPT SELECT r.method, r.amount_cents
         FROM jsonb_populate_recordset(NULL::public.sale_payments, p_payments) r
       ) THEN
      RAISE EXCEPTION 'This was already saved. Check today''s sales.';
    END IF;
    RETURN v_sale.id;
  END IF;

  IF p_booking_id IS NOT NULL THEN
    SELECT * INTO v_booking FROM public.bookings
    WHERE id = p_booking_id AND shop_id = p_shop_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Appointment not found'; END IF;
    IF public.booking_has_open_sale(p_booking_id) THEN
      RAISE EXCEPTION 'This appointment is already checked out.';
    END IF;
    IF v_booking.status NOT IN ('pending', 'confirmed', 'completed')
       OR v_booking.payment_status = 'awaiting_payment' THEN
      RAISE EXCEPTION 'This appointment can''t be checked out.';
    END IF;
    -- Before the sale is saved: after that, the appointment's status can't change.
    IF v_booking.status <> 'completed' THEN
      UPDATE public.bookings SET status = 'completed' WHERE id = p_booking_id;
    END IF;
  END IF;

  INSERT INTO public.sales (
    shop_id, booking_id, kind, request_id, shop_date, subtotal_cents, discount_cents,
    cash_discount_cents, tax_cents, tax_rate_thousandths, tip_cents, tip_provider_id,
    tip_provider_name, total_cents, deposit_cents, due_cents
  )
  SELECT p_shop_id, p_booking_id, 'sale', p_request_id, v_today, r.subtotal_cents, r.discount_cents,
    r.cash_discount_cents, r.tax_cents, r.tax_rate_thousandths, r.tip_cents, r.tip_provider_id,
    r.tip_provider_name, r.total_cents, r.deposit_cents, r.due_cents
  FROM jsonb_populate_record(NULL::public.sales, p_sale) r
  RETURNING * INTO v_sale;

  -- A payment or refund since the ticket was opened changes what's still to pay.
  IF v_sale.deposit_cents <> COALESCE(v_booking.amount_paid_cents - v_booking.refunded_cents, 0) THEN
    RAISE EXCEPTION 'This appointment just changed. Refresh and try again.';
  END IF;

  INSERT INTO public.sale_items (
    sale_id, position, kind, name, provider_id, provider_name, unit_price_cents, quantity,
    discount_cents, tax_cents, total_cents
  )
  SELECT v_sale.id, t.n, r.kind, r.name, r.provider_id, r.provider_name, r.unit_price_cents,
    r.quantity, r.discount_cents, r.tax_cents, r.total_cents
  FROM jsonb_array_elements(p_items) WITH ORDINALITY t(item, n),
    LATERAL jsonb_populate_record(NULL::public.sale_items, t.item) r;

  INSERT INTO public.sale_payments (sale_id, method, amount_cents)
  SELECT v_sale.id, r.method, r.amount_cents
  FROM jsonb_populate_recordset(NULL::public.sale_payments, p_payments) r;

  PERFORM public.require_sale_adds_up(v_sale.id);
  RETURN v_sale.id;
END;
$$;

-- Undoes a whole sale made today, before the day is closed.
CREATE OR REPLACE FUNCTION public.void_sale(p_shop_id uuid, p_request_id uuid, p_sale_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := public.lock_shop_today(p_shop_id);
  v_done uuid;
  s public.sales;
BEGIN
  SELECT id INTO v_done FROM public.sales WHERE shop_id = p_shop_id AND request_id = p_request_id;
  IF FOUND THEN RETURN v_done; END IF;

  SELECT * INTO s FROM public.sales WHERE id = p_sale_id AND shop_id = p_shop_id AND kind = 'sale';
  IF NOT FOUND THEN RAISE EXCEPTION 'Sale not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.sales WHERE corrects_sale_id = s.id) THEN
    RAISE EXCEPTION 'This sale was already voided or refunded.';
  END IF;
  IF s.shop_date <> v_today OR EXISTS (
    SELECT 1 FROM public.day_closings WHERE shop_id = p_shop_id AND shop_date = s.shop_date
  ) THEN
    RAISE EXCEPTION 'That day is over or closed. Refund the sale instead.';
  END IF;

  INSERT INTO public.sales (
    shop_id, booking_id, kind, corrects_sale_id, request_id, shop_date, subtotal_cents,
    discount_cents, cash_discount_cents, tax_cents, tax_rate_thousandths, tip_cents,
    tip_provider_id, tip_provider_name, total_cents, deposit_cents, due_cents
  ) VALUES (
    s.shop_id, s.booking_id, 'void', s.id, p_request_id, v_today, -s.subtotal_cents,
    -s.discount_cents, -s.cash_discount_cents, -s.tax_cents, s.tax_rate_thousandths, -s.tip_cents,
    s.tip_provider_id, s.tip_provider_name, -s.total_cents, -s.deposit_cents, -s.due_cents
  ) RETURNING id INTO v_done;
  PERFORM public.give_back_items(v_done, s.id, NULL);
  INSERT INTO public.sale_payments (sale_id, method, amount_cents)
  SELECT v_done, method, -amount_cents FROM public.sale_payments WHERE sale_id = s.id;
  PERFORM public.require_sale_adds_up(v_done);

  -- Back to confirmed, so it can be checked out again or cancelled. If its time has since
  -- been taken, it stays completed, which can be too.
  BEGIN
    UPDATE public.bookings SET status = 'confirmed' WHERE id = s.booking_id AND status = 'completed';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT IN ('No providers are free at that time',
                       'That time slot is already booked for this provider') THEN
      RAISE;
    END IF;
  END;
  RETURN v_done;
END;
$$;

-- Copies lines of a sale onto its void or refund, with the amounts turned round.
CREATE OR REPLACE FUNCTION public.give_back_items(p_entry_id uuid, p_sale_id uuid, p_item_ids uuid[])
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.sale_items (
    sale_id, corrects_item_id, position, kind, name, provider_id, provider_name,
    unit_price_cents, quantity, discount_cents, tax_cents, total_cents
  )
  SELECT p_entry_id, i.id, i.position, i.kind, i.name, i.provider_id, i.provider_name,
    i.unit_price_cents, -i.quantity, -i.discount_cents, -i.tax_cents, -i.total_cents
  FROM public.sale_items i
  WHERE i.sale_id = p_sale_id AND (p_item_ids IS NULL OR i.id = ANY (p_item_ids));
$$;

-- Gives back chosen lines and some or all of the tip, today. A line includes any online
-- deposit in it, which the shop hands back itself. It can't go back twice: each line is
-- refunded once, and the appointment can't be cancelled while it's checked out.
CREATE OR REPLACE FUNCTION public.refund_sale(
  p_shop_id uuid, p_request_id uuid, p_sale_id uuid,
  p_item_ids uuid[], p_tip_cents integer, p_method text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := public.lock_shop_today(p_shop_id);
  v_done uuid;
  s public.sales;
  v_before record;
  v_lines record;
  v_total integer;
BEGIN
  SELECT * INTO s FROM public.sales WHERE shop_id = p_shop_id AND request_id = p_request_id;
  IF FOUND THEN
    IF s.tip_cents <> -p_tip_cents OR
       NOT EXISTS (SELECT 1 FROM public.sale_payments WHERE sale_id = s.id AND method = p_method) OR
       (SELECT array_agg(corrects_item_id ORDER BY corrects_item_id)
        FROM public.sale_items WHERE sale_id = s.id)
       IS DISTINCT FROM (SELECT array_agg(id ORDER BY id) FROM unnest(p_item_ids) id) THEN
      RAISE EXCEPTION 'This was already saved. Check today''s sales.';
    END IF;
    RETURN s.id;
  END IF;

  SELECT * INTO s FROM public.sales WHERE id = p_sale_id AND shop_id = p_shop_id AND kind = 'sale';
  IF NOT FOUND THEN RAISE EXCEPTION 'Sale not found'; END IF;
  SELECT COALESCE(bool_or(kind = 'void'), false) AS voided,
    COALESCE(-sum(tip_cents), 0) AS tip
  INTO v_before FROM public.sales WHERE corrects_sale_id = s.id;
  IF v_before.voided OR EXISTS (
    SELECT 1 FROM public.sale_items WHERE corrects_item_id = ANY (p_item_ids)
  ) THEN
    RAISE EXCEPTION 'This sale was already voided or refunded.';
  END IF;

  SELECT count(*) AS n, COALESCE(sum(unit_price_cents * quantity), 0) AS subtotal,
    COALESCE(sum(discount_cents), 0) AS discount, COALESCE(sum(tax_cents), 0) AS tax
  INTO v_lines FROM public.sale_items WHERE sale_id = s.id AND id = ANY (p_item_ids);
  IF v_lines.n <> cardinality(p_item_ids) THEN RAISE EXCEPTION 'Sale not found'; END IF;

  v_total := v_lines.subtotal - v_lines.discount + v_lines.tax + p_tip_cents;
  IF p_tip_cents < 0 OR v_total <= 0 THEN RAISE EXCEPTION 'Choose something to refund.'; END IF;
  IF p_tip_cents > s.tip_cents - v_before.tip THEN
    RAISE EXCEPTION 'That''s more than is left to refund.';
  END IF;

  INSERT INTO public.sales (
    shop_id, booking_id, kind, corrects_sale_id, request_id, shop_date, subtotal_cents,
    discount_cents, cash_discount_cents, tax_cents, tax_rate_thousandths, tip_cents,
    tip_provider_id, tip_provider_name, total_cents, deposit_cents, due_cents
  ) VALUES (
    s.shop_id, s.booking_id, 'refund', s.id, p_request_id, v_today, -v_lines.subtotal,
    -v_lines.discount, 0, -v_lines.tax, s.tax_rate_thousandths, -p_tip_cents,
    s.tip_provider_id, s.tip_provider_name, -v_total, 0, -v_total
  ) RETURNING id INTO v_done;
  PERFORM public.give_back_items(v_done, s.id, p_item_ids);
  INSERT INTO public.sale_payments (sale_id, method, amount_cents)
  VALUES (v_done, p_method, -v_total);
  PERFORM public.require_sale_adds_up(v_done);
  RETURN v_done;
END;
$$;

-- Saves a count of the drawer beside the cash the day's entries say was taken.
CREATE OR REPLACE FUNCTION public.close_day(
  p_shop_id uuid, p_shop_date date, p_counted_cash_cents integer, p_note text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := public.lock_shop_today(p_shop_id);
  v_id uuid;
BEGIN
  IF p_shop_date > v_today THEN RAISE EXCEPTION 'That day hasn''t happened yet.'; END IF;
  INSERT INTO public.day_closings (shop_id, shop_date, expected_cash_cents, counted_cash_cents, note)
  SELECT p_shop_id, p_shop_date, COALESCE(sum(p.amount_cents), 0), p_counted_cash_cents, p_note
  FROM public.sale_payments p JOIN public.sales s ON s.id = p.sale_id
  WHERE s.shop_id = p_shop_id AND s.shop_date = p_shop_date AND p.method = 'cash'
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- Supabase lets signed-in users call new functions by default. Only the server may.
REVOKE ALL ON FUNCTION
  public.booking_has_open_sale(uuid), public.keep_checked_out_booking(),
  public.lock_shop_today(uuid), public.require_sale_adds_up(uuid),
  public.give_back_items(uuid, uuid, uuid[]),
  public.record_sale(uuid, uuid, jsonb, jsonb, jsonb, uuid),
  public.void_sale(uuid, uuid, uuid),
  public.refund_sale(uuid, uuid, uuid, uuid[], integer, text),
  public.close_day(uuid, date, integer, text)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION
  public.record_sale(uuid, uuid, jsonb, jsonb, jsonb, uuid),
  public.void_sale(uuid, uuid, uuid),
  public.refund_sale(uuid, uuid, uuid, uuid[], integer, text),
  public.close_day(uuid, date, integer, text)
TO service_role;
