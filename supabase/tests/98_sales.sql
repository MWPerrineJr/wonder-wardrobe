-- Sales are money records: only the server adds them, through functions that check them,
-- and nobody changes one. A void or a refund is a new entry.
CREATE FUNCTION tests.sell(
  p_booking uuid, p_deposit int DEFAULT 0, p_request uuid DEFAULT gen_random_uuid(),
  p_shop uuid DEFAULT tests.uid('shop_a'), p_paid int DEFAULT NULL
) RETURNS uuid LANGUAGE sql AS $$
  -- A $50.00 cut and an $18.00 oil with $1.49 tax, and a $10.00 tip: $79.49.
  SELECT public.record_sale(p_shop, p_request,
    jsonb_build_object('subtotal_cents', 6800, 'discount_cents', 0, 'cash_discount_cents', 0,
      'tax_cents', 149, 'tax_rate_thousandths', 8250, 'tip_cents', 1000,
      'tip_provider_id', tests.uid('chair_a'), 'tip_provider_name', 'Regression Provider',
      'total_cents', 7949, 'deposit_cents', p_deposit, 'due_cents', 7949 - p_deposit),
    jsonb_build_array(
      jsonb_build_object('kind', 'service', 'name', 'Cut', 'provider_id', tests.uid('chair_a'),
        'provider_name', 'Regression Provider', 'unit_price_cents', 5000, 'quantity', 1,
        'discount_cents', 0, 'tax_cents', 0, 'total_cents', 5000),
      jsonb_build_object('kind', 'product', 'name', 'Beard oil', 'unit_price_cents', 1800,
        'quantity', 1, 'discount_cents', 0, 'tax_cents', 149, 'total_cents', 1949)),
    jsonb_build_array(
      jsonb_build_object('method', 'cash', 'amount_cents', 2000),
      jsonb_build_object('method', 'own_card',
        'amount_cents', COALESCE(p_paid, 7949 - p_deposit) - 2000)),
    p_booking);
$$;

