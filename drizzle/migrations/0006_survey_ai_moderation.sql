-- AI moderation for customer feedback (surveys and every other source).

-- 1. Columns written by the enrich-feedback job. ai_fraud_score stays NULL until
--    the AI has reviewed the row. owner_reviewed_at marks an owner decision the
--    AI must never override.
ALTER TABLE public.customer_feedback
  ADD COLUMN IF NOT EXISTS ai_fraud_score smallint
    CHECK (ai_fraud_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS ai_fraud_flags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS abuse_categories text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS abuse_severity text NOT NULL DEFAULT 'none'
    CHECK (abuse_severity IN ('none', 'low', 'high')),
  ADD COLUMN IF NOT EXISTS moderation_reason text
    CHECK (char_length(moderation_reason) <= 300),
  ADD COLUMN IF NOT EXISTS moderated_at timestamptz,
  ADD COLUMN IF NOT EXISTS owner_reviewed_at timestamptz;

CREATE INDEX IF NOT EXISTS customer_feedback_shop_quarantine_idx
  ON public.customer_feedback (shop_id, is_quarantined, created_at DESC);

-- 2. Rule scoring. Changes from 0001:
--    - Survey feedback is saved with source 'email_survey'; its single-use token
--      already proves a real visit, so it is not 'unverified_customer'.
--    - Signed-in customers can insert feedback directly, so server-owned review
--      columns are reset here; otherwise a client could pre-mark a row as
--      already enriched or owner-reviewed and skip the AI check.
CREATE OR REPLACE FUNCTION public.score_feedback_fraud()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _flags text[] := '{}';
  _score int := 0;
  _norm text := lower(regexp_replace(coalesce(NEW.message, ''), '\s+', ' ', 'g'));
  _recent int;
BEGIN
  NEW.enrichment_status := 'pending';
  NEW.enrichment_attempts := 0;
  NEW.ai_fraud_score := NULL;
  NEW.ai_fraud_flags := '{}';
  NEW.abuse_categories := '{}';
  NEW.abuse_severity := 'none';
  NEW.moderation_reason := NULL;
  NEW.moderated_at := NULL;
  NEW.owner_reviewed_at := NULL;

  IF NEW.customer_id IS NULL AND coalesce(NEW.source, '') NOT IN ('survey', 'email_survey') THEN
    _flags := array_append(_flags, 'unverified_customer'); _score := _score + 25;
  END IF;
  IF NEW.customer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.bookings b WHERE b.shop_id = NEW.shop_id AND b.customer_id = NEW.customer_id
      AND b.status IN ('completed','confirmed') AND b.starts_at <= now()) THEN
    _flags := array_append(_flags, 'no_completed_visit'); _score := _score + 30;
  END IF;
  IF length(_norm) >= 15 AND EXISTS (
    SELECT 1 FROM public.customer_feedback f WHERE f.shop_id = NEW.shop_id AND f.id <> NEW.id
      AND f.created_at > now() - interval '90 days'
      AND lower(regexp_replace(coalesce(f.message, ''), '\s+', ' ', 'g')) = _norm) THEN
    _flags := array_append(_flags, 'duplicate_text'); _score := _score + 40;
  END IF;
  SELECT count(*) INTO _recent FROM public.customer_feedback f
    WHERE f.shop_id = NEW.shop_id AND f.id <> NEW.id
      AND f.created_at > now() - interval '7 days'
      AND ((NEW.customer_id IS NOT NULL AND f.customer_id = NEW.customer_id)
        OR (NEW.customer_email IS NOT NULL AND lower(f.customer_email) = lower(NEW.customer_email)));
  IF _recent >= 2 THEN _flags := array_append(_flags, 'review_burst'); _score := _score + 30; END IF;
  IF _norm ~ '(https?://|www\.|\.com\b|bit\.ly)' THEN
    _flags := array_append(_flags, 'contains_link'); _score := _score + 25;
  END IF;
  IF length(coalesce(NEW.message, '')) >= 12 AND NEW.message = upper(NEW.message) AND NEW.message ~ '[A-Z]' THEN
    _flags := array_append(_flags, 'all_caps'); _score := _score + 10;
  END IF;
  IF NEW.rating IS NOT NULL AND NEW.rating <= 2 AND length(trim(coalesce(NEW.message, ''))) < 10 THEN
    _flags := array_append(_flags, 'low_effort_negative'); _score := _score + 15;
  END IF;
  NEW.fraud_flags := _flags;
  NEW.fraud_score := least(_score, 100);
  NEW.is_quarantined := _score >= 50;
  RETURN NEW;
END $function$;

REVOKE EXECUTE ON FUNCTION public.score_feedback_fraud() FROM PUBLIC, anon, authenticated;

-- 3. Survey submit: the Google review invitation now goes to every rating
--    (asking only 4-5 star customers is "review gating", which Google's review
--    policy prohibits), but never to a held-back response. The BEFORE INSERT
--    trigger has already set is_quarantined by the time RETURNING runs.
CREATE OR REPLACE FUNCTION public.submit_survey_feedback(_token uuid, _rating integer, _message text)
RETURNS TABLE (
  feedback_id uuid,
  rating smallint,
  created_at timestamp with time zone,
  google_review_url text,
  prompt_google boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  i public.survey_invites%ROWTYPE;
  v_feedback_id uuid;
  v_feedback_rating smallint;
  v_feedback_created_at timestamp with time zone;
  v_quarantined boolean;
  v_google_review_url text;
BEGIN
  IF _rating IS NULL OR _rating < 1 OR _rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5.';
  END IF;

  IF _message IS NULL OR char_length(btrim(_message)) < 5 OR char_length(btrim(_message)) > 2000 THEN
    RAISE EXCEPTION 'Message must be between 5 and 2000 characters.';
  END IF;

  -- Atomically claim the token. Concurrent submissions cannot both pass the
  -- responded_at IS NULL predicate.
  UPDATE public.survey_invites si
  SET responded_at = now(), rating_hint = _rating
  WHERE si.token = _token
    AND si.responded_at IS NULL
    AND si.expires_at > now()
  RETURNING si.* INTO i;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This survey link is invalid, expired, or already used.';
  END IF;

  INSERT INTO public.customer_feedback (
    shop_id,
    customer_id,
    customer_name,
    customer_email,
    rating,
    message,
    source,
    status
  )
  VALUES (
    i.shop_id,
    i.customer_id,
    i.customer_name,
    i.customer_email,
    _rating::smallint,
    btrim(_message),
    'email_survey',
    'new'
  )
  RETURNING id, customer_feedback.rating, customer_feedback.created_at, customer_feedback.is_quarantined
  INTO v_feedback_id, v_feedback_rating, v_feedback_created_at, v_quarantined;

  UPDATE public.survey_invites si
  SET feedback_id = v_feedback_id
  WHERE si.id = i.id;

  SELECT s.google_review_url INTO v_google_review_url
  FROM public.shops s
  WHERE s.id = i.shop_id;

  RETURN QUERY
  SELECT v_feedback_id,
         v_feedback_rating,
         v_feedback_created_at,
         v_google_review_url,
         (NOT v_quarantined
          AND NULLIF(btrim(COALESCE(v_google_review_url, '')), '') IS NOT NULL);
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_survey_feedback(uuid, integer, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_survey_feedback(uuid, integer, text) TO service_role;
