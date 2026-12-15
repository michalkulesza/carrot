# Sign in & onboarding — variant A (aligned with the app)

Status: in progress (branch `feat/auth-photo-onboarding`)

Source design: `Mobile - Auth.dc.html` → "A · Aligned with the app". Plain themed page (white in light mode, the app's
dark background in dark mode): no photo, no card, no glass. The password screens in that design are ignored; the app is
passwordless: sign-in = sign-up. Email → 6-digit code. Existing users are signed in after the code; new users continue
to the Name step.

## Flow

```
first launch ──> Landing ──Get started / Sign in──> Welcome
later launches / after logout ───────────────────────> Welcome
Welcome ──Continue with Google──> signed in (new Google user → Name)
Welcome ──Sign in with Apple (iOS)──> signed in (new Apple user → Name)
Welcome ──Continue with email──> Email ──Send me a code──> Code
Code ──existing account──> signed in → app
Code ──new account──> Name (nickname + household: create new | join with code | accept pending invitation)
Name ──> All set ──Start cooking──> app
```

- "Seen landing" flag lives in AsyncStorage (`src/storage/`), set when the user leaves the landing page.
- Sign in with Apple (iOS only): native `AppleAuthenticationButton` (expo-apple-authentication, type `CONTINUE`,
  style black in light mode / white in dark mode, full width, 54 tall, radius 18) below the "or" divider, above "Continue with Google". Hidden on Android and when `isAvailableAsync()` is false. Wired through
  `AuthContext.loginWithApple()` like `loginWithGoogle`; repeated taps ignored via a pending ref; user cancel is silent.
  `app.json`: `ios.usesAppleSignIn: true` (entitlement `com.apple.developer.applesignin`).
- Invite *links* (deep link welcome variant) are **out of scope** — no invite-link handling exists. The "Name — invited"
  variant is driven by pending email invitations instead: signed-in users (Google/Apple) read them from `useHousehold().invitations`;
  new email sign-ups have only a signup token at Name, so they fetch via `POST /api/auth/signup-invitations` `{token}`
  (same `InvitationOut[]` shape as `GET /api/invitations`, matching pending rows by `invited_email` with no `invited_user_id`).
  `complete-signup` claims those rows before `acceptInvitation` runs.
- Old password screens (`login`, `register`) are removed from mobile. The web app keeps its password flow; backend
  password endpoints stay.

## Backend contract (additive, `services/api/src/api/routes/signup.py`, prefix `/api/auth`)

- `POST /request-email-code` `{ email, resend=false, locale? }` → `{ detail: "ok", code_pending: bool }` (identical whether or not an account exists — no email enumeration; rate limited per IP and per email, 429 + Retry-After).
  Same cooldown / reuse / 15-min expiry / 5-attempt rules as `request-signup-code`, same `PendingSignup` table.
  Works for existing users (incl. Google-created accounts) and new emails. Inactive users → 400 `LOGIN_BAD_CREDENTIALS`.
- `POST /verify-email-code` `{ email, code }` → existing active user: `{ status: "signed_in", access_token, token_type }`
  (+ auth cookie like complete-signup, pending row deleted); new email: `{ status: "signup_required", token }`
  (signup token, pending row kept like today). Errors: `SIGNUP_CODE_INVALID | SIGNUP_CODE_EXPIRED | SIGNUP_CODE_TOO_MANY_ATTEMPTS`.
- `POST /complete-signup`: `password` becomes optional; when absent, create the user with a random unguessable password
  (`secrets.token_urlsafe(32)`).
- Shared client (`packages/shared/src/api/client.ts`): `requestEmailCode(email, { resend?, locale? }) → { codePending }`,
  `verifyEmailCode(email, code) → { status: 'signed_in', accessToken } | { status: 'signup_required', token }`,
  `completeSignup(token, password?: string, nickname?: string)` (password optional; send `null` when absent).
  Keep the old methods (web uses them).

## Apple sign-in backend (`services/api/src/api/routes/apple_auth.py`, prefix `/api/auth`)

- `POST /apple` `{ identity_token, nonce, authorization_code?, full_name? }` → `{ access_token, token_type, is_new_user }`
  (+ auth cookie), same as `POST /google`.
- Identity token verified as RS256 against Apple's JWKS (`https://appleid.apple.com/auth/keys`), `iss`
  `https://appleid.apple.com`, `aud` = `settings.apple_bundle_id` (`com.kulesza.carrot`), `exp`. The app sends SHA-256(raw
  nonce) to Apple and the raw nonce to the API; the API requires `sha256(nonce) == claims.nonce`.
- Resolution: user with `users.apple_sub == sub` → sign in; else verified token email (Apple sends it only on the first
  authorization; private relay `@privaterelay.appleid.com` addresses are accepted as normal emails) matching an existing
  user → link (`apple_sub` set) and sign in; else create the user like a new Google user (nickname from `full_name`,
  which iOS only provides on first sign-in) → `is_new_user: true` → onboarding Name step. No email and unknown sub →
  400 `APPLE_EMAIL_MISSING`; invalid token / nonce → 400 `APPLE_TOKEN_INVALID`.
