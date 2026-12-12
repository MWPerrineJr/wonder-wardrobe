-- Survey moderation regressions (drizzle migration 0006_survey_ai_moderation).
-- The local harness only replays supabase/migrations; when the drizzle
-- migrations have not been applied this file skips with a notice.
DO $$
DECLARE
  shop uuid := tests.uid('shop_a');
  first_token uuid := gen_random_uuid();
  second_token uuid := gen_random_uuid();
  third_token uuid := gen_random_uuid();
  submitted record;
  saved record;
  direct_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'customer_feedback'
      AND column_name = 'owner_reviewed_at'
  ) THEN
    RAISE NOTICE 'skipping 30_feedback_moderation: drizzle migrations are not applied';
    RETURN;
  END IF;

  UPDATE public.shops SET google_review_url = 'https://g.page/r/regression' WHERE id = shop;

  -- A guest survey response (no customer account) is not "unverified".
  INSERT INTO public.survey_invites (token, shop_id, customer_email)
  VALUES (first_token, shop, 'guest-one@example.test');
  SELECT * INTO submitted
  FROM public.submit_survey_feedback(first_token, 5, 'great cut, friendly staff, right on time');
  SELECT fraud_flags, is_quarantined INTO saved
  FROM public.customer_feedback WHERE id = submitted.feedback_id;
  PERFORM tests.assert(NOT ('unverified_customer' = ANY (saved.fraud_flags)),
    'email_survey feedback must not be flagged unverified_customer');
  PERFORM tests.assert(submitted.prompt_google, 'a genuine 5-star survey gets the Google prompt');

  -- Duplicate text (+40) in all caps (+10) is held back and gets no Google prompt.
  INSERT INTO public.survey_invites (token, shop_id, customer_email)
  VALUES (second_token, shop, 'guest-two@example.test');
  SELECT * INTO submitted
  FROM public.submit_survey_feedback(second_token, 5, 'GREAT CUT, FRIENDLY STAFF, RIGHT ON TIME');
  SELECT is_quarantined INTO saved
  FROM public.customer_feedback WHERE id = submitted.feedback_id;
  PERFORM tests.assert(saved.is_quarantined, 'duplicate all-caps survey should be held back');
  PERFORM tests.assert(NOT submitted.prompt_google, 'a held-back survey must not get the Google prompt');

  -- No review gating: a genuine low rating gets the same Google invitation.
  INSERT INTO public.survey_invites (token, shop_id, customer_email)
  VALUES (third_token, shop, 'guest-three@example.test');
  SELECT * INTO submitted
  FROM public.submit_survey_feedback(third_token, 2, 'waited twenty minutes past my booking time');
  PERFORM tests.assert(submitted.prompt_google, 'a genuine 2-star survey also gets the Google prompt');

  -- Clients cannot pre-set server-owned review columns on insert.
  INSERT INTO public.customer_feedback (
    shop_id, customer_id, rating, message, source,
    enrichment_status, owner_reviewed_at, ai_fraud_score, abuse_severity
  ) VALUES (
    shop, tests.uid('customer_a'), 4, 'nice place overall, would come back', 'web',
    'done', now(), 0, 'high'
  ) RETURNING id INTO direct_id;
  SELECT enrichment_status, owner_reviewed_at, ai_fraud_score, abuse_severity INTO saved
  FROM public.customer_feedback WHERE id = direct_id;
  PERFORM tests.assert(saved.enrichment_status = 'pending', 'enrichment_status must reset to pending');
  PERFORM tests.assert(saved.owner_reviewed_at IS NULL, 'owner_reviewed_at must reset on insert');
  PERFORM tests.assert(saved.ai_fraud_score IS NULL, 'ai_fraud_score must reset on insert');
  PERFORM tests.assert(saved.abuse_severity = 'none', 'abuse_severity must reset on insert');

  -- Leave no rows behind so reruns do not trip the duplicate-text rule.
  DELETE FROM public.survey_invites WHERE token IN (first_token, second_token, third_token);
  DELETE FROM public.customer_feedback
  WHERE shop_id = shop AND (source = 'email_survey' OR id = direct_id);
  UPDATE public.shops SET google_review_url = NULL WHERE id = shop;
END;
$$;
