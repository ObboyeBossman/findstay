/**
 * Temporary toggle while owner identity verification (Ghana Card / NIA) is bypassed.
 * Mirrors `findstay.verification.require-owner-approval` on the API (defaults to `false`).
 * Set `VITE_REQUIRE_OWNER_VERIFICATION=true` to re-enforce owner approval before submitting.
 * Submitted properties still wait for admin approval before going live.
 */
export const REQUIRE_OWNER_VERIFICATION =
  import.meta.env.VITE_REQUIRE_OWNER_VERIFICATION === 'true';
