-- An owner could link anyone's login to a provider in their own shop. That put the shop on
-- the other person's schedule page and showed when they are busy on Google Calendar. Signed-in
-- users may now only link their own login. The server (no auth.uid()) is not limited, so a
-- staff invitation that the person accepts can be added later.
CREATE FUNCTION public.restrict_provider_login_link()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS NULL OR NEW.user_id = auth.uid() THEN
    RETURN NEW;
  END IF;
  -- Staff linked before this rule keep their login when the owner edits them.
  IF TG_OP = 'UPDATE' AND NEW.user_id = OLD.user_id THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'You can only link your own login to a provider';
END;
$$;

REVOKE ALL ON FUNCTION public.restrict_provider_login_link() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER providers_restrict_login_link
BEFORE INSERT OR UPDATE ON public.providers
FOR EACH ROW EXECUTE FUNCTION public.restrict_provider_login_link();
