-- Expenses are the owner's own notes: only the server writes them, only the owner reads
-- them, and a repeating one is added once a month.
CREATE FUNCTION tests.repeat_expense(p_day int, p_start date, p_end date DEFAULT NULL)
RETURNS uuid LANGUAGE sql AS $$
  INSERT INTO public.repeating_expenses
    (shop_id, category, supplier, amount_cents, day_of_month, start_month, end_month)
  VALUES (tests.uid('shop_a'), 'rent', 'Landlord', 150000, p_day, p_start, p_end)
  RETURNING id;
$$;

CREATE FUNCTION tests.expense_dates(p_repeating uuid) RETURNS date[] LANGUAGE sql AS $$
  SELECT array_agg(expense_date ORDER BY expense_date)
  FROM public.expenses WHERE repeating_expense_id = p_repeating;
$$;

DO $$
DECLARE
  shop uuid := tests.uid('shop_a');
  today date;
  this_month date;
  rent uuid;
  late uuid;
  later uuid;
  doomed uuid;
  who uuid;
  added int;
BEGIN
  SELECT (clock_timestamp() AT TIME ZONE timezone)::date INTO today
  FROM public.shops WHERE id = shop;
  this_month := date_trunc('month', today)::date;

  -- Past months, so the dates don't depend on when this runs.
  rent := tests.repeat_expense(31, '2026-01-01', '2026-04-01');
  added := public.add_repeating_expenses(shop);
  PERFORM tests.assert(added = 4, 'one is added for each month due');
  PERFORM tests.assert(
    tests.expense_dates(rent) = ARRAY['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']::date[],
    'a day past the end of a month becomes its last day');
  PERFORM tests.assert(
    (SELECT bool_and(category = 'rent' AND supplier = 'Landlord' AND amount_cents = 150000
       AND shop_id = shop) FROM public.expenses WHERE repeating_expense_id = rent),
    'it copies the category, supplier and amount');

  added := public.add_repeating_expenses(shop);
  PERFORM tests.assert(added = 0, 'asking again adds nothing');

  -- The owner removed one: it stays removed.
  DELETE FROM public.expenses WHERE repeating_expense_id = rent AND expense_date = '2026-02-28';
  PERFORM public.add_repeating_expenses(shop);
  PERFORM tests.assert(cardinality(tests.expense_dates(rent)) = 3, 'a deleted month doesn''t come back');

  -- The database refuses a second one for the same month, whoever asks.
  PERFORM tests.throws(format(
    'INSERT INTO public.expenses (shop_id, expense_date, category, amount_cents, repeating_expense_id, repeating_month)
     VALUES (%L, ''2026-03-02'', ''rent'', 1, %L, ''2026-03-01'')', shop, rent), '%duplicate key%');

  -- A change is for later months: what was added keeps its amount.
  UPDATE public.repeating_expenses SET amount_cents = 160000, end_month = '2026-05-01' WHERE id = rent;
  PERFORM public.add_repeating_expenses(shop);
  PERFORM tests.assert(
    (SELECT array_agg(amount_cents ORDER BY expense_date) FROM public.expenses
     WHERE repeating_expense_id = rent) = ARRAY[150000, 150000, 150000, 160000],
    'a new amount counts from the next month added');

  -- Not before its day, and not before its first month.
  late := tests.repeat_expense(31, this_month);
  later := tests.repeat_expense(1, (this_month + interval '1 month')::date);
  PERFORM public.add_repeating_expenses(shop);
  PERFORM tests.assert(
    (tests.expense_dates(late) IS NOT NULL) = (today = (this_month + interval '1 month - 1 day')::date),
    'this month''s is added on its day, not before');
  PERFORM tests.assert(tests.expense_dates(later) IS NULL, 'nothing is added before the first month');

  PERFORM tests.throws('SELECT public.add_repeating_expenses(gen_random_uuid())', '%Shop not found%');

  -- What the database refuses.
  PERFORM tests.throws(format(
    'INSERT INTO public.expenses (shop_id, expense_date, category, amount_cents) VALUES (%L, ''2026-01-01'', ''rent'', 0)', shop),
    '%check constraint%');
  PERFORM tests.throws(format(
    'INSERT INTO public.expenses (shop_id, expense_date, category, amount_cents) VALUES (%L, ''2026-01-01'', ''yacht'', 1)', shop),
    '%check constraint%');
  PERFORM tests.throws('SELECT tests.repeat_expense(32, ''2026-01-01'')', '%check constraint%');
  PERFORM tests.throws('SELECT tests.repeat_expense(1, ''2026-01-02'')', '%check constraint%');
  PERFORM tests.throws('SELECT tests.repeat_expense(1, ''2026-02-01'', ''2026-01-01'')', '%check constraint%');

  -- Who can see and write.
  PERFORM tests.as_user(tests.uid('owner_a'));
  SET LOCAL ROLE authenticated;
  PERFORM tests.assert((SELECT count(*) > 0 FROM public.expenses), 'an owner sees their expenses');
  PERFORM tests.assert((SELECT count(*) = 3 FROM public.repeating_expenses), 'and their repeating ones');
  PERFORM tests.throws(format(
    'INSERT INTO public.expenses (shop_id, expense_date, category, amount_cents) VALUES (%L, ''2026-01-01'', ''rent'', 1)', shop),
    '%permission denied%');
  PERFORM tests.throws('UPDATE public.expenses SET amount_cents = 1', '%permission denied%');
  PERFORM tests.throws('DELETE FROM public.expenses', '%permission denied%');
  PERFORM tests.throws('SELECT tests.repeat_expense(1, ''2026-01-01'')', '%permission denied%');
  PERFORM tests.throws('UPDATE public.repeating_expenses SET amount_cents = 1', '%permission denied%');
  PERFORM tests.throws('DELETE FROM public.repeating_expenses', '%permission denied%');
  PERFORM tests.throws(format('SELECT public.add_repeating_expenses(%L)', shop), '%permission denied%');
  RESET ROLE;

  FOREACH who IN ARRAY ARRAY[tests.uid('owner_b'), tests.uid('provider_user'), tests.uid('customer_a')] LOOP
    PERFORM tests.as_user(who);
    SET LOCAL ROLE authenticated;
    PERFORM tests.assert(
      (SELECT count(*) FROM public.expenses) + (SELECT count(*) FROM public.repeating_expenses) = 0,
      'another owner, a provider and a customer see no expenses');
    RESET ROLE;
  END LOOP;
  SET LOCAL ROLE anon;
  PERFORM tests.throws('SELECT 1 FROM public.expenses', '%permission denied%');
  PERFORM tests.throws('SELECT 1 FROM public.repeating_expenses', '%permission denied%');
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);

  -- The server can add, change and delete them, and stopping a repeat keeps its past.
  SET LOCAL ROLE service_role;
  PERFORM public.add_repeating_expenses(shop);
  UPDATE public.expenses SET note = 'Paid late' WHERE repeating_expense_id = rent;
  DELETE FROM public.repeating_expenses WHERE id = rent;
  RESET ROLE;
  PERFORM tests.assert(
    (SELECT count(*) = 4 FROM public.expenses WHERE note = 'Paid late' AND repeating_expense_id IS NULL),
    'deleting a repeating expense keeps what it added');

  INSERT INTO public.shops (owner_id, slug, name)
  VALUES (tests.uid('owner_c'), 'expenses-doomed', 'Expenses Doomed') RETURNING id INTO doomed;
  INSERT INTO public.repeating_expenses (shop_id, category, amount_cents, day_of_month, start_month, end_month)
  VALUES (doomed, 'rent', 100, 1, '2026-01-01', '2026-01-01');
  PERFORM public.add_repeating_expenses(doomed);
  PERFORM tests.assert(EXISTS (SELECT 1 FROM public.expenses WHERE shop_id = doomed), 'the doomed shop has one');
  DELETE FROM public.shops WHERE id = doomed;
  PERFORM tests.assert(
    NOT EXISTS (SELECT 1 FROM public.expenses WHERE shop_id = doomed)
    AND NOT EXISTS (SELECT 1 FROM public.repeating_expenses WHERE shop_id = doomed),
    'they go when the shop does');

  DELETE FROM public.expenses WHERE shop_id = shop;
  DELETE FROM public.repeating_expenses WHERE shop_id = shop;
END;
$$;

DROP FUNCTION tests.repeat_expense(int, date, date);
DROP FUNCTION tests.expense_dates(uuid);
