-- Pay by phone (drizzle migration 0031_phone_payments): money that arrives makes one sale or is
-- owed back, a refund of it is never forgotten, and only the server can touch any of it.
CREATE FUNCTION tests.wait_for_phone(
  p_booking uuid DEFAULT NULL, p_checkout text DEFAULT NULL, p_tip int DEFAULT 0,
  p_deposit int DEFAULT 0, p_shop uuid DEFAULT tests.uid('shop_a'),
  p_request uuid DEFAULT gen_random_uuid()
) RETURNS uuid LANGUAGE sql AS $$
  -- A $50.00 cut, less any deposit.
  INSERT INTO public.phone_payments (shop_id, booking_id, request_id, processor, environment,
    amount_cents, tip_cents, processor_checkout_id, expires_at, sale, items)
  VALUES (p_shop, p_booking, p_request, 'stripe', 'sandbox', 5000 - p_deposit, p_tip, p_checkout,
    now() + interval '30 minutes',
    jsonb_build_object('subtotal_cents', 5000, 'discount_cents', 0, 'cash_discount_cents', 0,
      'tax_cents', 0, 'tax_rate_thousandths', 0, 'tip_cents', 0, 'total_cents', 5000,
      'deposit_cents', p_deposit, 'due_cents', 5000 - p_deposit),
    '[{"kind":"service","name":"Cut","unit_price_cents":5000,"quantity":1,"discount_cents":0,"tax_cents":0,"total_cents":5000}]')
  RETURNING id;
$$;

CREATE FUNCTION tests.visit(p_days int, p_paid int DEFAULT 0) RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.bookings (shop_id, service_id, provider_id, starts_at, ends_at, price_cents,
    status, payment_status, amount_paid_cents, paid_at)
  VALUES (tests.uid('shop_a'), tests.uid('service_a'), tests.uid('chair_a'),
    now() + make_interval(days => p_days), now() + make_interval(days => p_days, hours => 1), 5000,
    'confirmed', CASE WHEN p_paid > 0 THEN 'paid' ELSE 'not_required' END, p_paid,
    CASE WHEN p_paid > 0 THEN now() END)
  RETURNING id;
$$;

CREATE FUNCTION tests.sell_for_cash(p_booking uuid DEFAULT NULL) RETURNS uuid LANGUAGE sql AS $$
  SELECT public.record_sale(tests.uid('shop_a'), gen_random_uuid(),
    '{"subtotal_cents":5000,"discount_cents":0,"cash_discount_cents":0,"tax_cents":0,"tax_rate_thousandths":0,"tip_cents":500,"total_cents":5500,"deposit_cents":0,"due_cents":5500}',
    '[{"kind":"service","name":"Cut","unit_price_cents":5000,"quantity":1,"discount_cents":0,"tax_cents":0,"total_cents":5000}]',
    '[{"method":"cash","amount_cents":5500}]', p_booking);
$$;

CREATE FUNCTION tests.item(p_sale uuid, p_name text) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.sale_items WHERE sale_id = p_sale AND name = p_name;
$$;

DO $$
DECLARE
  shop uuid := tests.uid('shop_a');
  visit uuid;
  pay uuid;
  paid_sale uuid;
  entry uuid;
  request uuid := gen_random_uuid();
  who uuid;
  hidden text;
  doomed uuid;
