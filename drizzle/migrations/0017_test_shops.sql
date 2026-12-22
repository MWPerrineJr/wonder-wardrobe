-- Test shops (spec R28). The Lovable preview shares this database with the live
-- site and charges in Stripe test mode, so shops made there are marked as test
-- shops: the server sets the mark, owners can't change it, a test shop never
-- takes live money, and it is never listed. shop_is_live() doesn't change.

-- 1. The mark. Every existing shop is real.
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.shops.is_test IS
  'Made by a test request on the preview of a live deployment (spec R28). Server-owned.';

-- 2. Owners insert and update their own shop through the Data API, so the
--    server-owned columns are reset for them (as in 0008); is_test is new here.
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
    NEW.offline_since := NULL;
    NEW.offline_notice_sent_at := NULL;
    NEW.deletion_reminder_sent_at := NULL;
    NEW.is_test := false;
  ELSE
    NEW.free_until := OLD.free_until;
    NEW.plan_notice_sent_at := OLD.plan_notice_sent_at;
    NEW.offline_since := OLD.offline_since;
    NEW.offline_notice_sent_at := OLD.offline_notice_sent_at;
    NEW.deletion_reminder_sent_at := OLD.deletion_reminder_sent_at;
    NEW.is_test := OLD.is_test;
  END IF;
  RETURN NEW;
END;
$$;

-- 3. A test shop never takes live money. The trigger's argument names the row's
--    mode column: subscriptions and payout accounts use environment, bookings
--    use payment_environment.
CREATE OR REPLACE FUNCTION public.refuse_live_money_for_test_shop()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF to_jsonb(NEW) ->> TG_ARGV[0] = 'live'
     AND EXISTS (SELECT 1 FROM public.shops s WHERE s.id = NEW.shop_id AND s.is_test) THEN
    RAISE EXCEPTION 'A test shop can''t take live payments (%)', TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.refuse_live_money_for_test_shop() FROM PUBLIC;

DROP TRIGGER IF EXISTS subscriptions_refuse_live_for_test_shop ON public.subscriptions;
CREATE TRIGGER subscriptions_refuse_live_for_test_shop
BEFORE INSERT OR UPDATE ON public.subscriptions
FOR EACH ROW EXECUTE FUNCTION public.refuse_live_money_for_test_shop('environment');

DROP TRIGGER IF EXISTS shop_payout_accounts_refuse_live_for_test_shop ON public.shop_payout_accounts;
CREATE TRIGGER shop_payout_accounts_refuse_live_for_test_shop
BEFORE INSERT OR UPDATE ON public.shop_payout_accounts
FOR EACH ROW EXECUTE FUNCTION public.refuse_live_money_for_test_shop('environment');

DROP TRIGGER IF EXISTS bookings_refuse_live_for_test_shop ON public.bookings;
CREATE TRIGGER bookings_refuse_live_for_test_shop
BEFORE INSERT OR UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.refuse_live_money_for_test_shop('payment_environment');

-- 4. Live shops for public lists and the sitemap: never test shops (as in 0007
--    otherwise). SECURITY INVOKER, so the shops RLS policies still apply.
CREATE OR REPLACE FUNCTION public.list_live_shops()
RETURNS SETOF public.shops
LANGUAGE sql
STABLE
SET search_path = public
AS $function$
  SELECT * FROM public.shops s WHERE public.shop_is_live(s.id) AND NOT s.is_test;
$function$;

REVOKE ALL ON FUNCTION public.list_live_shops() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_live_shops() TO anon, authenticated, service_role;