CREATE FUNCTION tests.item(p_sale uuid, p_name text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.sale_items WHERE sale_id = p_sale AND name = p_name;
$$;

DO $$
DECLARE
  shop uuid := tests.uid('shop_a');
  visit uuid;
  sale uuid;
  again uuid;
  request uuid := gen_random_uuid();
  leaving uuid;
  seen int;
  zone text;
BEGIN
  leaving := tests.create_user('sales-leaving@example.test');
  INSERT INTO public.bookings (shop_id, service_id, provider_id, customer_id, starts_at, ends_at,
    price_cents, customer_name, status, payment_status, amount_paid_cents, paid_at)
  VALUES (shop, tests.uid('service_a'), tests.uid('chair_a'), leaving, now() + interval '400 days',
    now() + interval '400 days 1 hour', 5000, 'Leaving Client', 'confirmed', 'paid', 1250, now())
  RETURNING id INTO visit;

  -- A deposit the server got wrong, or that changed meanwhile, saves nothing.
  PERFORM tests.throws(format('SELECT tests.sell(%L, 0)', visit), '%just changed%');
  PERFORM tests.throws(format('SELECT tests.sell(%L, 1250, p_paid => 5000)', visit), '%doesn''t add up%');
  PERFORM tests.throws(format('SELECT tests.sell(NULL, p_shop => %L)', tests.uid('shop_b')),
    '%provider does not belong%');
  PERFORM tests.throws(format('SELECT tests.sell(%L, 1250, p_shop => %L)', visit, tests.uid('shop_b')),
    '%Appointment not found%');
  SELECT count(*) INTO seen FROM public.sales;
  PERFORM tests.assert(seen = 0, 'a refused sale leaves nothing behind');

  sale := tests.sell(visit, 1250, request);
  again := tests.sell(visit, 1250, request);
  PERFORM tests.assert(sale = again, 'the same request twice gives the same sale');
  PERFORM tests.throws(format('SELECT tests.sell(%L, 0, %L)', visit, request), '%already saved%');
  PERFORM tests.throws(
    format('SELECT public.record_sale(%L, %L, ''{"total_cents":7949,"due_cents":6699}'', ''[]'',
      ''[{"method":"other","amount_cents":6699}]'', %L)', shop, request, visit), '%already saved%');
  PERFORM tests.throws(format('SELECT tests.sell(%L, 1250)', visit), '%already checked out%');
  PERFORM tests.assert(
    (SELECT status = 'completed' FROM public.bookings WHERE id = visit),
    'checking out completes the appointment');
  PERFORM tests.throws(
    format('UPDATE public.bookings SET status = ''cancelled'' WHERE id = %L', visit),
    '%Void its sale first%');

  -- Who can see and write.
  PERFORM tests.as_user(tests.uid('owner_a'));
  SET LOCAL ROLE authenticated;
  PERFORM tests.assert((SELECT count(*) = 1 FROM public.sales), 'an owner sees their sales');
  PERFORM tests.assert((SELECT count(*) = 2 FROM public.sale_items), 'and their lines');
  PERFORM tests.assert((SELECT count(*) = 2 FROM public.sale_payments), 'and their payments');
  PERFORM tests.throws('UPDATE public.sales SET tip_cents = 0', '%permission denied%');
  PERFORM tests.throws('DELETE FROM public.sales', '%permission denied%');
  PERFORM tests.throws('INSERT INTO public.day_closings (shop_id) VALUES (NULL)', '%permission denied%');
  PERFORM tests.throws(
    format('SELECT public.record_sale(%L, %L, ''{}'', ''[]'', ''[]'')', shop, request),
    '%permission denied%');
  PERFORM tests.throws(format('SELECT public.void_sale(%L, %L, %L)', shop, request, sale), '%permission denied%');
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, %L, %L, ''{}'', 1, ''cash'')', shop, request, sale),
    '%permission denied%');
  PERFORM tests.throws(format('SELECT public.close_day(%L, current_date, 0, NULL)', shop), '%permission denied%');
  RESET ROLE;

  FOREACH leaving IN ARRAY ARRAY[tests.uid('owner_b'), tests.uid('provider_user'), leaving] LOOP
    PERFORM tests.as_user(leaving);
    SET LOCAL ROLE authenticated;
    SELECT (SELECT count(*) FROM public.sales) + (SELECT count(*) FROM public.sale_items)
      + (SELECT count(*) FROM public.sale_payments) INTO seen;
    PERFORM tests.assert(seen = 0, 'another owner, a provider and the client see no sales');
    RESET ROLE;
  END LOOP;
  SET LOCAL ROLE anon;
  PERFORM tests.throws('SELECT 1 FROM public.sales', '%permission denied%');
  RESET ROLE;
  SET LOCAL ROLE service_role;
  PERFORM tests.throws('UPDATE public.sales SET tip_cents = 0', '%permission denied%');
  PERFORM tests.throws('UPDATE public.sale_payments SET amount_cents = 1', '%permission denied%');
  RESET ROLE;
  -- From here on it's the server, which has no signed-in user.
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);

  -- Void: everything nets to nothing and the appointment can be sold or cancelled again.
  PERFORM public.void_sale(shop, gen_random_uuid(), sale);
  PERFORM tests.assert((SELECT sum(due_cents) = 0 AND sum(tip_cents) = 0 FROM public.sales), 'a void undoes the sale');
  PERFORM tests.assert(
    (SELECT status = 'confirmed' FROM public.bookings WHERE id = visit), 'a void reopens the appointment');
  PERFORM tests.throws(
    format('SELECT public.void_sale(%L, gen_random_uuid(), %L)', shop, sale), '%already voided%');
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, gen_random_uuid(), %L, ''{}'', 100, ''cash'')', shop, sale),
    '%already voided%');

  -- The time was taken while the appointment was completed: the void still works.
  sale := tests.sell(visit, 1250);
  INSERT INTO public.bookings (shop_id, service_id, provider_id, starts_at, ends_at, price_cents, status, payment_status)
  SELECT shop_id, service_id, provider_id, starts_at, ends_at, 5000, 'confirmed', 'not_required'
  FROM public.bookings WHERE id = visit RETURNING id INTO again;
  PERFORM public.void_sale(shop, gen_random_uuid(), sale);
  PERFORM tests.assert(
    (SELECT status = 'completed' FROM public.bookings WHERE id = visit), 'a taken time stays completed');
  DELETE FROM public.bookings WHERE id = again;

  -- Refunds: a line once, with any online deposit in it, and a tip up to what was given.
  sale := tests.sell(visit, 1250);
  PERFORM tests.throws(
    format('SELECT public.void_sale(%L, gen_random_uuid(), %L)', tests.uid('shop_b'), sale), '%not found%');
  request := gen_random_uuid();
  again := public.refund_sale(shop, request, sale, ARRAY[tests.item(sale, 'Beard oil')], 400, 'cash');
  PERFORM tests.assert(
    again = public.refund_sale(shop, request, sale, ARRAY[tests.item(sale, 'Beard oil')], 400, 'cash'),
    'the same refund twice gives money back once');
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, %L, %L, ''{}'', 400, ''cash'')', shop, request, sale),
    '%already saved%');
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, %L, %L, ARRAY[%L]::uuid[], 400, ''other'')',
      shop, request, sale, tests.item(sale, 'Beard oil')), '%already saved%');
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, %L, %L, ''{}'', 300, ''cash'')', shop, request, sale),
    '%already saved%');
  PERFORM tests.assert(
    (SELECT due_cents = -2349 FROM public.sales WHERE corrects_sale_id = sale), 'a refund includes the line''s tax');
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, gen_random_uuid(), %L, ARRAY[%L]::uuid[], 0, ''cash'')',
      shop, sale, tests.item(sale, 'Beard oil')), '%already voided or refunded%');
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, gen_random_uuid(), %L, ''{}'', 601, ''cash'')', shop, sale),
    '%more than is left%');
  PERFORM public.refund_sale(shop, gen_random_uuid(), sale, ARRAY[tests.item(sale, 'Cut')], 600, 'other');
  PERFORM tests.assert(
    (SELECT sum(due_cents) = -7949 AND sum(deposit_cents) = 0 FROM public.sales WHERE corrects_sale_id = sale),
    'a sale can be refunded in full, with its deposit');
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, gen_random_uuid(), %L, ''{}'', 1, ''cash'')', shop, sale),
    '%more than is left%');
  PERFORM tests.throws(
    format('UPDATE public.bookings SET status = ''cancelled'' WHERE id = %L', visit),
    '%Void its sale first%');
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, gen_random_uuid(), %L, ''{}'', 0, ''cash'')', shop, sale),
    '%Choose something%');
  PERFORM tests.throws(
    format('SELECT public.void_sale(%L, gen_random_uuid(), %L)', shop, sale), '%already voided or refunded%');

  -- Closing: cash only, sales less refunds, on the shop's date; then no voids.
  sale := tests.sell(NULL);
  PERFORM public.close_day(shop, (SELECT shop_date FROM public.sales WHERE id = sale), 1500, 'short');
  PERFORM tests.assert(
    (SELECT expected_cash_cents = 2000 - 2349 + 2000 FROM public.day_closings), 'the day expects its cash');
  PERFORM tests.throws(
    format('SELECT public.void_sale(%L, gen_random_uuid(), %L)', shop, sale), '%Refund the sale instead%');
  PERFORM tests.throws(
    format('SELECT public.close_day(%L, current_date + 3, 0, NULL)', shop), '%hasn''t happened%');

  -- The day is the shop's own. These two zones are 25 hours apart, so never on one date.
  SELECT timezone INTO zone FROM public.shops WHERE id = shop;
  UPDATE public.shops SET timezone = 'Pacific/Kiritimati' WHERE id = shop;
  sale := tests.sell(NULL);
  UPDATE public.shops SET timezone = 'Pacific/Pago_Pago' WHERE id = shop;
  again := tests.sell(NULL);
  UPDATE public.shops SET timezone = zone WHERE id = shop;
  PERFORM tests.assert(
    (SELECT a.shop_date > b.shop_date FROM public.sales a, public.sales b WHERE a.id = sale AND b.id = again),
    'a sale falls on the shop''s date');

  -- Limits on settings an owner can write directly.
  PERFORM tests.throws(
    format('UPDATE public.shops SET tax_rate_thousandths = -1 WHERE id = %L', shop), '%check constraint%');
  PERFORM tests.throws(
    format('UPDATE public.shops SET cash_discount_basis_points = 2001 WHERE id = %L', shop), '%check constraint%');

  -- Appointments that aren't there to be paid for.
  INSERT INTO public.bookings (shop_id, service_id, starts_at, ends_at, price_cents, status, payment_status)
  VALUES (shop, tests.uid('service_a'), now() + interval '500 days', now() + interval '500 days 1 hour',
    5000, 'cancelled', 'not_required') RETURNING id INTO visit;
  PERFORM tests.throws(format('SELECT tests.sell(%L)', visit), '%can''t be checked out%');
