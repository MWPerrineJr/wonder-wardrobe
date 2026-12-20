-- Bookings hold prices, payments and refunds. Until now a signed-in customer could
-- insert one through the Data API marked "paid" at any price, and a customer or shop
-- could cancel one without the refund that goes with it. Only the app's server
-- (service role) writes bookings from here on; reading them is unchanged.
--
-- The app version that books through the server must be published first: older
-- versions write as the signed-in user and would be refused.
REVOKE INSERT, UPDATE, DELETE ON public.bookings FROM anon, authenticated;
