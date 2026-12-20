-- Opening hours and appointments belong to the shop's clock, but only the customer's
-- UTC offset was known, so a customer elsewhere, or booking across a clock change, got
-- the wrong time. Existing shops start on US Central; owners can change it.
--
-- Apply this before publishing the app version that reads shops.timezone.
ALTER TABLE public.shops ADD COLUMN timezone text NOT NULL DEFAULT 'America/Chicago';

-- Owners can write this column through the Data API, and a zone the browser does not
-- know would break every page showing the shop's times. A CHECK cannot look up the list.
CREATE FUNCTION public.validate_shop_time_zone()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- posix/ and right/ are server-only copies of the same zones.
  IF NEW.timezone ~ '^(posix|right)/'
    OR NOT (NEW.timezone = 'UTC' OR NEW.timezone LIKE '%/%')
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names z WHERE z.name = NEW.timezone)
  THEN
    RAISE EXCEPTION 'Unknown time zone';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_shop_time_zone() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER shops_validate_time_zone
BEFORE INSERT OR UPDATE OF timezone ON public.shops
FOR EACH ROW EXECUTE FUNCTION public.validate_shop_time_zone();
