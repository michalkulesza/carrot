# Web: email-code sign-in (password optional)

Status: ☑ implemented (browser check pending) · Branch: `web-redesign`

## Context

Mobile signs in with a 6-digit email code (plus Google / Apple); web signs in with email +
password (plus Google) and its signup ends with "set a password". Accounts created on mobile with
a code (or Apple) have no password, so they cannot sign in on web at all. The backend code flow
already exists and is used by mobile (`routes/signup/request_email_code.py`,
`verify_email_code.py`, `verify_signup_code.py`, `complete_signup.py`).

## Decisions (user)

Option **B — code first, password optional**:

| Topic | Decision |
| --- | --- |
| Sign in (`/login`) | Default: enter email → "Email me a code" → 6-digit code screen (reuse the existing web OTP input from `/verify`) → signed in. Small secondary link "Use password instead" shows the current email + password form (keeps the showcase/demo account and password users working). Google stays. |
| New email at sign-in | Same as mobile: verifying a code for an unknown email continues into signup (`signup_required`) → `/complete-profile`. No account enumeration: the request step responds the same whether or not the email exists. |
| Sign up (`/register` → `/verify` → `/complete-profile`) | Drop the password from `/complete-profile`; keep the optional nickname. Server must accept signup without a password (check `complete_signup.py`; mobile path presumably already does). Step indicator / copy updated accordingly. Consider merging `/register` into the code flow if it becomes identical — keep routes working (redirects) either way. |
| Settings | Keep "Set password" / "Change password" (already built in web-settings-redesign). |
| Session | Web must end up with the same cookie session the password login sets (the code-verify endpoints already return the cookie for web — confirm). |
| Rate limits / errors | Reuse existing limits and error codes (429 → "Too many attempts, try again later", wrong/expired code, resend countdown as on `/verify`). Repeat-submit safe. |

## Tasks

- ☑ C1 Backend: confirm code sign-in sets the web cookie; allow signup completion without password; tests
- ☑ C2 `/login`: email → code flow, "Use password instead" link, Google
- ☑ C3 Signup: drop password from `/complete-profile`, adjust steps/copy, keep old routes working
- ☑ C4 Locales (7), dark mode, hover/focus, keyboard
- ☑ V pytest, tsc (web/shared/mobile), web tests, browser check if possible

## Implementation notes

- C1: no backend change needed. `verify-signup-code` (used by web) and `verify-email-code` already sign in existing accounts via `issue_auth_response` (bearer + web cookie, covered by `test_signup_code_reuse` / `test_email_code_auth`), and `complete-signup` already accepts a missing password (`has_password=False`, covered by `test_complete_signup_without_password_generates_one`). Request endpoints answer identically for known/unknown emails.
- C2: `/login` defaults to code mode (email, "Email me a code"), calls `requestSignupCode`, then navigates to `/verify` with router state `{ origin: 'login', next }`. A text toggle switches to the password form and back. Google unchanged. `/register` stays (still the explicit sign-up entry).
- C3: `/verify` reads `origin`: from login it hides the 3-step indicator, "Use a different email" returns to `/login`, and sign-in goes to `next`; new emails continue to `/complete-profile` (step 3 of 3, nickname only, no password; Create always enabled). `AuthContext.completeSignup(nickname?)` no longer takes a password. `/register` and `/verify` routes unchanged.
- Decision: origin lives in router state only, so a reload on `/verify` falls back to the register-style screen; acceptable.
- C4: new keys `auth.emailMeCode`, `usePasswordInstead`, `useCodeInstead`, `codeLoginHint` in 7 locales; `completeProfileSubtitle` reworded (no password).
- Unused now: `PasswordStrength` component remains (Settings may use it); old password-related auth keys left in place.
