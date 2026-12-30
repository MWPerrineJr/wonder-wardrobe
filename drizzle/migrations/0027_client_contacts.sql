-- Clients an owner contacted from the app (spec R11). It points to the client's latest booking
-- and not to the client: no name or phone number is copied, and once an account is deleted its
-- bookings no longer say whose they were, so neither does this. Only the server writes it.
CREATE TABLE IF NOT EXISTS public.client_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  -- The date on the shop's clock.
  contacted_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Two taps at once can't make two records.
  UNIQUE (booking_id, contacted_on)
);
CREATE INDEX IF NOT EXISTS client_contacts_shop_date_idx
  ON public.client_contacts (shop_id, contacted_on);

-- Owners read their own shop's records. Only the server writes.
ALTER TABLE public.client_contacts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.client_contacts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.client_contacts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_contacts TO service_role;

DROP POLICY IF EXISTS "Owners can view their shop's client contacts" ON public.client_contacts;
CREATE POLICY "Owners can view their shop's client contacts" ON public.client_contacts
FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.shops s
          WHERE s.id = client_contacts.shop_id AND s.owner_id = (SELECT auth.uid()))
);
