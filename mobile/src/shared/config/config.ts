/**
 * Runtime configuration.
 *
 * Development on a physical phone uses `adb reverse tcp:5080 tcp:5080`, so the device reaches the API that
 * runs on the developer machine at localhost. Release builds must point at the deployed API (HTTPS only).
 */
export const config = {
  apiBaseUrl: __DEV__ ? 'http://localhost:5080' : 'https://api.noor.app',
  requestTimeoutMs: 15_000,
} as const;

/**
 * Feature flags (ADR-018/D-19/D-20). Static for now; Phase 1+ moves them to remote config (`GET /api/v1/app/config`).
 * A flag only hides an approved design element whose feature is postponed or not configured; it never changes it.
 */
export const featureFlags = {
  /**
   * Tasmee' (ADR-040): the segment on 04 and screens 33–38. The button on 06/43 and the profile section (27) stay
   * hidden until they are built.
   */
  tasmee: true,
  /** Google sign-in on screen 31. Off until the OAuth client ids exist (Identity:Google:ClientIds). */
  googleSignIn: false,
  /** Apple sign-in on screen 31. Deferred to the iOS release (D-20). */
  appleSignIn: false,
  /** "Forgot password" on screen 31. Its flow (M8) has no approved design yet (Phase 4). */
  passwordReset: false,
} as const;
