-- Paid-only shops regressions (drizzle migration 0007_paid_only_shops).
-- Skips with a notice when the drizzle migrations have not been applied.
DO $$
DECLARE
  owner uuid := tests.uid('owner_b');
  shop uuid;
  service uuid;
  live boolean;
BEGIN
  IF to_regproc('public.shop_is_live') IS NULL THEN
    RAISE NOTICE 'skipping 40_paid_only_shops: drizzle migrations are not applied';
    RETURN;
  END IF;

  -- Act as the server (no JWT), whatever an earlier file left in this transaction.
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (owner, 'regression-paid-only', 'Regression Paid Only')
  RETURNING id INTO shop;
  INSERT INTO public.services (shop_id, name, duration_minutes, price_cents)
  VALUES (shop, 'Cut', 30, 3000) RETURNING id INTO service;

  -- A new shop with no trial, subscription or comp grant is offline.
  PERFORM tests.assert(NOT public.shop_is_live(shop), 'a new shop without a plan is offline');
  PERFORM tests.throws(
    format(
      $sql$INSERT INTO public.bookings (shop_id, service_id, starts_at, ends_at, price_cents, status, payment_status)
           VALUES (%L, %L, '2030-03-01 15:00+00', '2030-03-01 15:30+00', 3000, 'pending', 'not_required')$sql$,
      shop, service
    ),
    '%isn''t taking bookings%'
  );
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.list_live_shops() l WHERE l.id = shop),
    'offline shops are not listed'
  );

  -- The notice window keeps an existing shop live; owners cannot set it themselves.
  UPDATE public.shops SET free_until = now() + interval '1 day' WHERE id = shop;
  PERFORM tests.assert(public.shop_is_live(shop), 'a shop inside its free window is live');
  UPDATE public.shops SET free_until = now() - interval '1 minute' WHERE id = shop;
  PERFORM tests.assert(NOT public.shop_is_live(shop), 'an expired free window is offline');

  PERFORM tests.as_user(owner);
  SET LOCAL ROLE authenticated;
  UPDATE public.shops SET free_until = '2099-01-01' WHERE id = shop;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  SELECT public.shop_is_live(shop) INTO live;
  PERFORM tests.assert(NOT live, 'owners cannot extend their own free window');

  -- Trialing is live; a failed renewal stays live 30 days past the term end.
  INSERT INTO public.subscriptions (shop_id, stripe_customer_id, environment, status, current_period_end)
  VALUES (shop, 'cus_regression', 'live', 'trialing', now() + interval '10 days');
  PERFORM tests.assert(public.shop_is_live(shop), 'a trialing shop is live');
  PERFORM tests.assert(
    EXISTS (SELECT 1 FROM public.list_live_shops() l WHERE l.id = shop),
    'live shops are listed'
  );

  UPDATE public.subscriptions SET status = 'past_due', current_period_end = now() - interval '20 days'
  WHERE shop_id = shop;
  PERFORM tests.assert(public.shop_is_live(shop), 'past_due within 30 days stays live');
  UPDATE public.subscriptions SET current_period_end = now() - interval '31 days' WHERE shop_id = shop;
  PERFORM tests.assert(NOT public.shop_is_live(shop), 'past_due beyond 30 days is offline');

  -- Auto-renew off: live until the paid term ends, offline right after.
  UPDATE public.subscriptions SET status = 'canceled', current_period_end = now() + interval '1 hour'
  WHERE shop_id = shop;
  PERFORM tests.assert(public.shop_is_live(shop), 'canceled but still inside the paid term is live');
  UPDATE public.subscriptions SET current_period_end = now() - interval '1 second' WHERE shop_id = shop;
  PERFORM tests.assert(NOT public.shop_is_live(shop), 'canceled after the term ends is offline');

  DELETE FROM public.shops WHERE id = shop;
END $$;
