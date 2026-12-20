-- A shop lists its staff by name; they don't need an account to be booked. Every
-- check on providers.user_id compares it with auth.uid(), so a provider with no
-- login matches nobody.
ALTER TABLE public.providers ALTER COLUMN user_id DROP NOT NULL;
