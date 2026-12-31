-- Pay by phone, and the shop's own payment links. Money that arrives becomes one sale or is owed
-- back; a refund is recorded here first, so one that Stripe hasn't taken yet is never forgotten.

-- 1. New ways a sale can be paid.
ALTER TABLE public.sale_payments DROP CONSTRAINT IF EXISTS sale_payments_method_check;
ALTER TABLE public.sale_payments ADD CONSTRAINT sale_payments_method_check CHECK (
  method IN ('cash', 'own_card', 'other', 'phone', 'cash_app', 'venmo', 'paypal', 'square'));

-- 2. The shop's own links. The server checks each one's website before saving it.
CREATE TABLE IF NOT EXISTS public.shop_payment_links (
  shop_id uuid PRIMARY KEY REFERENCES public.shops(id) ON DELETE CASCADE,
  cash_app_url text CHECK (cash_app_url LIKE 'https://%' AND length(cash_app_url) <= 300),
  venmo_url text CHECK (venmo_url LIKE 'https://%' AND length(venmo_url) <= 300),
  paypal_url text CHECK (paypal_url LIKE 'https://%' AND length(paypal_url) <= 300),
  square_url text CHECK (square_url LIKE 'https://%' AND length(square_url) <= 300),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. One row per QR code shown. The ticket is saved with it, so what the client pays for can't
--    change while they pay.
CREATE TABLE IF NOT EXISTS public.phone_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  -- The ticket's own id, which its sale gets too.
  request_id uuid NOT NULL,
  -- The secret part of the client's address.
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  -- The company that takes the money, and its own ids for the page and the payment.
  processor text NOT NULL CHECK (processor IN ('stripe')),
  processor_checkout_id text UNIQUE,
  processor_payment_id text UNIQUE,
  environment text NOT NULL CHECK (environment IN ('sandbox', 'live')),
  -- refund_due and refunded are for money that never became a sale. One that did stays paid, and
  -- what is given back later, in parts or in full, is in phone_refunds.
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'paid', 'cancelled', 'refund_due', 'refunded')),
  -- Without the tip, which the client chooses.
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  tip_cents integer NOT NULL DEFAULT 0 CHECK (tip_cents BETWEEN 0 AND 1000000),
  processing_fee_cents integer NOT NULL DEFAULT 0 CHECK (processing_fee_cents >= 0),
  sale jsonb NOT NULL,
  items jsonb NOT NULL,
  sale_id uuid UNIQUE REFERENCES public.sales(id) ON DELETE CASCADE,
  -- Why the money couldn't become a sale.
  refund_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  paid_at timestamptz,
  refunded_at timestamptz,
  CONSTRAINT phone_payments_matches_ticket CHECK (
    ((sale ->> 'due_cents')::integer = amount_cents AND (sale ->> 'tip_cents')::integer = 0) IS TRUE),
  CONSTRAINT phone_payments_paid_has_sale CHECK ((status = 'paid') = (sale_id IS NOT NULL)),
  CONSTRAINT phone_payments_money_is_known CHECK (
    (status IN ('paid', 'refund_due', 'refunded'))
      = (processor_payment_id IS NOT NULL AND paid_at IS NOT NULL)),
  CONSTRAINT phone_payments_refund_dated CHECK ((status = 'refunded') = (refunded_at IS NOT NULL))
);
-- One wait at a time for an appointment, and for a ticket. A cancelled one can be started again.
CREATE UNIQUE INDEX IF NOT EXISTS phone_payments_one_wait
  ON public.phone_payments (booking_id) WHERE status = 'waiting';
CREATE UNIQUE INDEX IF NOT EXISTS phone_payments_one_per_ticket
  ON public.phone_payments (shop_id, request_id) WHERE status IN ('waiting', 'paid');
CREATE INDEX IF NOT EXISTS phone_payments_shop_idx ON public.phone_payments (shop_id, paid_at);
CREATE INDEX IF NOT EXISTS phone_payments_booking_idx ON public.phone_payments (booking_id);

-- 4. Money owed back for a void or refund of a phone sale. sent_at is empty until the company
--    has accepted the refund.
CREATE TABLE IF NOT EXISTS public.phone_refunds (
  -- The void or refund it belongs to.
  sale_id uuid PRIMARY KEY REFERENCES public.sales(id) ON DELETE CASCADE,
  phone_payment_id uuid NOT NULL REFERENCES public.phone_payments(id) ON DELETE CASCADE,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  processor_refund_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX IF NOT EXISTS phone_refunds_payment_idx ON public.phone_refunds (phone_payment_id);

-- 5. Who may do what. A phone payment's row holds its secret token, so only the server reads it,
--    and the server can't mark one paid: only the function below can.
ALTER TABLE public.shop_payment_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phone_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phone_refunds ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.shop_payment_links, public.phone_payments, public.phone_refunds
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.shop_payment_links TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shop_payment_links TO service_role;
GRANT SELECT ON public.phone_payments, public.phone_refunds TO service_role;
GRANT INSERT (shop_id, booking_id, request_id, processor, environment, amount_cents, sale, items, expires_at)
  ON public.phone_payments TO service_role;
GRANT UPDATE (status, tip_cents, processing_fee_cents, processor_checkout_id, expires_at, refunded_at)
  ON public.phone_payments TO service_role;
GRANT UPDATE (processor_refund_id, sent_at) ON public.phone_refunds TO service_role;

DROP POLICY IF EXISTS "Owners can view their shop's payment links" ON public.shop_payment_links;
CREATE POLICY "Owners can view their shop's payment links" ON public.shop_payment_links
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.shops s
          WHERE s.id = shop_payment_links.shop_id AND s.owner_id = (SELECT auth.uid()))
);