- Token revocation (App Store 5.1.1(v)): when `apple_team_id` / `apple_key_id` / `apple_private_key` are configured, the
  `authorization_code` is exchanged for a refresh token stored in `users.apple_refresh_token`; account deletion revokes it
  via `https://appleid.apple.com/auth/revoke`. Both steps are best-effort and never block sign-in or deletion.

## Design tokens

No auth-specific tokens: everything maps to existing `paletteTones` (light + dark already defined).

| use | token |
|---|---|
| page | `background` |
| titles, wordmark, input text | `ink` |
| subtitles, field labels | `textSecondary` |
| divider text, legal, footnote | `textTertiary` |
| logo tile, primary button, caret, focus ring | `action` (muted: `actionDisabled`) |
| links | `actionText` |
| field / code-box fill | `card` |
| field border | `dividerStrong`; code-box ring `dividerCard`, filled `dividerStrong` |
| "or" hairlines | `dividerCard` |
| Google button | fill `popoverSurface`, 1.5 border `outlineSubtle`, text `ink` |
| errors | `error` / `errorBg` |
| invitation card, initials avatar fill | `tint`; initials `actionText`; body text `bodyOnCard` |

Typography: `recipeTitle` for step titles, `body` subtitles, `caption` field labels, `buttonLarge`, `meta`, `legal`;
`displayTitle` (landing headline), `wordmark` (30/34 800), `codeDigit`.

Shape/spacing: `screenGutter` (20) side padding, 16 gap between blocks, buttons 54 tall radius 18 (`radius.option`),
fields 54 radius 16 (`radius.field`), code boxes 60 radius 14 gap 8, peach card radius 20 with 46-ish buttons
(`size="lg"`, radius 14), logo tile 52 radius 16.

## Reusable components (`apps/mobile/src/components/ui/`)

- `Button` — `radiusKey`, `leading`, `trailingIcon`, `outline` variant (surface fill + 1.5 border), primary fades to
  `actionDisabled` when disabled, `loading` spinner.
- `TextField`, `CodeInput` — one themed look; `CodeInput` has a blinking caret, digit pop-in, error ring + shake + haptic.
- `BrandMark` — inline logo row: 52 orange tile with the white bookmark glyph + "carrot" wordmark in `ink`.
- `Avatar` (`textColor`, `ring`), `AvatarStack`, `RotatingWord`.
- Auth-only (`src/screens/auth/`): `AuthStep` (keyboard-avoiding scroll view, safe-area aware, top-aligned content,
  optional pinned footer, `underHeader` to clear the native back header), `StepHeader` (left-aligned title + subtitle),
  `AuthLink` (dark-orange link), `OrDivider`, `InlineError`, `AppleSignInButton`.

## Screens (`apps/mobile/src/screens/auth/`, routes in `apps/mobile/app/(auth)/`)

`(auth)/_layout.tsx` is a plain native Stack (`animation: 'fade'`, themed background, status bar `auto`). Back uses the
native-stack back button (transparent header, minimal display mode, tinted with `ink`) on Email and Verify only;
Landing, Welcome, Name and All set show none, and Name disables swipe-back.

Routes: `index` (decides landing vs welcome from the flag), `landing`, `welcome`, `email`, `verify`, `name`, `all-set`.
Root `_layout.tsx` redirects signed-out users to `/(auth)`, keeps the pending-signup resume redirects (`verify` / `name`),
and must **not** bounce a freshly signed-up user out of `(auth)` while onboarding is in progress (`onboarding` flag in
`AuthContext`, cleared by "Start cooking" / `finishOnboarding()`).

1. **Landing** (first launch only) — logo top-left, "One app to" + rotating orange verbs, primary "Get started →" and
   "Already have an account? **Sign in**" pinned at the bottom. Both go to Welcome.
2. **Welcome** — logo, title + subtitle, primary "Continue with email", "or" divider, Apple, "Continue with Google"
   (outline), inline error, legal line pinned at the bottom.
3. **Email** — native back, title + body, `EMAIL` field, "Send me a code" (disabled until valid).
4. **Code** — native back, "Check your email", "Code sent to **email** · Change", `CodeInput`, red alert line on error,
   "Verify" (enabled at 6 digits; auto-submits at 6), "Didn't get it? Resend code" / "Resend in 0:SS" (60 s cooldown).
5. **Name** — title + subtitle, initials avatar (live from the nickname) with caption, `NICKNAME` field. With pending
   invitations: "YOU'RE INVITED" peach card(s) (avatar, "X invited you to join Y", Decline, "Join Y"), then the invite-code
   field with an inline Join, then "Create my own household instead" (hides the invitations, revealing the primary button).
   Without: primary "Create a household", `HAVE AN INVITE CODE?` field with inline Join, footnote. Every button needs a
   non-empty nickname; the pressed button shows the spinner and the others are disabled. One submit path (`useNameSubmit`).
6. **All set** — avatar stack and green tick, "You're all set, <name>", joined / created copy, "Start cooking"
   (finishes onboarding), link "Turn on notifications for the meal plan" (hidden if already granted).

Every string through `t()`, keys in all 7 locales. Every action guarded against repeated taps.

## Done when
- Backend tests pass (request/verify-email-code, passwordless complete-signup, Apple sign-in).
- Typecheck passes for mobile and shared; no unused code left in touched files.
