# Sign in & onboarding — photo (L1 + A2)

Status: in progress (branch `feat/auth-photo-onboarding`)

Source design: `Mobile - Auth.dc.html` → "Sign in & onboarding — photo (L1 + A2)" (dark glass, picked) and
"Sign in & onboarding — photo, light glass (alternative)". The card uses **light glass when the phone is in light
mode and dark glass in dark mode** (`useResolvedColorScheme()`). The landing page has no card and looks the same in both.

Passwordless: sign-in = sign-up. Email → 6-digit code. Existing users are signed in after the code; new users continue
to the Name step. Photo asset: `apps/mobile/assets/auth/landing-1.jpg` (only one for now — code must take an array so
more photos / a slideshow can be added later).

## Flow

```
first launch ──> Landing (L1) ──Get started / Sign in──> Welcome (A2)
later launches / after logout ───────────────────────> Welcome (A2)
Welcome ──Continue with Google──> signed in (new Google user → Name)
Welcome ──Continue with email──> Email ──Send me a code──> Code
Code ──existing account──> signed in → app
Code ──new account──> Name (nickname + household: start new | join with code | accept pending invitation)
Name ──> All set ──Start cooking──> app
```

- "Seen landing" flag lives in AsyncStorage (`src/storage/`), set when the user leaves the landing page.
- Apple sign-in is **out of scope** (no backend support yet) — do not render the Apple button.
- Invite *links* (deep link welcome variant) are **out of scope** — no invite-link handling exists. The "Name — invited"
  variant is driven by pending email invitations (`useHousehold().invitations`) instead.
- Old password screens (`login`, `register`) are removed from mobile. The web app keeps its password flow; backend
  password endpoints stay.

## Backend contract (additive, `services/api/src/api/routes/signup.py`, prefix `/api/auth`)

- `POST /request-email-code` `{ email, resend=false, locale? }` → `{ detail: "ok", code_pending: bool, account_exists: bool }`.
  Same cooldown / reuse / 15-min expiry / 5-attempt rules as `request-signup-code`, same `PendingSignup` table.
  Works for existing users (incl. Google-created accounts) and new emails. Inactive users → 400 `LOGIN_BAD_CREDENTIALS`.
- `POST /verify-email-code` `{ email, code }` → existing active user: `{ status: "signed_in", access_token, token_type }`
  (+ auth cookie like complete-signup, pending row deleted); new email: `{ status: "signup_required", token }`
  (signup token, pending row kept like today). Errors: `SIGNUP_CODE_INVALID | SIGNUP_CODE_EXPIRED | SIGNUP_CODE_TOO_MANY_ATTEMPTS`.
- `POST /complete-signup`: `password` becomes optional; when absent, create the user with a random unguessable password
  (`secrets.token_urlsafe(32)`).
- Shared client (`packages/shared/src/api/client.ts`): `requestEmailCode(email, { resend?, locale? }) → { codePending, accountExists }`,
  `verifyEmailCode(email, code) → { status: 'signed_in', accessToken } | { status: 'signup_required', token }`,
  `completeSignup(token, password?: string, nickname?: string)` (password optional; send `null` when absent).
  Keep the old methods (web uses them).

## Design tokens (light / dark glass)

Add to `paletteTones` in `apps/mobile/src/theme/colors.ts` (pairs are `[light, dark]`):

| key | light | dark |
|---|---|---|
| glassFill | `rgba(255,255,255,0.66)` | `rgba(22,17,13,0.62)` |
| glassBorder | `rgba(255,255,255,0.85)` | `rgba(255,255,255,0.14)` |
| glassShadow | `rgba(40,20,5,0.45)` | `rgba(0,0,0,0.6)` |
| glassInk | `#1C1C1E` | `#FFFFFF` |
| glassTextSecondary | `#6B625B` | `rgba(255,255,255,0.7)` |
| glassTextTertiary | `#7D746D` | `rgba(255,255,255,0.55)` |
| glassPlaceholder | `#A39A92` | `rgba(255,255,255,0.45)` |
| glassControl (back button) | `rgba(28,28,30,0.07)` | `rgba(255,255,255,0.12)` |
| glassFieldFill | `rgba(255,255,255,0.78)` | `rgba(255,255,255,0.08)` |
| glassFieldBorder | `rgba(28,28,30,0.12)` | `rgba(255,255,255,0.18)` |
| glassOutlineFill (Google button) | `rgba(255,255,255,0.75)` | `rgba(255,255,255,0.06)` |
| glassOutlineBorder | `rgba(28,28,30,0.1)` | `rgba(255,255,255,0.22)` |
| glassDisabledFill | `#EFEBE6` | `rgba(255,255,255,0.14)` |
| glassDisabledText | `#7D746D` | `rgba(255,255,255,0.5)` |
| glassLink | `#A9521D` | `#F3A673` |
| glassError | `#B3261E` | `#FFB4AB` |
| glassErrorFill | `#FDECEA` | `rgba(179,38,30,0.22)` |
| glassCodeFill | `#F7F5F2` | `rgba(255,255,255,0.08)` |
| glassCodeRing (empty) | `#E3DAD0` | `rgba(255,255,255,0.18)` |
| glassCodeRingFilled | `#D6CEC5` | `rgba(255,255,255,0.4)` |
| glassChoiceFill | `#FFFFFF` | `rgba(255,255,255,0.06)` |
| glassChoiceBorder | `#E3DAD0` | `rgba(255,255,255,0.18)` |
| glassChoiceSelectedFill | `#FCEBDD` | `rgba(207,101,40,0.28)` |
| glassAction (primary on glass, both modes) | `#CF6528` | `#CF6528` |
| glassAvatarRing | `#FFFFFF` | `#2A211B` |

