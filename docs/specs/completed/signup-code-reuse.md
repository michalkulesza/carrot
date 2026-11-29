# Signup: reuse a still-valid code, resume pending signup

Status: complete

## Problem
- `POST /api/auth/request-signup-code` (`services/api/src/api/routes/signup.py`) deletes the pending code and emails a new one whenever it is called more than 60s after the last one. A user who registers, closes the app and registers again gets a second email, and the code from the first email stops working.
- Clients only persist a pending signup *after* the code is verified (mobile SecureStore / web localStorage `pk_pending_signup`, holding `{ email, token }`). Closing the app on the verify screen loses the flow.

## Behaviour
### API: `POST /api/auth/request-signup-code`
- Body becomes `{ email: string, resend?: boolean }` (default `false`).
- The account-exists checks are unchanged.
- **Reuse:** if a `PendingSignup` row exists for the email that has not expired (`expires_at > now`) and is not locked (`attempts < 5`), and `resend` is false: don't create, delete or email anything. Return `{ "detail": "ok", "code_pending": true }`.
- **Resend** (`resend: true`): keep the existing 60s cooldown. Within 60s of `created_at`, return `{ "detail": "ok", "code_pending": true }` without sending. Otherwise replace the code and send a new one, returning `{ "detail": "ok", "code_pending": false }`.
- **No usable row** (none, expired or locked): create a new code and send it, returning `code_pending: false`. This is today's behaviour.
- Codes stay hashed, and the same code is never re-emailed.
- Add pytest coverage in `services/api/tests/` for:
  - new code
  - reuse while valid (no email sent)
  - expired code is replaced
  - locked code is replaced
  - resend inside the cooldown
  - resend after the cooldown
  - account exists
  - the old code still verifies after a reuse

  Mock `send_verification_code`, following existing test patterns.

### Shared client (`packages/shared/src/api/client.ts`)
- `requestSignupCode(email, options?: { resend?: boolean })` returns `{ codePending: boolean }`.
- Update both apps' `AuthContext`s to the new signature.

### Clients (mobile `apps/mobile` and web `apps/web`; keep them in parity)
- **Persist on request:**
  - After a successful request, save `{ email, token: null }` to `pk_pending_signup`, using the same key and the same storage as today.
  - On launch, restore it: an email with a null token → resume at verify; with a token → complete-profile, as now.
  - Mobile already redirects there from outside `(auth)` (`app/_layout.tsx`).
  - Update the `PendingSignup` types so `token` can be null.
- **Register screen:** go to verify as today. If `codePending` is true, the verify screen shows an info line "We already sent a code to {{email}}. Check your inbox." Pass it via auth state, not a URL param. The line replaces the normal "we sent a code" copy while shown.
- **Verify screen:**
  - Resend calls `requestSignupCode(email, { resend: true })` and keeps the existing cooldown UI.
  - Add a "Use a different email" text button. It clears the pending signup (state + storage) and returns to Register.
- **Clearing:** clear the pending signup on complete-signup (as now), on "Use a different email", and when the verify call returns `SIGNUP_CODE_EXPIRED` or `SIGNUP_CODE_TOO_MANY_ATTEMPTS`. In those two cases keep the error message, and let Resend issue a fresh code.
- **Translations:** new strings go in all 7 locales (`packages/shared/src/locales/*.json`: en, pl, de, fr, es, it, pt). Reuse existing keys where possible.
- **Repeated taps:** Continue, Resend and "Use a different email" must be safe to tap repeatedly. Keep the existing submitting and cooldown guards.

## Out of scope
- Rate limiting beyond the existing cooldown.
- Changing code length or lifetime.

## Done when
- The API tests pass.
- The mobile and web typechecks pass.
- Register → close the app → reopen lands on verify, and the first email's code works.
- Registering again with the same email sends no second email and shows the "already sent" line.
- Resend sends a fresh code after the cooldown.
- "Use a different email" works.
