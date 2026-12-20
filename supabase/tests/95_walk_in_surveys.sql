-- Walk-ins leave a name and phone, not an email, and are stored under the shop owner's
-- account. Asking "how was your visit?" would email the owner.
DO $$
DECLARE
  online_visit uuid;
  walk_in_visit uuid;
  yesterday timestamptz := now() - interval '30 hours';
BEGIN
  INSERT INTO public.bookings (
    shop_id, service_id, customer_id, starts_at, ends_at, price_cents, status, payment_status, source
  ) VALUES (
    tests.uid('shop_a'), tests.uid('service_a'), tests.uid('customer_a'),
    yesterday - interval '1 hour', yesterday, 5000, 'completed', 'not_required', 'online'
  ) RETURNING id INTO online_visit;
  INSERT INTO public.bookings (
    shop_id, service_id, customer_id, customer_name, customer_phone,
    starts_at, ends_at, price_cents, status, payment_status, source
  ) VALUES (
    tests.uid('shop_a'), tests.uid('service_a'), tests.uid('owner_a'), 'Wanda Walk-in', '555-0100',
    yesterday - interval '1 hour', yesterday, 5000, 'completed', 'not_required', 'walk_in'
  ) RETURNING id INTO walk_in_visit;

  PERFORM tests.assert(
    EXISTS (SELECT 1 FROM public.pending_survey_targets() WHERE booking_id = online_visit),
    'an online customer should be asked about their visit');
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.pending_survey_targets() WHERE booking_id = walk_in_visit),
    'a walk-in must not send the shop owner a survey');

  DELETE FROM public.bookings WHERE id IN (online_visit, walk_in_visit);
END;
$$;
