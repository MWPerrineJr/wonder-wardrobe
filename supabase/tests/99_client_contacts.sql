-- Which clients an owner contacted (drizzle migration 0027_client_contacts): only the server
-- writes it, only the owner reads it, and one booking has at most one record per day.
DO $$
DECLARE
  shop uuid := tests.uid('shop_a');
  visit uuid;
  doomed uuid;
  doomed_service uuid;
  doomed_visit uuid;
  who uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);

  INSERT INTO public.bookings (
    shop_id, provider_id, service_id, customer_id, starts_at, ends_at, price_cents, status, payment_status
  ) VALUES (
    shop, tests.uid('chair_a'), tests.uid('service_a'), tests.uid('customer_a'),
    '2025-05-01 15:00:00+00', '2025-05-01 16:00:00+00', 5000, 'completed', 'not_required'
  ) RETURNING id INTO visit;

  -- The server can add and remove a record, and the database refuses a second one for the day.
  SET LOCAL ROLE service_role;
  INSERT INTO public.client_contacts (shop_id, booking_id, contacted_on) VALUES (shop, visit, '2026-01-05');
  INSERT INTO public.client_contacts (shop_id, booking_id, contacted_on) VALUES (shop, visit, '2026-01-06');
  RESET ROLE;
  PERFORM tests.throws(format(
    'INSERT INTO public.client_contacts (shop_id, booking_id, contacted_on) VALUES (%L, %L, ''2026-01-05'')',
    shop, visit), '%duplicate key%');
  -- Whoever writes it, a record can't put one shop's booking under another shop.
  PERFORM tests.throws(format(
    'INSERT INTO public.client_contacts (shop_id, booking_id, contacted_on) VALUES (%L, %L, ''2026-01-08'')',
    tests.uid('shop_b'), visit), '%foreign key constraint%');
  SET LOCAL ROLE service_role;
  DELETE FROM public.client_contacts WHERE booking_id = visit AND contacted_on = '2026-01-06';
  RESET ROLE;
  PERFORM tests.assert(
    (SELECT count(*) = 1 FROM public.client_contacts WHERE booking_id = visit),
    'one record is left after one is removed');

  -- Who can see and write.
  PERFORM tests.as_user(tests.uid('owner_a'));
  SET LOCAL ROLE authenticated;
  PERFORM tests.assert((SELECT count(*) = 1 FROM public.client_contacts), 'an owner sees their contacts');
  PERFORM tests.throws(format(
    'INSERT INTO public.client_contacts (shop_id, booking_id, contacted_on) VALUES (%L, %L, ''2026-01-07'')',
    shop, visit), '%permission denied%');
  PERFORM tests.throws('UPDATE public.client_contacts SET contacted_on = ''2026-01-07''', '%permission denied%');
  PERFORM tests.throws('DELETE FROM public.client_contacts', '%permission denied%');
  RESET ROLE;

  FOREACH who IN ARRAY ARRAY[tests.uid('owner_b'), tests.uid('provider_user'), tests.uid('customer_a')] LOOP
    PERFORM tests.as_user(who);
    SET LOCAL ROLE authenticated;
    PERFORM tests.assert(
      (SELECT count(*) = 0 FROM public.client_contacts),
      'another owner, a provider and the client see no contacts');
    RESET ROLE;
  END LOOP;
  SET LOCAL ROLE anon;
  PERFORM tests.throws('SELECT 1 FROM public.client_contacts', '%permission denied%');
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);

  -- Its contacts go when a shop does.
  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (tests.uid('owner_c'), 'contacts-doomed', 'Contacts Doomed') RETURNING id INTO doomed;
  INSERT INTO public.comp_grants (shop_id) VALUES (doomed);
  INSERT INTO public.services (shop_id, name, duration_minutes, price_cents)
  VALUES (doomed, 'Cut', 30, 3000) RETURNING id INTO doomed_service;
  INSERT INTO public.providers (shop_id, display_name) VALUES (doomed, 'Chair');
  INSERT INTO public.bookings (
    shop_id, service_id, customer_id, starts_at, ends_at, price_cents, status, payment_status
  ) VALUES (
    doomed, doomed_service, tests.uid('customer_a'),
    '2025-05-02 15:00:00+00', '2025-05-02 15:30:00+00', 3000, 'completed', 'not_required'
  ) RETURNING id INTO doomed_visit;
  INSERT INTO public.client_contacts (shop_id, booking_id, contacted_on)
  VALUES (doomed, doomed_visit, '2026-01-05');
  DELETE FROM public.shops WHERE id = doomed;
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.client_contacts WHERE shop_id = doomed),
    'contacts go when the shop does');

  DELETE FROM public.bookings WHERE id = visit;
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.client_contacts WHERE booking_id = visit),
    'and when their booking does');
END;
$$;
