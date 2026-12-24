-- The processing fee (spec R29). It comes out of the shop's payout, so the app takes no
-- online payment for a shop until its owner has accepted it. Each acceptance is a new row
-- with the rate agreed to; only the server writes them.

CREATE TABLE IF NOT EXISTS public.processing_fee_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  rate_basis_points integer NOT NULL CHECK (rate_basis_points >= 0),
  fixed_cents integer NOT NULL CHECK (fixed_cents >= 0)
);

CREATE INDEX IF NOT EXISTS processing_fee_acceptances_shop_latest_idx
  ON public.processing_fee_acceptances (shop_id, accepted_at DESC);
CREATE INDEX IF NOT EXISTS processing_fee_acceptances_accepted_by_idx
  ON public.processing_fee_acceptances (accepted_by);

ALTER TABLE public.processing_fee_acceptances ENABLE ROW LEVEL SECURITY;

-- Supabase grants new tables to these roles by default.
REVOKE ALL ON public.processing_fee_acceptances FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.processing_fee_acceptances TO authenticated;
GRANT ALL ON public.processing_fee_acceptances TO service_role;

DROP POLICY IF EXISTS "Owners can view their shop's fee acceptances"
  ON public.processing_fee_acceptances;
CREATE POLICY "Owners can view their shop's fee acceptances"
ON public.processing_fee_acceptances FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.shops s
    WHERE s.id = processing_fee_acceptances.shop_id AND s.owner_id = (SELECT auth.uid())
  )
);

-- The fee on this booking's online payment, set when checkout starts, so it counts only once
-- payment_status says the payment was made. 0 when it was given back. NULL when the payment
-- began before the fee existed, or none was asked for.
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS processing_fee_cents integer
  CHECK (processing_fee_cents >= 0);