Fixed (not themed): photo scrims — landing `['rgba(0,0,0,0.35)' 0, 'rgba(0,0,0,0)' .22, 'rgba(0,0,0,0)' .48, 'rgba(0,0,0,0.62)' 1]`;
blurred steps `['rgba(0,0,0,0.45)' 0, 'rgba(0,0,0,0.05)' .35, 'rgba(0,0,0,0.3)' .7]` → `theme/gradients.ts`. Text on photo is white with a soft text shadow.

Typography additions (`theme/typography.ts`): `displayTitle` 42/44 800 −0.03em (landing "One app to / save."),
`wordmark` 26/30 800 −0.03em, `codeDigit` 26/32 700 tabular, `legal` 12/16 400. Reuse existing `recipeTitle` (28/700 card
title), `sheetTitle` (20/700 step title), `screenTitle` (22/700 "You're in!"), `subtitle` (15), `meta` (14), `caption`
(13 caps labels), `buttonLarge` (17/600), `rowTitle`/`countLabel` where they fit.

Shape/spacing: card inset `sheetInset` (8) from screen edges, card radius `radius.sheet` (36), card padding 24 top / 20
sides & bottom, gap 12 between blocks, 8 between stacked buttons; buttons 54 tall (`size="xl"`), radius 18
(`radius.option`); inputs 54 tall radius 16 (add `radius.field = 16`); code boxes 60 tall radius 14 (`radius.control`),
gap 8; back button 40 round; brand tile 40 radius 12 (`radius.thumb`) at left 20 / top = safe-area + 22; side margin 20.
Snap anything off the 4-pt scale to it.

## Reusable components (all in `apps/mobile/src/components/ui/`, exported from `index.ts`)

- `Button` — add `surface?: 'default' | 'glass'` (glass swaps colours to glass tokens: primary = glassAction + white,
  disabled = glassDisabledFill/Text), new variants `contrast` (glassInk bg / inverse text) and `outline`
  (glassOutlineFill + 1.5 glassOutlineBorder), `radiusKey?: RadiusKey`, `leading?: ReactNode` (custom icon e.g. Google G),
  `trailingIcon?: SFSymbol` (landing arrow). Animate bg colour change on enable/disable (200 ms).
- `IconButton` — add a `glass` variant (glassControl fill, glassInk icon) for the back chevron.
- `GlassCard` — BlurView (`light` tint in light mode, `dark` in dark) + glassFill + hairline glassBorder + glassShadow,
  radius 36, entrance: translateY 40 → 0 + fade, 350 ms `settleEasing`; inner children laid out with `layout` transition
  so the card height animates when content appears/disappears. Respect reduced motion (`useMotion`).
- `TextField` — `variant: 'default' | 'glass'`, 54 tall, radius 16, 1.5 border that turns `glassAction` on focus
  (animated), optional `label` (caption style) and `error` text; forwards ref and all TextInput props.
- `CodeInput` — 6 boxes over one hidden `TextInput` (`textContentType="oneTimeCode"`, `number-pad`), blinking caret
  in the active box (2×28, glassAction, 1 s step), digits pop in (scale .6 → 1, 180 ms), `error` state = glassErrorFill +
  glassError ring + horizontal shake + error haptic; `variant: 'default' | 'glass'`.
