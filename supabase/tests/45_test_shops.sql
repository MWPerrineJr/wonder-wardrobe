-- Test shops (spec R28, drizzle migration 0017_test_shops): made by test
-- requests on the preview of a live deployment. The server marks them, owners
-- can't change the mark, they never take live money and they're never listed.
-- Skips with a notice when the drizzle migrations have not been applied.
DO $$
DECLARE
  owner uuid := tests.uid('owner_b');
  test_shop uuid;
  real_shop uuid;
  service uuid;
  marked boolean;
BEGIN
  IF to_regproc('public.shop_is_live') IS NULL THEN
    RAISE NOTICE 'skipping 45_test_shops: drizzle migrations are not applied';
    RETURN;
  END IF;

  -- Act as the server (no JWT), whatever an earlier file left in this transaction.
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  -- Shops are real unless the server says otherwise.
  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (owner, 'regression-real-shop', 'Regression Real Shop')
  RETURNING id INTO real_shop;
  EXECUTE 'SELECT is_test FROM public.shops WHERE id = $1' INTO marked USING real_shop;
  PERFORM tests.assert(NOT marked, 'a shop is real by default');

  EXECUTE $sql$INSERT INTO public.shops (owner_id, slug, name, is_test)
    VALUES ($1, 'regression-test-shop', 'Regression Test Shop', true) RETURNING id$sql$
    INTO test_shop USING owner;
  INSERT INTO public.services (shop_id, name, duration_minutes, price_cents)
  VALUES (test_shop, 'Cut', 30, 3000) RETURNING id INTO service;
  INSERT INTO public.providers (shop_id, display_name) VALUES (test_shop, 'Chair');

  -- Owners can't set or clear the mark through the Data API.
  PERFORM tests.as_user(owner);
  SET LOCAL ROLE authenticated;
  EXECUTE 'UPDATE public.shops SET is_test = false WHERE id = $1' USING test_shop;
  EXECUTE 'UPDATE public.shops SET is_test = true WHERE id = $1' USING real_shop;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  EXECUTE 'SELECT is_test FROM public.shops WHERE id = $1' INTO marked USING test_shop;
  PERFORM tests.assert(marked, 'owners cannot turn a test shop into a real one');
  EXECUTE 'SELECT is_test FROM public.shops WHERE id = $1' INTO marked USING real_shop;
  PERFORM tests.assert(NOT marked, 'owners cannot turn a real shop into a test one');

  -- Nor create one: an owner's insert is always a real shop.
  PERFORM tests.as_user(owner);
  SET LOCAL ROLE authenticated;
  EXECUTE $sql$INSERT INTO public.shops (owner_id, slug, name, is_test)
    VALUES ($1, 'regression-owner-made-shop', 'Owner Made Shop', true)$sql$ USING owner;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  EXECUTE 'SELECT is_test FROM public.shops WHERE slug = $1' INTO marked
    USING 'regression-owner-made-shop';
  PERFORM tests.assert(NOT marked, 'owners cannot create a test shop');

  -- A test shop never takes live money: no live subscription, payout account or payment.
  PERFORM tests.throws(
    format(
      $sql$INSERT INTO public.subscriptions (shop_id, stripe_customer_id, environment, status, current_period_end)
           VALUES (%L, 'cus_test_shop_live', 'live', 'active', now() + interval '10 days')$sql$,
      test_shop
    ),
    '%test shop%'
  );
  PERFORM tests.throws(
    format(
      $sql$INSERT INTO public.shop_payout_accounts (shop_id, stripe_account_id, environment)
           VALUES (%L, 'acct_test_shop_live', 'live')$sql$,
      test_shop
    ),
    '%test shop%'
  );

  -- In test mode it works like any shop: a trial makes it live and bookable.
  INSERT INTO public.subscriptions (shop_id, stripe_customer_id, environment, status, current_period_end)
  VALUES (test_shop, 'cus_test_shop', 'sandbox', 'trialing', now() + interval '10 days');
  PERFORM tests.assert(public.shop_is_live(test_shop), 'a test shop on a sandbox trial is live');
  PERFORM tests.throws(
    format(
      $sql$INSERT INTO public.bookings (shop_id, service_id, starts_at, ends_at, price_cents, status,
             payment_status, payment_environment)
           VALUES (%L, %L, '2030-03-02 15:00+00', '2030-03-02 15:30+00', 3000, 'pending',
             'awaiting_payment', 'live')$sql$,
      test_shop, service
    ),
    '%test shop%'
  );
  INSERT INTO public.bookings (shop_id, service_id, starts_at, ends_at, price_cents, status,
    payment_status, payment_environment)
  VALUES (test_shop, service, '2030-03-03 15:00+00', '2030-03-03 15:30+00', 3000, 'pending',
    'awaiting_payment', 'sandbox');

  -- But it is never listed, even while live; a live real shop still is.
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.list_live_shops() l WHERE l.id = test_shop),
    'test shops are never listed'
  );
  INSERT INTO public.subscriptions (shop_id, stripe_customer_id, environment, status, current_period_end)
  VALUES (real_shop, 'cus_real_shop', 'live', 'trialing', now() + interval '10 days');
  PERFORM tests.assert(
    EXISTS (SELECT 1 FROM public.list_live_shops() l WHERE l.id = real_shop),
    'live real shops are still listed'
  );
END $$;
