-- Booth renters' links (drizzle migration 0029_booth_links): an invite from one shop, accepted
-- for another. Only the server touches it, and either shop's deletion removes it.
DO $$
DECLARE
  host uuid := tests.uid('shop_a');
  renter uuid := tests.uid('shop_b');
  doomed uuid;
  invite uuid;
  who uuid;
  accepted integer;
BEGIN
  PERFORM tests.assert(to_regclass('public.booth_links') IS NOT NULL, 'the booth_links table exists');
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);

  -- The server makes an invite, and accepts it once.
  SET LOCAL ROLE service_role;
  INSERT INTO public.booth_links (host_shop_id, expires_at)
  VALUES (host, now() + interval '14 days') RETURNING id INTO invite;
  UPDATE public.booth_links SET renter_shop_id = renter, accepted_at = now()
  WHERE id = invite AND renter_shop_id IS NULL AND expires_at > now();
  GET DIAGNOSTICS accepted = ROW_COUNT;
  RESET ROLE;
  PERFORM tests.assert(accepted = 1, 'the server can accept an open invite');
  PERFORM tests.assert(
    (SELECT token IS NOT NULL FROM public.booth_links WHERE id = invite), 'an invite gets a token');

  -- What the table refuses, whoever writes it.
  PERFORM tests.throws(format(
    'INSERT INTO public.booth_links (host_shop_id, renter_shop_id, accepted_at, expires_at)
     VALUES (%L, %L, now(), now() + interval ''1 day'')', host, host), '%booth_links_not_itself%');
  PERFORM tests.throws(format(
    'INSERT INTO public.booth_links (host_shop_id, renter_shop_id, accepted_at, expires_at)
     VALUES (%L, %L, now(), now() + interval ''1 day'')', host, renter), '%duplicate key%');
  PERFORM tests.throws(format(
    'INSERT INTO public.booth_links (host_shop_id, renter_shop_id, expires_at)
     VALUES (%L, %L, now() + interval ''1 day'')', renter, host), '%booth_links_accepted_whole%');
  PERFORM tests.throws(format(
    'INSERT INTO public.booth_links (host_shop_id, accepted_at, expires_at)
     VALUES (%L, now(), now() + interval ''1 day'')', host), '%booth_links_accepted_whole%');
  PERFORM tests.throws(format(
    'INSERT INTO public.booth_links (host_shop_id, token, expires_at)
     SELECT %L, token, expires_at FROM public.booth_links WHERE id = %L', host, invite),
    '%duplicate key%');

  -- A shop can have several open invites at once.
  INSERT INTO public.booth_links (host_shop_id, expires_at)
  VALUES (host, now() + interval '1 day'), (host, now() + interval '1 day');

  -- Nobody but the server can read or write it, the two owners included: a row holds the token.
  FOREACH who IN ARRAY ARRAY[tests.uid('owner_a'), tests.uid('owner_b'), tests.uid('customer_a')] LOOP
    PERFORM tests.as_user(who);
    SET LOCAL ROLE authenticated;
    PERFORM tests.throws('SELECT 1 FROM public.booth_links', '%permission denied%');
    PERFORM tests.throws(format(
      'INSERT INTO public.booth_links (host_shop_id, expires_at) VALUES (%L, now())', host),
      '%permission denied%');
    PERFORM tests.throws('UPDATE public.booth_links SET expires_at = now()', '%permission denied%');
    PERFORM tests.throws('DELETE FROM public.booth_links', '%permission denied%');
    RESET ROLE;
  END LOOP;
  SET LOCAL ROLE anon;
  PERFORM tests.throws('SELECT 1 FROM public.booth_links', '%permission denied%');
  RESET ROLE;
  PERFORM tests.assert(
    (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.booth_links'::regclass),
    'row security is on');

  -- Being linked shows neither owner the other's records.
  INSERT INTO public.expenses (shop_id, expense_date, category, amount_cents)
  VALUES (host, '2026-01-05', 'rent', 1000), (renter, '2026-01-05', 'rent', 2000);
  PERFORM tests.as_user(tests.uid('owner_a'));
  SET LOCAL ROLE authenticated;
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.expenses WHERE shop_id = renter),
    'the host does not see the renter''s expenses');
  RESET ROLE;
  PERFORM tests.as_user(tests.uid('owner_b'));
  SET LOCAL ROLE authenticated;
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.expenses WHERE shop_id = host),
    'the renter does not see the host''s expenses');
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);

  -- Deleting the renter's shop, then the host's, removes the link and leaves the other shop.
  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (tests.uid('owner_c'), 'booth-doomed-renter', 'Doomed Renter') RETURNING id INTO doomed;
  INSERT INTO public.booth_links (host_shop_id, renter_shop_id, accepted_at, expires_at)
  VALUES (host, doomed, now(), now() + interval '1 day');
  DELETE FROM public.shops WHERE id = doomed;
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.booth_links WHERE renter_shop_id = doomed),
    'the link goes when the renter''s shop does');

  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (tests.uid('owner_c'), 'booth-doomed-host', 'Doomed Host') RETURNING id INTO doomed;
  INSERT INTO public.booth_links (host_shop_id, renter_shop_id, accepted_at, expires_at)
  VALUES (doomed, renter, now(), now() + interval '1 day');
  DELETE FROM public.shops WHERE id = doomed;
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.booth_links WHERE host_shop_id = doomed),
    'the link goes when the host''s shop does');
  PERFORM tests.assert(
    (SELECT count(*) = 2 FROM public.shops WHERE id IN (host, renter)), 'the other shops stay');

  -- The tests after this one count their own rows.
  DELETE FROM public.booth_links WHERE host_shop_id = host;
  DELETE FROM public.expenses WHERE shop_id IN (host, renter) AND expense_date = '2026-01-05';
END;
$$;
