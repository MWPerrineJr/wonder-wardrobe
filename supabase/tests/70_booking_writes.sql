-- Bookings hold prices, payments and refunds, so only the app's server writes them.
DO $$
DECLARE
  booking uuid;
  actor text;
BEGIN
  INSERT INTO public.bookings (
    shop_id, provider_id, service_id, customer_id, starts_at, ends_at, price_cents, status, payment_status
  ) VALUES (
    tests.uid('shop_a'), tests.uid('chair_a'), tests.uid('service_a'), tests.uid('customer_a'),
    '2032-01-10 15:00:00+00', '2032-01-10 16:00:00+00', 5000, 'confirmed', 'not_required'
  ) RETURNING id INTO booking;

  -- A customer cannot create a booking that claims to be paid, or any other.
  PERFORM tests.as_user(tests.uid('customer_a'));
  SET LOCAL ROLE authenticated;
  PERFORM tests.throws(
    format(
      $sql$INSERT INTO public.bookings (
        shop_id, service_id, customer_id, starts_at, ends_at, price_cents, status,
        payment_status, amount_paid_cents, stripe_payment_intent_id
      ) VALUES (%L, %L, %L, '2032-01-11 15:00:00+00', '2032-01-11 16:00:00+00', 1, 'confirmed',
        'paid', 999900, 'pi_someone_else')$sql$,
      tests.uid('shop_a'), tests.uid('service_a'), tests.uid('customer_a')
    ),
    '%permission denied%'
  );
  RESET ROLE;

  -- Nobody edits or cancels one directly: that would skip the refund.
  FOREACH actor IN ARRAY ARRAY['customer_a', 'owner_a', 'provider_user'] LOOP
    PERFORM tests.as_user(tests.uid(actor));
    SET LOCAL ROLE authenticated;
    PERFORM tests.throws(
      format($sql$UPDATE public.bookings SET status = 'cancelled' WHERE id = %L$sql$, booking),
      '%permission denied%'
    );
    PERFORM tests.throws(
      format($sql$UPDATE public.bookings SET payment_status = 'paid' WHERE id = %L$sql$, booking),
      '%permission denied%'
    );
    RESET ROLE;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  -- A shop can list a provider who has no login of their own.
  INSERT INTO public.providers (shop_id, display_name, is_active)
  VALUES (tests.uid('shop_a'), 'No Login Provider', false);

  DELETE FROM public.providers WHERE display_name = 'No Login Provider';
  DELETE FROM public.bookings WHERE id = booking;
END;
$$;
