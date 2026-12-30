-- Account deletion regressions (drizzle migration 0009_account_deletion).
-- Skips with a notice when the drizzle migrations have not been applied.
DO $$
DECLARE
  shop uuid := tests.uid('shop_a');
  owner uuid := tests.uid('owner_a');
  leaving uuid;
  old_booking uuid;
  later_booking uuid;
  feedback_id uuid;
  sent_invite uuid;
  result jsonb;
  leaving_provider uuid;
  second_chair uuid;
  their_booking uuid;
  other_booking uuid;
BEGIN
  IF to_regproc('public.anonymize_customer_records') IS NULL THEN
    RAISE NOTICE 'skipping 60_account_deletion: drizzle migrations are not applied';
    RETURN;
  END IF;

  -- Act as the server (no JWT), whatever an earlier file left in this transaction.
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  leaving := tests.create_user('regression-leaving@example.test');

  INSERT INTO public.bookings (
    shop_id, provider_id, service_id, customer_id, customer_name, customer_phone, notes,
    starts_at, ends_at, price_cents, status, payment_status
  ) VALUES (
    shop, tests.uid('chair_a'), tests.uid('service_a'), leaving, 'Leaving Person', '+12105550199',
    'Allergic to lavender', '2025-03-01 15:00:00+00', '2025-03-01 16:00:00+00', 5000,
    'confirmed', 'not_required'
  ) RETURNING id INTO old_booking;

  INSERT INTO public.customer_feedback (shop_id, customer_id, customer_name, customer_email, rating, message)
  VALUES (shop, leaving, 'Leaving Person', 'regression-leaving@example.test', 5, 'Great cut')
  RETURNING id INTO feedback_id;

  -- A walk-in invite carries only the email; it must still be found.
  INSERT INTO public.survey_invites (shop_id, customer_email, customer_name, email_status)
  VALUES (shop, 'Regression-Leaving@example.test', 'Leaving Person', 'pending');
  INSERT INTO public.survey_invites (shop_id, customer_id, customer_email, customer_name, email_status)
  VALUES (shop, leaving, 'regression-leaving@example.test', 'Leaving Person', 'sent')
  RETURNING id INTO sent_invite;

  INSERT INTO public.client_notes (shop_id, customer_id, author_id, body)
  VALUES (shop, leaving, owner, 'Prefers mornings');
  INSERT INTO public.client_contacts (shop_id, booking_id, contacted_on)
  VALUES (shop, old_booking, '2026-01-05');

  -- With no active provider, an update that re-ran the slot checks would fail.
  UPDATE public.providers SET is_active = false WHERE shop_id = shop;
  result := public.anonymize_customer_records(leaving);
  UPDATE public.providers SET is_active = true WHERE shop_id = shop;

  PERFORM tests.assert((result ->> 'bookings')::int = 1, 'one booking anonymized');
  PERFORM tests.assert(
    (SELECT customer_id IS NULL AND customer_name IS NULL AND customer_phone IS NULL AND notes IS NULL
     FROM public.bookings WHERE id = old_booking),
    'the booking stays without the customer''s name, phone or notes'
  );
  PERFORM tests.assert(
    (SELECT customer_id IS NULL AND customer_name IS NULL AND customer_email IS NULL AND rating = 5
     FROM public.customer_feedback WHERE id = feedback_id),
    'feedback keeps its rating without the customer''s details'
  );
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.survey_invites
                WHERE shop_id = shop AND lower(customer_email) = 'regression-leaving@example.test'),
    'unsent invites are deleted and sent ones lose the email'
  );
  PERFORM tests.assert(
    (SELECT customer_id IS NULL AND customer_name IS NULL FROM public.survey_invites WHERE id = sent_invite),
    'a sent invite is kept for stats without the customer''s details'
  );
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.client_notes WHERE customer_id = leaving),
    'the owner''s notes about the customer are deleted'
  );
  -- A contact points to a booking, never to a person, so it now leads to nobody.
  PERFORM tests.assert(
    (SELECT count(*) = 1 AND bool_and(b.customer_id IS NULL AND b.customer_name IS NULL AND b.customer_phone IS NULL)
     FROM public.client_contacts c JOIN public.bookings b ON b.id = c.booking_id
     WHERE c.booking_id = old_booking),
    'a contact record no longer leads to the person'
  );

  -- The shop can still update an anonymized booking.
  UPDATE public.bookings SET status = 'completed' WHERE id = old_booking;
  PERFORM tests.assert(
    (SELECT status = 'completed' FROM public.bookings WHERE id = old_booking),
    'a shop can update a booking whose customer was deleted'
  );

  -- Deleting the login keeps any booking that still pointed at it.
  INSERT INTO public.bookings (
    shop_id, provider_id, service_id, customer_id, starts_at, ends_at, price_cents, status, payment_status
  ) VALUES (
    shop, tests.uid('chair_a'), tests.uid('service_a'), leaving,
    '2025-04-01 15:00:00+00', '2025-04-01 16:00:00+00', 5000, 'completed', 'not_required'
  ) RETURNING id INTO later_booking;
  DELETE FROM auth.users WHERE id = leaving;
  PERFORM tests.assert(
    (SELECT customer_id IS NULL FROM public.bookings WHERE id = later_booking),
    'deleting a login keeps the booking and clears the link'
  );

  -- A provider can delete their account at a fully booked shop: their booking
  -- loses its provider without re-running the slot check.
  leaving_provider := tests.create_user('regression-leaving-provider@example.test');
  INSERT INTO public.providers (shop_id, user_id, display_name)
  VALUES (shop, leaving_provider, 'Leaving Provider') RETURNING id INTO second_chair;
  INSERT INTO public.bookings (
    shop_id, provider_id, service_id, customer_id, starts_at, ends_at, price_cents, status, payment_status
  ) VALUES (
    shop, second_chair, tests.uid('service_a'), tests.uid('customer_a'),
    '2031-02-01 15:00:00+00', '2031-02-01 16:00:00+00', 5000, 'confirmed', 'not_required'
  ) RETURNING id INTO their_booking;
  INSERT INTO public.bookings (
    shop_id, provider_id, service_id, customer_id, starts_at, ends_at, price_cents, status, payment_status
  ) VALUES (
    shop, tests.uid('chair_a'), tests.uid('service_a'), tests.uid('customer_b'),
    '2031-02-01 15:00:00+00', '2031-02-01 16:00:00+00', 5000, 'confirmed', 'not_required'
  ) RETURNING id INTO other_booking;
  DELETE FROM auth.users WHERE id = leaving_provider;
  PERFORM tests.assert(
    (SELECT provider_id IS NULL FROM public.bookings WHERE id = their_booking),
    'a deleted provider''s booking stays, unassigned'
  );

  PERFORM tests.assert(
    NOT has_function_privilege('authenticated', 'public.anonymize_customer_records(uuid)', 'EXECUTE'),
    'anonymize_customer_records is service-role only'
  );

  DELETE FROM public.bookings WHERE id IN (old_booking, later_booking, their_booking, other_booking);
  DELETE FROM public.customer_feedback WHERE id = feedback_id;
  DELETE FROM public.survey_invites WHERE id = sent_invite;
END $$;
