-- Shop lifecycle regressions (drizzle migration 0008_shop_lifecycle).
-- Skips with a notice when the drizzle migrations have not been applied.
DO $$
DECLARE
  owner uuid := tests.uid('owner_b');
  lapsed uuid;
  never_started uuid;
  candidate record;
BEGIN
  IF to_regproc('public.shop_lifecycle_candidates') IS NULL THEN
    RAISE NOTICE 'skipping 50_shop_lifecycle: drizzle migrations are not applied';
    RETURN;
  END IF;

  -- Act as the server (no JWT), whatever an earlier file left in this transaction.
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (owner, 'regression-lapsed', 'Regression Lapsed') RETURNING id INTO lapsed;
  INSERT INTO public.subscriptions (shop_id, stripe_customer_id, environment, status, current_period_end)
  VALUES (lapsed, 'cus_regression_lapsed', 'live', 'canceled', now() - interval '1 day');

  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (owner, 'regression-never-started', 'Regression Never Started')
  RETURNING id INTO never_started;

  -- A shop whose plan lapsed is a candidate; one that never had a plan is not.
  SELECT * INTO candidate FROM public.shop_lifecycle_candidates() c WHERE c.shop_id = lapsed;
  PERFORM tests.assert(candidate.shop_id IS NOT NULL, 'a lapsed shop is a lifecycle candidate');
  PERFORM tests.assert(NOT candidate.is_live, 'a lapsed shop is reported offline');
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.shop_lifecycle_candidates() c WHERE c.shop_id = never_started),
    'a shop that never had a plan is left alone'
  );

  -- Once marked offline it stays a candidate even after renewing, so the job can restore it.
  UPDATE public.shops SET offline_since = now() WHERE id = lapsed;
  UPDATE public.subscriptions SET status = 'active', current_period_end = now() + interval '30 days'
  WHERE shop_id = lapsed;
  SELECT * INTO candidate FROM public.shop_lifecycle_candidates() c WHERE c.shop_id = lapsed;
  PERFORM tests.assert(candidate.is_live AND candidate.offline_since IS NOT NULL,
    'a renewed shop is reported live with its offline marker, for restoring');

  -- Owners cannot clear the offline marker to postpone deletion.
  PERFORM tests.as_user(owner);
  SET LOCAL ROLE authenticated;
  UPDATE public.shops SET offline_since = NULL WHERE id = lapsed;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM tests.assert(
    (SELECT offline_since FROM public.shops WHERE id = lapsed) IS NOT NULL,
    'owners cannot clear offline_since'
  );

  -- Customers and owners cannot call the candidates function.
  PERFORM tests.assert(
    NOT has_function_privilege('authenticated', 'public.shop_lifecycle_candidates()', 'EXECUTE'),
    'shop_lifecycle_candidates is service-role only'
  );

  DELETE FROM public.shops WHERE id IN (lapsed, never_started);
END $$;
