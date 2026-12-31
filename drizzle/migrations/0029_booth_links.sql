-- Booth renters (spec R36): a shop invites someone who rents a chair there and runs their own
-- shop. A row is an invite until it's accepted, and the link between the two shops afterwards.
-- It gives neither owner access to anything of the other's.
CREATE TABLE IF NOT EXISTS public.booth_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  -- Empty until the invite is accepted.
  renter_shop_id uuid REFERENCES public.shops(id) ON DELETE CASCADE,
  -- The secret part of the invite's address.
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  -- Open invites have no renter yet, so a shop can have several.
  UNIQUE (host_shop_id, renter_shop_id),
  CONSTRAINT booth_links_not_itself CHECK (host_shop_id <> renter_shop_id),
  CONSTRAINT booth_links_accepted_whole CHECK ((renter_shop_id IS NULL) = (accepted_at IS NULL))
);
CREATE INDEX IF NOT EXISTS booth_links_renter_idx ON public.booth_links (renter_shop_id);

-- Only the server, because a row holds the token. No policies: everyone else is refused.
ALTER TABLE public.booth_links ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.booth_links FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.booth_links TO service_role;
