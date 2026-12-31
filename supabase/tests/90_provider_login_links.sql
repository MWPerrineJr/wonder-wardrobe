-- Linking someone's login to a provider exposes their schedule and when they are busy on
-- Google Calendar, so an owner may only link their own.
DO $$
DECLARE
  own_seat uuid;
BEGIN
  PERFORM tests.as_user(tests.uid('owner_a'));
  SET LOCAL ROLE authenticated;

  -- Not somebody else's, whether adding a provider or changing one.
  PERFORM tests.throws(
    format(
      $sql$INSERT INTO public.providers (shop_id, user_id, display_name) VALUES (%L, %L, 'Taken')$sql$,
      tests.uid('shop_a'), tests.uid('customer_a')
    ),
    '%only link your own login%'
  );
  INSERT INTO public.providers (shop_id, display_name, is_active)
  VALUES (tests.uid('shop_a'), 'Link Test', false) RETURNING id INTO own_seat;
  PERFORM tests.throws(
    format($sql$UPDATE public.providers SET user_id = %L WHERE id = %L$sql$, tests.uid('customer_a'), own_seat),
    '%only link your own login%'
  );

  -- Their own is fine, and so is removing it.
  UPDATE public.providers SET user_id = tests.uid('owner_a') WHERE id = own_seat;
  UPDATE public.providers SET user_id = NULL WHERE id = own_seat;

  -- Staff who are already linked can still be renamed and paused.
  UPDATE public.providers SET display_name = display_name, is_active = false WHERE id = tests.uid('chair_a');
  UPDATE public.providers SET is_active = true WHERE id = tests.uid('chair_a');

  DELETE FROM public.providers WHERE id = own_seat;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  IF NOT EXISTS (
    SELECT 1 FROM public.providers
    WHERE id = tests.uid('chair_a') AND is_active AND user_id = tests.uid('provider_user')
  ) THEN
    RAISE EXCEPTION 'Existing staff should keep their login link';
  END IF;
END;
$$;
