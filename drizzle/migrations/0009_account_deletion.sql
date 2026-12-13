-- "Delete my account" (Privacy Policy section 7, Terms section 11). Deleting a
-- customer account keeps the shop's booking and feedback records but removes
-- the customer's name and contact details. Before this, deleting a login
-- cascaded and wiped the customer's bookings out of every shop's history.

-- 1. Bookings outlive the customer account; the link is cleared instead.
ALTER TABLE public.bookings ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_customer_id_fkey;
ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2. With customer_id NULL, "auth.uid() <> OLD.customer_id" is NULL, so an owner
-- editing an anonymized booking fell through to the customer-only rules and was
-- refused. IS DISTINCT FROM treats NULL as "not this customer". Otherwise
-- unchanged from the previous definition.
CREATE OR REPLACE FUNCTION public.restrict_customer_booking_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM OLD.customer_id THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM 'cancelled' OR OLD.status NOT IN ('pending', 'confirmed') THEN
    RAISE EXCEPTION 'Customers can only cancel a pending or confirmed booking';
  END IF;

  IF NEW.shop_id IS DISTINCT FROM OLD.shop_id
    OR NEW.service_id IS DISTINCT FROM OLD.service_id
    OR NEW.provider_id IS DISTINCT FROM OLD.provider_id
    OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
    OR NEW.starts_at IS DISTINCT FROM OLD.starts_at
    OR NEW.ends_at IS DISTINCT FROM OLD.ends_at
    OR NEW.price_cents IS DISTINCT FROM OLD.price_cents
    OR NEW.customer_name IS DISTINCT FROM OLD.customer_name
    OR NEW.customer_phone IS DISTINCT FROM OLD.customer_phone
    OR NEW.notes IS DISTINCT FROM OLD.notes
    OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
    OR NEW.amount_paid_cents IS DISTINCT FROM OLD.amount_paid_cents
    OR NEW.amount_due_cents IS DISTINCT FROM OLD.amount_due_cents
    OR NEW.payment_environment IS DISTINCT FROM OLD.payment_environment
    OR NEW.refunded_cents IS DISTINCT FROM OLD.refunded_cents
    OR NEW.stripe_checkout_session_id IS DISTINCT FROM OLD.stripe_checkout_session_id
    OR NEW.stripe_payment_intent_id IS DISTINCT FROM OLD.stripe_payment_intent_id
    OR NEW.google_event_id IS DISTINCT FROM OLD.google_event_id
    OR NEW.cancellation_reason IS DISTINCT FROM OLD.cancellation_reason
    OR NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at
    OR NEW.hold_expires_at IS DISTINCT FROM OLD.hold_expires_at
  THEN
    RAISE EXCEPTION 'Customers may only cancel their booking, not modify other fields';
  END IF;

  RETURN NEW;
END;
$function$;

-- 3. An update that leaves the slot alone (time, status, hold, service, shop,
-- and the provider kept or only unassigned) no longer re-runs the availability
-- checks: they guard new bookings, and refusing such an update frees nothing.
-- Without this, clearing a name from an old "confirmed" booking at a shop with
-- no active providers failed with "No providers are free at that time", and so
-- did deleting a provider (which unassigns their bookings by cascade) at a
-- fully booked shop. Otherwise unchanged from the previous definition.
CREATE OR REPLACE FUNCTION public.validate_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  svc_shop uuid;
  prov_shop uuid;
  conflict_count integer;
  occupancy_count integer;
  active_providers integer;
