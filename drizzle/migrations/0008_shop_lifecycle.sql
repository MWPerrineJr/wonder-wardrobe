-- End-of-term handling for paid-only shops (Cancellation Policy, section 5):
-- a lapsed shop goes offline at once, the owner is emailed, reminded 7 days
-- before deletion, and the shop is deleted 30 days after it went offline unless
-- it is live again. The daily shop-lifecycle job does the work; these columns
-- record where each shop is.

ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS offline_since timestamptz,
  ADD COLUMN IF NOT EXISTS offline_notice_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS deletion_reminder_sent_at timestamptz;

COMMENT ON COLUMN public.shops.offline_since IS
  'When the shop-lifecycle job found the shop offline after a lapsed plan; deletion is 30 days later. Server-owned.';

-- Owners must not be able to postpone their own deletion, so these columns join
-- the server-owned set from 0007.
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
  ELSE
    NEW.free_until := OLD.free_until;
    NEW.plan_notice_sent_at := OLD.plan_notice_sent_at;
    NEW.offline_since := OLD.offline_since;
    NEW.offline_notice_sent_at := OLD.offline_notice_sent_at;
    NEW.deletion_reminder_sent_at := OLD.deletion_reminder_sent_at;
  END IF;
  RETURN NEW;
END;
$$;

-- Shops the lifecycle job must look at: already marked offline (to remind,
-- delete or restore), or offline now after having had a plan or a free window.
-- Shops that never started a trial are left alone; they were never live.
CREATE OR REPLACE FUNCTION public.shop_lifecycle_candidates()
RETURNS TABLE (
  shop_id uuid,
  owner_id uuid,
  shop_name text,
  is_live boolean,
  offline_since timestamptz,
  offline_notice_sent_at timestamptz,
  deletion_reminder_sent_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT s.id, s.owner_id, s.name, public.shop_is_live(s.id),
         s.offline_since, s.offline_notice_sent_at, s.deletion_reminder_sent_at
  FROM public.shops s
  WHERE s.offline_since IS NOT NULL
     OR (
       NOT public.shop_is_live(s.id)
       AND (s.free_until IS NOT NULL
            OR EXISTS (SELECT 1 FROM public.subscriptions sub WHERE sub.shop_id = s.id))
     );
$function$;

REVOKE ALL ON FUNCTION public.shop_lifecycle_candidates() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_lifecycle_candidates() TO service_role;

-- Allow the scheduler to call the new job (same body as before plus one name).
CREATE OR REPLACE FUNCTION public.invoke_feedback_job(job_slug text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  app_url text;
  secret text;
  request_id bigint;
BEGIN
  IF job_slug NOT IN ('send-surveys', 'enrich-feedback', 'build-reports', 'booking-maintenance', 'shop-lifecycle') THEN
    RAISE EXCEPTION 'unknown job %', job_slug;
  END IF;

  SELECT s.value INTO app_url
  FROM public.app_runtime_settings s
  WHERE s.key = 'app_url';

  IF app_url IS NULL OR btrim(app_url) = '' THEN
    RAISE EXCEPTION 'app_runtime_settings.app_url is not set';
  END IF;

  SELECT ds.decrypted_secret INTO secret
  FROM vault.decrypted_secrets ds
  WHERE ds.name = 'job_secret'
  LIMIT 1;

  IF secret IS NULL OR btrim(secret) = '' THEN
    RAISE EXCEPTION 'vault secret job_secret is not set';
  END IF;

  SELECT net.http_post(
    url := rtrim(app_url, '/') || '/api/public/jobs/' || job_slug,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || secret
    ),
    body := '{}'::jsonb
  ) INTO request_id;

  RETURN request_id;
END;
$function$;

INSERT INTO public.ai_job_state (job_name, status)
VALUES ('shop-lifecycle', 'idle')
ON CONFLICT (job_name) DO NOTHING;

-- Daily at 08:15 UTC (early morning in the US).
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'shop-lifecycle';
SELECT cron.schedule(
  'shop-lifecycle',
  '15 8 * * *',
  $$SELECT public.invoke_feedback_job('shop-lifecycle')$$
);