BEGIN
  PERFORM tests.assert(to_regclass('public.phone_payments') IS NOT NULL, 'the phone_payments table exists');
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);

  -- Paid, with a tip: one sale, however often it's reported.
  visit := tests.visit(600);
  pay := tests.wait_for_phone(visit, 'cs_1', 900);
  PERFORM tests.throws(format('SELECT public.settle_phone_payment(%L, ''cs_other'', ''pi_1'', 5900)', pay), '%doesn''t match%');
  PERFORM tests.throws(format('SELECT public.settle_phone_payment(%L, ''cs_1'', ''pi_1'', 5000)', pay), '%doesn''t match%');
  PERFORM tests.throws(format('SELECT public.settle_phone_payment(%L, ''cs_1'', NULL, 5900)', pay), '%doesn''t match%');
  PERFORM tests.assert((SELECT status = 'waiting' FROM public.phone_payments WHERE id = pay), 'a report that doesn''t match changes nothing');
  PERFORM tests.assert(public.settle_phone_payment(pay, 'cs_1', 'pi_1', 5900) = 'paid', 'the payment is saved');
  PERFORM tests.assert(public.settle_phone_payment(pay, 'cs_1', 'pi_1', 5900) = 'paid', 'a second report is accepted');
  PERFORM tests.throws(format('SELECT public.settle_phone_payment(%L, ''cs_1'', ''pi_2'', 5900)', pay), '%doesn''t match%');
  SELECT sale_id INTO paid_sale FROM public.phone_payments WHERE id = pay;
  PERFORM tests.assert((SELECT count(*) = 1 FROM public.sales WHERE booking_id = visit), 'and leaves one sale');
  PERFORM tests.assert(
    (SELECT tip_cents = 900 AND total_cents = 5900 AND due_cents = 5900 FROM public.sales WHERE id = paid_sale),
    'the sale has the tip');
  PERFORM tests.assert(
    (SELECT method = 'phone' AND amount_cents = 5900 FROM public.sale_payments WHERE sale_id = paid_sale),
    'the sale says it was paid by phone');
  PERFORM tests.assert((SELECT status = 'completed' FROM public.bookings WHERE id = visit), 'the appointment is completed');
  PERFORM tests.assert((SELECT paid_at IS NOT NULL FROM public.phone_payments WHERE id = pay), 'the time is kept');

  -- Undoing it owes the client the money, once.
  entry := public.void_sale(shop, request, paid_sale);
  PERFORM public.void_sale(shop, request, paid_sale);
  PERFORM tests.assert(
    (SELECT count(*) = 1 AND sum(amount_cents) = 5900 AND bool_and(sent_at IS NULL)
     FROM public.phone_refunds WHERE phone_payment_id = pay AND sale_id = entry), 'a void owes the whole payment back');

  -- Refunds: what was paid by phone goes back that way, and a deposit in the line another way.
  visit := tests.visit(610, 1250);
  pay := tests.wait_for_phone(visit, 'cs_2', 500, 1250);
  PERFORM public.settle_phone_payment(pay, 'cs_2', 'pi_3', 4250);
  SELECT sale_id INTO paid_sale FROM public.phone_payments WHERE id = pay;
  request := gen_random_uuid();
  entry := public.refund_sale(shop, request, paid_sale, '{}', 200, 'phone');
  PERFORM tests.assert(
    entry = public.refund_sale(shop, request, paid_sale, '{}', 200, 'phone'), 'the same refund twice is one refund');
  PERFORM tests.assert(
    (SELECT sum(amount_cents) = 200 FROM public.phone_refunds WHERE phone_payment_id = pay), 'and is owed once');
  entry := public.refund_sale(shop, gen_random_uuid(), paid_sale, ARRAY[tests.item(paid_sale, 'Cut')], 300, 'phone');
  PERFORM tests.assert(
    (SELECT sum(amount_cents) FILTER (WHERE method = 'phone') = -4050
        AND sum(amount_cents) FILTER (WHERE method = 'other') = -1250
     FROM public.sale_payments WHERE sale_id = entry), 'the deposit goes back another way');
  PERFORM tests.assert(
    (SELECT sum(amount_cents) = 4250 FROM public.phone_refunds WHERE phone_payment_id = pay),
    'never more than was paid by phone');

  -- Cash given back for a phone sale isn't owed through Stripe as well.
  pay := tests.wait_for_phone(NULL, 'cs_3');
  PERFORM public.settle_phone_payment(pay, 'cs_3', 'pi_4', 5000);
  SELECT sale_id INTO paid_sale FROM public.phone_payments WHERE id = pay;
  PERFORM public.refund_sale(shop, gen_random_uuid(), paid_sale, ARRAY[tests.item(paid_sale, 'Cut')], 0, 'cash');
  PERFORM tests.assert(NOT EXISTS (SELECT 1 FROM public.phone_refunds WHERE phone_payment_id = pay), 'cash back owes nothing more');
  -- And a cash sale can't be refunded by phone.
  paid_sale := tests.sell_for_cash(NULL);
  PERFORM tests.throws(
    format('SELECT public.refund_sale(%L, gen_random_uuid(), %L, ''{}'', 100, ''phone'')', shop, paid_sale),
    '%paid by phone%');

  -- Money that can't become a sale is owed back, whatever happened to the appointment.
  visit := tests.visit(620);
  pay := tests.wait_for_phone(visit, 'cs_4');
  UPDATE public.bookings SET status = 'cancelled' WHERE id = visit;
  PERFORM tests.assert(public.settle_phone_payment(pay, 'cs_4', 'pi_5', 5000) = 'refund_due', 'a cancelled appointment owes it back');
  PERFORM tests.assert(public.settle_phone_payment(pay, 'cs_4', 'pi_5', 5000) = 'refund_due', 'and says so again');
  PERFORM tests.assert(
    (SELECT refund_reason LIKE '%can''t be checked out%' AND sale_id IS NULL FROM public.phone_payments WHERE id = pay),
    'with the reason');
  visit := tests.visit(630);
  pay := tests.wait_for_phone(visit, 'cs_5');
  PERFORM tests.sell_for_cash(visit);
  PERFORM tests.assert(public.settle_phone_payment(pay, 'cs_5', 'pi_6', 5000) = 'refund_due', 'an appointment already paid for owes it back');
  PERFORM tests.assert((SELECT count(*) = 1 FROM public.sales WHERE booking_id = visit), 'and keeps its one sale');

  -- One wait per appointment and per ticket; a cancelled one can be started again.
  request := gen_random_uuid();
  visit := tests.visit(640);
  pay := tests.wait_for_phone(visit, 'cs_6', p_request => request);
  PERFORM tests.throws(format('SELECT tests.wait_for_phone(%L, ''cs_7'')', visit), '%phone_payments_one_wait%');
  PERFORM tests.throws(format('SELECT tests.wait_for_phone(NULL, ''cs_7'', p_request => %L)', request), '%phone_payments_one_per_ticket%');
  PERFORM tests.throws('SELECT tests.wait_for_phone(NULL, ''cs_6'')', '%duplicate key%');
  UPDATE public.phone_payments SET status = 'cancelled' WHERE id = pay;
  PERFORM tests.wait_for_phone(visit, 'cs_7', p_request => request);
  PERFORM tests.assert(public.settle_phone_payment(pay, 'cs_6', 'pi_7', 5000) = 'refund_due', 'money for a cancelled wait is owed back');

  -- What the server can and can't do directly.
  SET LOCAL ROLE service_role;
  UPDATE public.phone_payments SET tip_cents = 100, processing_fee_cents = 200 WHERE processor_checkout_id = 'cs_7';
  UPDATE public.phone_payments SET status = 'refunded', refunded_at = now() WHERE id = pay;
  UPDATE public.phone_refunds SET sent_at = now(), processor_refund_id = 're_1' WHERE amount_cents = 5900;
  PERFORM tests.throws('UPDATE public.phone_payments SET status = ''paid'' WHERE processor_checkout_id = ''cs_7''', '%phone_payments_%');
  PERFORM tests.throws('UPDATE public.phone_payments SET status = ''cancelled'' WHERE processor_checkout_id = ''cs_1''', '%phone_payments_%');
  PERFORM tests.throws('UPDATE public.phone_payments SET amount_cents = 1', '%permission denied%');
  PERFORM tests.throws('UPDATE public.phone_payments SET sale = ''{}''', '%permission denied%');
  PERFORM tests.throws('UPDATE public.phone_payments SET sale_id = NULL', '%permission denied%');
  PERFORM tests.throws('UPDATE public.phone_refunds SET amount_cents = 1', '%permission denied%');
  PERFORM tests.throws('DELETE FROM public.phone_refunds', '%permission denied%');
  RESET ROLE;
  PERFORM tests.assert(public.settle_phone_payment(pay, 'cs_6', 'pi_7', 5000) = 'refunded', 'a late report doesn''t reopen a refund');
  PERFORM tests.throws('UPDATE public.phone_payments SET tip_cents = -1 WHERE processor_checkout_id = ''cs_7''', '%check constraint%');
  PERFORM tests.throws('UPDATE public.phone_payments SET amount_cents = 1 WHERE processor_checkout_id = ''cs_7''', '%phone_payments_matches_ticket%');

  -- The shop's own links: https only, read by its owner, written by the server.
  SET LOCAL ROLE service_role;
  INSERT INTO public.shop_payment_links (shop_id, cash_app_url) VALUES (shop, 'https://cash.app/$thecut');
  UPDATE public.shop_payment_links SET venmo_url = 'https://venmo.com/thecut' WHERE shop_id = shop;
  RESET ROLE;
  PERFORM tests.throws('UPDATE public.shop_payment_links SET square_url = ''javascript:alert(1)''', '%check constraint%');
  PERFORM tests.assert((SELECT count(*) = 5 FROM unnest(ARRAY['phone', 'cash_app', 'venmo', 'paypal', 'square']) m
    WHERE pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname = 'sale_payments_method_check')) LIKE '%''' || m || '''%'),
    'a sale can be paid each new way');

  -- Nobody else.
  FOREACH who IN ARRAY ARRAY[tests.uid('owner_a'), tests.uid('owner_b'), tests.uid('customer_a')] LOOP
    PERFORM tests.as_user(who);
    SET LOCAL ROLE authenticated;
    FOREACH hidden IN ARRAY ARRAY['phone_payments', 'phone_refunds'] LOOP
      PERFORM tests.throws(format('SELECT 1 FROM public.%I', hidden), '%permission denied%');
      PERFORM tests.throws(format('DELETE FROM public.%I', hidden), '%permission denied%');
    END LOOP;
    PERFORM tests.throws(format('SELECT public.settle_phone_payment(%L, ''cs_7'', ''pi_8'', 5100)', pay), '%permission denied%');
    PERFORM tests.throws('UPDATE public.shop_payment_links SET venmo_url = NULL', '%permission denied%');
    PERFORM tests.assert(
      (SELECT count(*) FROM public.shop_payment_links) = (who = tests.uid('owner_a'))::int, 'only its owner sees a shop''s links');
    RESET ROLE;
  END LOOP;
  SET LOCAL ROLE anon;
  PERFORM tests.throws('SELECT 1 FROM public.phone_payments', '%permission denied%');
  PERFORM tests.throws('SELECT 1 FROM public.phone_refunds', '%permission denied%');
  PERFORM tests.throws('SELECT 1 FROM public.shop_payment_links', '%permission denied%');
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
  PERFORM tests.assert(
    (SELECT bool_and(relrowsecurity) FROM pg_class
     WHERE oid IN ('public.phone_payments'::regclass, 'public.phone_refunds'::regclass, 'public.shop_payment_links'::regclass)),
    'row security is on');

  -- A deleted shop leaves nothing, in the order the server deletes it.
  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (tests.uid('owner_c'), 'phone-doomed', 'Phone Doomed') RETURNING id INTO doomed;
  INSERT INTO public.shop_payment_links (shop_id) VALUES (doomed);
  pay := tests.wait_for_phone(NULL, 'cs_8', p_shop => doomed);
  PERFORM public.settle_phone_payment(pay, 'cs_8', 'pi_9', 5000);
  PERFORM public.void_sale(doomed, gen_random_uuid(), (SELECT sale_id FROM public.phone_payments WHERE id = pay));
  PERFORM tests.wait_for_phone(NULL, 'cs_9', p_shop => doomed);
  SET LOCAL ROLE service_role;
  DELETE FROM public.sales WHERE shop_id = doomed;
  RESET ROLE;
  DELETE FROM public.shops WHERE id = doomed;
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.phone_payments WHERE shop_id = doomed)
      AND NOT EXISTS (SELECT 1 FROM public.phone_refunds WHERE phone_payment_id = pay)
      AND NOT EXISTS (SELECT 1 FROM public.shop_payment_links WHERE shop_id = doomed),
    'a deleted shop leaves no phone payments or links');

  -- The tests after this one count their own rows.
  DELETE FROM public.phone_payments WHERE shop_id = shop;
  DELETE FROM public.sales WHERE shop_id = shop;
  DELETE FROM public.shop_payment_links WHERE shop_id = shop;
  DELETE FROM public.bookings WHERE shop_id = shop AND starts_at > now() + interval '590 days';
END;
$$;

DROP FUNCTION tests.wait_for_phone(uuid, text, int, int, uuid, uuid);
DROP FUNCTION tests.visit(int, int);
DROP FUNCTION tests.sell_for_cash(uuid);
DROP FUNCTION tests.item(uuid, text);