BEGIN
  IF TG_OP = 'UPDATE'
    AND NEW.shop_id = OLD.shop_id
    AND NEW.service_id = OLD.service_id
    AND (NEW.provider_id IS NOT DISTINCT FROM OLD.provider_id OR NEW.provider_id IS NULL)
    AND NEW.starts_at = OLD.starts_at
    AND NEW.ends_at = OLD.ends_at
    AND NEW.status = OLD.status
    AND NEW.hold_expires_at IS NOT DISTINCT FROM OLD.hold_expires_at
  THEN
    RETURN NEW;
  END IF;

  IF NEW.ends_at <= NEW.starts_at THEN
    RAISE EXCEPTION 'Appointment must end after it starts';
  END IF;

  SELECT shop_id INTO svc_shop FROM public.services WHERE id = NEW.service_id;
  IF svc_shop IS NULL OR svc_shop <> NEW.shop_id THEN
    RAISE EXCEPTION 'Selected service does not belong to this shop';
  END IF;

  IF NEW.provider_id IS NOT NULL THEN
    SELECT shop_id INTO prov_shop FROM public.providers WHERE id = NEW.provider_id;
    IF prov_shop IS NULL OR prov_shop <> NEW.shop_id THEN
      RAISE EXCEPTION 'Selected provider does not belong to this shop';
    END IF;
  END IF;

  IF public.booking_occupies_slot(NEW.status, NEW.hold_expires_at) THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('shop:' || NEW.shop_id::text, 0));

    SELECT count(*) INTO active_providers
    FROM public.providers p
    WHERE p.shop_id = NEW.shop_id
      AND p.is_active;

    SELECT count(*) INTO occupancy_count
    FROM public.bookings b
    WHERE b.shop_id = NEW.shop_id
      AND b.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND public.booking_occupies_slot(b.status, b.hold_expires_at)
      AND b.starts_at < NEW.ends_at
      AND b.ends_at > NEW.starts_at;

    IF occupancy_count >= GREATEST(active_providers, 0) THEN
      RAISE EXCEPTION 'No providers are free at that time';
    END IF;

    IF NEW.provider_id IS NOT NULL THEN
      SELECT count(*) INTO conflict_count
      FROM public.bookings b
      WHERE b.provider_id = NEW.provider_id
        AND b.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
        AND public.booking_occupies_slot(b.status, b.hold_expires_at)
        AND b.starts_at < NEW.ends_at
        AND b.ends_at > NEW.starts_at;
      IF conflict_count > 0 THEN
        RAISE EXCEPTION 'That time slot is already booked for this provider';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 4. Remove a person's name and contact details from shop records, in one
-- transaction, before their login is deleted. Matches by account and by email,
-- since survey invites and feedback for walk-ins carry only an email.
CREATE OR REPLACE FUNCTION public.anonymize_customer_records(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_bookings integer;
  v_feedback integer;
  v_invites_deleted integer;
  v_invites_cleared integer;
  v_notes integer;
BEGIN
  SELECT lower(email) INTO v_email FROM auth.users WHERE id = p_user_id;

  UPDATE public.bookings
  SET customer_id = NULL, customer_name = NULL, customer_phone = NULL, notes = NULL
  WHERE customer_id = p_user_id;
  GET DIAGNOSTICS v_bookings = ROW_COUNT;

  UPDATE public.customer_feedback
  SET customer_id = NULL, customer_name = NULL, customer_email = NULL
  WHERE customer_id = p_user_id
    OR (v_email IS NOT NULL AND lower(customer_email) = v_email);
  GET DIAGNOSTICS v_feedback = ROW_COUNT;

  -- Unsent invites must never go out; sent ones stay for response-rate stats.
  DELETE FROM public.survey_invites
  WHERE email_status <> 'sent'
    AND (customer_id = p_user_id OR (v_email IS NOT NULL AND lower(customer_email) = v_email));
  GET DIAGNOSTICS v_invites_deleted = ROW_COUNT;

  UPDATE public.survey_invites
  SET customer_id = NULL, customer_name = NULL, customer_email = ''
  WHERE customer_id = p_user_id
    OR (v_email IS NOT NULL AND lower(customer_email) = v_email);
  GET DIAGNOSTICS v_invites_cleared = ROW_COUNT;

  DELETE FROM public.client_notes WHERE customer_id = p_user_id;
  GET DIAGNOSTICS v_notes = ROW_COUNT;

  RETURN jsonb_build_object(
    'bookings', v_bookings,
    'feedback', v_feedback,
    'invites_deleted', v_invites_deleted,
    'invites_cleared', v_invites_cleared,
    'client_notes', v_notes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.anonymize_customer_records(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.anonymize_customer_records(uuid) TO service_role;
