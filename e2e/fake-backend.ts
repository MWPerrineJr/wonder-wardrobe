/**
 * Placeholder backend address for browser tests. Deliberately not *.supabase.co,
 * so the tests fail if the security policy stops following the configured address.
 */
export const FAKE_BACKEND_URL = "https://backend.example.test";
export const FAKE_BACKEND_PATTERN = `${FAKE_BACKEND_URL}/**`;
