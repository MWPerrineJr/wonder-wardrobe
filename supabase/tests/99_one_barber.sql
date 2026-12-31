-- One barber per shop (spec R7): an owner can write to providers directly, so the database
-- is what refuses a second one taking bookings.
DO $$
DECLARE
  shop uuid := tests.uid('shop_a');
  extra uuid;
  saved uuid;
BEGIN
  PERFORM tests.as_user(tests.uid('owner_a'));
  SET LOCAL ROLE authenticated;
  PERFORM tests.throws(
    format($sql$INSERT INTO public.providers (shop_id, display_name) VALUES (%L, 'Second')$sql$, shop),
    '%providers_one_active_per_shop%'
  );
  -- Someone who no longer takes bookings can stay on the shop's records.
  INSERT INTO public.providers (shop_id, display_name, is_active)
  VALUES (shop, 'Former', false) RETURNING id INTO extra;
  PERFORM tests.throws(
    format($sql$UPDATE public.providers SET is_active = true WHERE id = %L$sql$, extra),
    '%providers_one_active_per_shop%'
  );
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  -- The server's own access is refused too.
  PERFORM tests.throws(
    format($sql$INSERT INTO public.providers (shop_id, display_name) VALUES (%L, 'Third')$sql$, shop),
    '%providers_one_active_per_shop%'
  );

  -- An older booking saved without a barber still takes up the barber's time.
  INSERT INTO public.bookings (shop_id, service_id, customer_id, starts_at, ends_at, price_cents,
    status, payment_status)
  VALUES (shop, tests.uid('service_a'), tests.uid('customer_a'), '2031-03-01 15:00:00+00',
    '2031-03-01 16:00:00+00', 5000, 'confirmed', 'not_required') RETURNING id INTO saved;
  PERFORM tests.throws(
    format(
      $sql$INSERT INTO public.bookings (shop_id, provider_id, service_id, customer_id, starts_at,
        ends_at, price_cents, status, payment_status)
      VALUES (%L, %L, %L, %L, '2031-03-01 15:30:00+00', '2031-03-01 16:30:00+00', 5000,
        'confirmed', 'not_required')$sql$,
      shop, tests.uid('chair_a'), tests.uid('service_a'), tests.uid('customer_b')
    ),
    '%free at that time%'
  );

  DELETE FROM public.bookings WHERE id = saved;
  DELETE FROM public.providers WHERE id = extra;
END;
$$;