END;
$$;

-- A client who deletes their account leaves the sale, without them; a deleted shop leaves nothing.
DO $$
DECLARE
  client uuid;
  doomed uuid;
BEGIN
  SELECT id INTO client FROM auth.users WHERE email = 'sales-leaving@example.test';
  PERFORM public.anonymize_customer_records(client);
  DELETE FROM auth.users WHERE id = client;
  PERFORM tests.assert((SELECT count(*) > 0 FROM public.sales WHERE booking_id IS NOT NULL), 'the sale stays');

  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (tests.uid('owner_c'), 'sales-doomed', 'Sales Doomed') RETURNING id INTO doomed;
  PERFORM public.record_sale(doomed, gen_random_uuid(),
    '{"subtotal_cents":100,"discount_cents":0,"cash_discount_cents":0,"tax_cents":0,"tax_rate_thousandths":0,"tip_cents":0,"total_cents":100,"deposit_cents":0,"due_cents":100}',
    '[{"kind":"product","name":"Comb","unit_price_cents":100,"quantity":1,"discount_cents":0,"tax_cents":0,"total_cents":100}]',
    '[{"method":"cash","amount_cents":100}]');
  SET LOCAL ROLE service_role;
  DELETE FROM public.sales WHERE shop_id = doomed;
  RESET ROLE;
  PERFORM tests.assert(NOT EXISTS (SELECT 1 FROM public.sales WHERE shop_id = doomed), 'the server can delete a shop''s sales');
  DELETE FROM public.shops WHERE id = doomed;

  DELETE FROM public.sales WHERE shop_id = tests.uid('shop_a');
  DELETE FROM public.day_closings WHERE shop_id = tests.uid('shop_a');
  DELETE FROM public.bookings WHERE shop_id = tests.uid('shop_a') AND starts_at > now() + interval '390 days';
END;
$$;

DROP FUNCTION tests.sell(uuid, int, uuid, uuid, int);
DROP FUNCTION tests.item(uuid, text);
