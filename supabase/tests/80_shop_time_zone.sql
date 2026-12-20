-- Opening hours and appointments follow each shop's own time zone.
DO $$
BEGIN
  IF (SELECT timezone FROM public.shops WHERE id = tests.uid('shop_a')) <> 'America/Chicago' THEN
    RAISE EXCEPTION 'A shop with no chosen time zone should be on US Central';
  END IF;

  PERFORM tests.as_user(tests.uid('owner_a'));
  SET LOCAL ROLE authenticated;
  UPDATE public.shops SET timezone = 'America/New_York' WHERE id = tests.uid('shop_a');

  -- The browser cannot show times in a zone it does not know, so none may be saved.
  PERFORM tests.throws(
    format($sql$UPDATE public.shops SET timezone = 'America/Nowhere' WHERE id = %L$sql$, tests.uid('shop_a')),
    '%Unknown time zone%'
  );
  PERFORM tests.throws(
    format($sql$UPDATE public.shops SET timezone = 'posix/America/Chicago' WHERE id = %L$sql$, tests.uid('shop_a')),
    '%Unknown time zone%'
  );
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  IF (SELECT timezone FROM public.shops WHERE id = tests.uid('shop_a')) <> 'America/New_York' THEN
    RAISE EXCEPTION 'An owner should be able to change their shop time zone';
  END IF;
  UPDATE public.shops SET timezone = 'America/Chicago' WHERE id = tests.uid('shop_a');
END;
$$;
