-- One barber per shop (spec R7). An owner can write to providers directly, so the database
-- refuses a second one taking bookings. Former ones stay, for past appointments and sales.
-- It fails, changing nothing, if a shop has two: a person decides who stops, not this file.
-- The live database had none on 2026-12-31.
CREATE UNIQUE INDEX IF NOT EXISTS providers_one_active_per_shop
  ON public.providers (shop_id) WHERE is_active;
