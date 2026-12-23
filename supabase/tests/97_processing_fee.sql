-- An owner's acceptance of the processing fee is what lets the app take a shop's money, so
-- only the server records it, it is never changed, and other owners can't see it.
DO $$
DECLARE
  seen int;
  leaving uuid;
BEGIN
  INSERT INTO public.processing_fee_acceptances (shop_id, accepted_by, rate_basis_points, fixed_cents)
  VALUES (tests.uid('shop_a'), tests.uid('owner_a'), 290, 30);

  PERFORM tests.as_user(tests.uid('owner_a'));
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO seen FROM public.processing_fee_acceptances;
  PERFORM tests.assert(seen = 1, 'an owner sees their own shop''s acceptance');
  PERFORM tests.throws(
    format(
      $sql$INSERT INTO public.processing_fee_acceptances (shop_id, accepted_by, rate_basis_points, fixed_cents)
           VALUES (%L, %L, 290, 30)$sql$,
      tests.uid('shop_a'), tests.uid('owner_a')
    ),
    '%permission denied%'
  );
  PERFORM tests.throws(
    'UPDATE public.processing_fee_acceptances SET rate_basis_points = 0',
    '%permission denied%'
  );
  PERFORM tests.throws('DELETE FROM public.processing_fee_acceptances', '%permission denied%');
  RESET ROLE;

  PERFORM tests.as_user(tests.uid('owner_b'));
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO seen FROM public.processing_fee_acceptances;
  PERFORM tests.assert(seen = 0, 'an owner must not see another shop''s acceptance');
  RESET ROLE;

  SET LOCAL ROLE anon;
  PERFORM tests.throws(
    'SELECT count(*) FROM public.processing_fee_acceptances',
    '%permission denied%'
  );
  RESET ROLE;

  -- A fee can't be negative.
  PERFORM tests.throws(
    format(
      $sql$INSERT INTO public.processing_fee_acceptances (shop_id, rate_basis_points, fixed_cents)
           VALUES (%L, -1, 30)$sql$,
      tests.uid('shop_a')
    ),
    '%check constraint%'
  );

  -- Deleting the owner's login keeps the record of what was agreed, without the person.
  leaving := tests.create_user('fee-leaving@example.test');
  UPDATE public.processing_fee_acceptances SET accepted_by = leaving
  WHERE shop_id = tests.uid('shop_a');
  DELETE FROM auth.users WHERE id = leaving;
  SELECT count(*) INTO seen FROM public.processing_fee_acceptances
  WHERE shop_id = tests.uid('shop_a') AND accepted_by IS NULL;
  PERFORM tests.assert(seen = 1, 'the acceptance stays when the login is deleted');
END;
$$;