- `ChoiceCard` — radio tile (min 76 tall, radius 18, 1.5 border, title 15/700 + subtitle 13), selected = glassChoiceSelectedFill
  + glassAction border (animated cross-fade), `accessibilityRole="radio"`. A `ChoiceGroup` lays two out in a row.
- `Avatar` (`src/components/Avatar.tsx`) — add optional `ring` (3 px glassAvatarRing). New `AvatarStack` (overlap −10).
- `PhotoBackdrop` — full-screen `expo-image` from a `photos` array, `mode: 'landing' | 'blurred'`; landing runs a Ken Burns
  loop (scale 1 → 1.1, translate −2%/−1.5%, 16 s, alternate, ease-in-out); blurred = blurRadius ≈ 6 on a 1.04 scaled
  image; mode change cross-fades (no remount). Story progress bars only when `photos.length > 1`.
- `BrandMark` — white 40 tile with the orange bookmark glyph (react-native-svg path
  `M7 3.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V4.5a1 1 0 0 1 1-1z`, stroke `#CF6528` 2.4) + "carrot" wordmark, white + text shadow.
- `RotatingWord` — cycles words every 4 s: enter from −28 px above with fade, exit +28 px down with fade.

## Screens (`apps/mobile/src/screens/auth/`, routes in `apps/mobile/app/(auth)/`)

`(auth)/_layout.tsx` renders `PhotoBackdrop` + `BrandMark` **once** behind a transparent native Stack
(`contentStyle: transparent`, `animation: 'fade'`), so the photo and logo persist across steps; backdrop mode is
`landing` on the landing route and `blurred` elsewhere. Status bar light. Each step renders only its `GlassCard`
anchored to the bottom inside a `KeyboardAvoidingView behavior="padding"`.

Routes: `index` (decides landing vs welcome from the flag), `landing`, `welcome`, `email`, `verify`, `name`, `all-set`.
Root `_layout.tsx` redirects signed-out users to `/(auth)` (not `/(auth)/login`), keeps the pending-signup resume
redirects (`verify` / `name`), and must **not** bounce a freshly signed-up user out of `(auth)` while onboarding is in
progress (add an `onboarding` flag to `AuthContext`, cleared by "Start cooking" / `finishOnboarding()`).

1. **Landing** — "One app to" + rotating verbs (save. organise. plan. shop. cook. share.), primary "Get started →",
   "Already have an account? **Sign in**" (underlined white link). Both go to Welcome.
2. **Welcome** — title "Every recipe you love, in one place", subtitle "Save from any site, plan the week, shop together.",
   "Continue with Google" (`outline`), "Continue with email" (primary, envelope icon), legal line with Terms / Privacy
   links (open existing URLs if the app has them; otherwise plain text).
3. **Email** — back button + "Continue with email", body "No password to remember — we'll email you a 6-digit code each
   time you sign in. New here? Same steps.", email `TextField`, "Send me a code" (disabled until valid email).
4. **Code** — back + "Check your email", "Code sent to **email** · Change", `CodeInput`, error line "That code didn't work.
   Check it or resend.", "Verify" (enabled at 6 digits; auto-submit at 6 is fine), "Didn't get it? Resend" /
   "Resend in 0:SS" (60 s cooldown matching the backend).
5. **Name** — 56 orange initials avatar (live from the nickname) + "You're in! 🎉" / "Two quick things and you're cooking.",
   "YOUR NAME" field, then either "YOUR HOUSEHOLD" `ChoiceGroup` (Start new — Your own household | Join — With an invite
   code; Join reveals an animated invite-code field, uppercase) or, when there are pending invitations, "YOU'RE INVITED"
   card(s) (household avatar + name + "X invited you") with "Start my own household instead". CTA label: "Start cooking"
   / "Join household" / "Join <name>". Start new creates a household named via an i18n key (`"{{name}}'s kitchen"`).
6. **All set** — avatar stack of household members (fallback: just the user), green tick that pops in (spring
   overshoot), "You're all set, <name>", "You joined **<household>**…" / created copy, "Start cooking" (finishes
   onboarding), text link "Turn on notifications for the meal plan" (requests permission; hidden if already granted).

Every string through `t()`, keys added to all 7 locales in `packages/shared/src/locales/*.json`.
Every action guarded against repeated taps (Button already guards async presses; screens must also ignore duplicate
submits and the backend tolerates resends).

## Done when
- Backend tests pass (new tests for request/verify-email-code + passwordless complete-signup).
- `pnpm` typecheck passes for mobile and shared; no unused code left in touched files.
- `apps/mobile/DESIGN.md` gains a short "Auth & onboarding" section describing the glass card, tokens and components.
