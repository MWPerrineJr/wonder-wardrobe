-- validate_booking() calls this on every new booking and status change, but the hosted
-- database never got it: supabase/migrations/20260901203000 holds it, and Lovable applied
-- its own version of that change instead. Without it no booking can be saved.
-- The same definition as there, so a database that has it doesn't change.
CREATE OR REPLACE FUNCTION public.booking_occupies_slot(
  p_status public.booking_status,
  p_hold_expires_at timestamptz
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT p_status IN ('pending', 'confirmed')
    AND (p_hold_expires_at IS NULL OR p_hold_expires_at > now());
$$;