-- 6. The only way a phone payment becomes paid. Safe to call again for the same payment, from the
--    webhook and the owner's screen at once: the second waits, then gets the first one's answer.
CREATE OR REPLACE FUNCTION public.settle_phone_payment(
  p_id uuid, p_checkout_id text, p_payment_id text, p_paid_cents integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  p public.phone_payments;
  v_sale_id uuid;
  v_reason text;
BEGIN
  SELECT * INTO p FROM public.phone_payments WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Phone payment not found'; END IF;
  IF p_payment_id IS NULL
     OR p.processor_checkout_id IS DISTINCT FROM p_checkout_id
     OR p_paid_cents IS DISTINCT FROM p.amount_cents + p.tip_cents
     OR COALESCE(p.processor_payment_id, p_payment_id) <> p_payment_id THEN
    RAISE EXCEPTION 'The payment doesn''t match what was asked for.';
  END IF;
  IF p.processor_payment_id IS NOT NULL THEN RETURN p.status; END IF;

  IF p.status = 'cancelled' THEN
    v_reason := 'The payment was cancelled.';
  ELSE
    BEGIN
      v_sale_id := public.record_sale(
        p.shop_id, p.request_id,
        p.sale || jsonb_build_object(
          'tip_cents', p.tip_cents,
          'total_cents', (p.sale ->> 'total_cents')::integer + p.tip_cents,
          'due_cents', p_paid_cents),
        p.items,
        jsonb_build_array(jsonb_build_object('method', 'phone', 'amount_cents', p_paid_cents)),
        p.booking_id);
    -- A rule refused the sale, and would again: the client gets the money back. Anything else,
    -- such as a lost connection, stops here and is tried again.
    EXCEPTION WHEN raise_exception OR check_violation OR foreign_key_violation THEN
      v_reason := SQLERRM;
    END;
  END IF;

  UPDATE public.phone_payments SET
    status = CASE WHEN v_sale_id IS NULL THEN 'refund_due' ELSE 'paid' END,
    sale_id = v_sale_id,
    refund_reason = v_reason,
    processor_payment_id = p_payment_id,
    paid_at = now()
  WHERE id = p.id
  RETURNING status INTO p.status;
  RETURN p.status;
END;
$$;

-- 7. Whatever gives phone money back, the amount is owed from that moment.
CREATE OR REPLACE FUNCTION public.owe_phone_refund()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.phone_refunds (sale_id, phone_payment_id, amount_cents)
  SELECT entry.id, paid.id, -NEW.amount_cents
  FROM public.sales entry JOIN public.phone_payments paid ON paid.sale_id = entry.corrects_sale_id
  WHERE entry.id = NEW.sale_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'This sale wasn''t paid by phone.'; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sale_payments_owe_phone_refund ON public.sale_payments;
CREATE TRIGGER sale_payments_owe_phone_refund
AFTER INSERT ON public.sale_payments
FOR EACH ROW WHEN (NEW.method = 'phone' AND NEW.amount_cents < 0)
EXECUTE FUNCTION public.owe_phone_refund();

-- 8. As in 0021_sales, except that a refund by phone gives back at most what was paid by phone.
--    The rest, such as an online deposit, the shop hands back itself.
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
  v_by_phone integer := 0;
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
  IF p_method = 'phone' THEN
    SELECT least(v_total, p.amount_cents + p.tip_cents - COALESCE(
      (SELECT sum(r.amount_cents) FROM public.phone_refunds r WHERE r.phone_payment_id = p.id), 0))
    INTO v_by_phone FROM public.phone_payments p WHERE p.sale_id = s.id;
    IF COALESCE(v_by_phone, 0) <= 0 THEN
      RAISE EXCEPTION 'Nothing paid by phone is left to refund. Choose another way.';
    END IF;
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
  SELECT v_done, back.method, -back.amount
  FROM (VALUES
    (p_method, CASE p_method WHEN 'phone' THEN v_by_phone ELSE v_total END),
    ('other', CASE p_method WHEN 'phone' THEN v_total - v_by_phone ELSE 0 END)
  ) back (method, amount)
  WHERE back.amount > 0;
  PERFORM public.require_sale_adds_up(v_done);
  RETURN v_done;
END;
$$;

-- Supabase lets signed-in users call new functions by default. Only the server may.
REVOKE ALL ON FUNCTION
  public.settle_phone_payment(uuid, text, text, integer), public.owe_phone_refund(),
  public.refund_sale(uuid, uuid, uuid, uuid[], integer, text)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION
  public.settle_phone_payment(uuid, text, text, integer),
  public.refund_sale(uuid, uuid, uuid, uuid[], integer, text)
TO service_role;
