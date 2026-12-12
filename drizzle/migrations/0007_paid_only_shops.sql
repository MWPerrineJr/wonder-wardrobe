-- Paid-only shops: a shop's public page and booking tool work only during a
-- trial, a paid term, a lifetime comp grant, or (for shops that existed before
-- this change) a 30-day notice window. See /cancellation for the owner-facing rules.

-- 1. Notice window for existing shops. The UPDATE runs only on the run that adds
--    the column, so re-applying this file never extends anyone's free window and
--    shops created later never get one.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'shops' AND column_name = 'free_until'
  ) THEN
    ALTER TABLE public.shops ADD COLUMN free_until timestamptz;
    UPDATE public.shops SET free_until = now() + interval '30 days';
  END IF;
END $$;

ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS plan_notice_sent_at timestamptz;

COMMENT ON COLUMN public.shops.free_until IS
  'Shops that existed before paid-only stay live free until this time. Server-owned.';
COMMENT ON COLUMN public.shops.plan_notice_sent_at IS
  'When the paid-only notice email went to the owner, so it is sent once. Server-owned.';

-- 2. Owners can insert and update their own shop through the Data API, so they
--    must not be able to grant themselves free time. Requests without a JWT are
--    the server (service_role or the SQL console) and are left alone.
CREATE OR REPLACE FUNCTION public.protect_shop_plan_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.free_until := NULL;
    NEW.plan_notice_sent_at := NULL;
  ELSE
    NEW.free_until := OLD.free_until;
    NEW.plan_notice_sent_at := OLD.plan_notice_sent_at;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS shops_protect_plan_columns ON public.shops;
CREATE TRIGGER shops_protect_plan_columns
BEFORE INSERT OR UPDATE ON public.shops
FOR EACH ROW EXECUTE FUNCTION public.protect_shop_plan_columns();

-- 3. Paid access. A failed renewal stays active while Stripe retries, up to 30
--    days past the term end (was 3), matching the Cancellation Policy. The cap
--    stops a subscription Stripe never cancels from staying live unpaid forever.
CREATE OR REPLACE FUNCTION public.shop_has_active_analytics(_shop_id uuid, _env text DEFAULT 'live'::text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.comp_grants g WHERE g.shop_id = _shop_id
  ) OR EXISTS (
    SELECT 1
    FROM public.subscriptions sub
    WHERE sub.shop_id = _shop_id
      AND sub.environment = _env
      AND (
        sub.status IN ('trialing', 'active')
        OR (sub.status = 'past_due'
            AND sub.current_period_end IS NOT NULL
            AND sub.current_period_end > now() - interval '30 days')
        OR (sub.status = 'canceled'
            AND sub.current_period_end IS NOT NULL
            AND sub.current_period_end > now())
      )
  );
$function$;

-- 4. Is the shop's public page and booking tool on? The database cannot tell
--    which payments mode a request comes from, so a test-mode subscription also
--    counts; only people with preview access can create one. Paid features keep
--    calling shop_has_active_analytics with the deployment's mode.
CREATE OR REPLACE FUNCTION public.shop_is_live(_shop_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.shops s WHERE s.id = _shop_id AND s.free_until > now()
  )
  OR public.shop_has_active_analytics(_shop_id, 'live')
  OR public.shop_has_active_analytics(_shop_id, 'sandbox');
$function$;

-- Whether a shop is live is public anyway (its page is either up or not).
REVOKE ALL ON FUNCTION public.shop_is_live(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.shop_is_live(uuid) TO anon, authenticated, service_role;

-- 5. Live shops for public lists. SECURITY INVOKER, so the shops RLS policies
--    still apply; it returns rows so callers can select, order and limit.
CREATE OR REPLACE FUNCTION public.list_live_shops()
RETURNS SETOF public.shops
LANGUAGE sql
STABLE
SET search_path = public
AS $function$
  SELECT * FROM public.shops s WHERE public.shop_is_live(s.id);
$function$;

REVOKE ALL ON FUNCTION public.list_live_shops() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_live_shops() TO anon, authenticated, service_role;

-- 6. No new bookings for a shop that isn't live, whichever path inserts them
--    (website, walk-in sign-in, or a direct Data API call).
CREATE OR REPLACE FUNCTION public.reject_booking_for_offline_shop()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.shop_is_live(NEW.shop_id) THEN
    RAISE EXCEPTION 'This shop isn''t taking bookings right now';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.reject_booking_for_offline_shop() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS bookings_require_live_shop ON public.bookings;
CREATE TRIGGER bookings_require_live_shop
BEFORE INSERT ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.reject_booking_for_offline_shop();

-- 7. State row for the one-time notice job (/api/public/jobs/plan-notices). It is
--    deliberately not scheduled: it runs only when called with the job secret.
INSERT INTO public.ai_job_state (job_name, status)
VALUES ('plan-notices', 'idle')
ON CONFLICT (job_name) DO NOTHING;
