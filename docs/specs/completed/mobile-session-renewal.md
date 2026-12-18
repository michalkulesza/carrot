# Mobile session renewal

Status: implemented and tested in code; still to try on a real iPhone with a new build.

## Problem

Mobile bearer tokens last 30 days and are never renewed, so even daily users are signed out every
30 days. Separately, `AuthContext` shows the sign-in screen when the launch-time `getMe()` fails for
any reason (offline, 5xx, keychain still locked), although the stored token is fine.

## Decisions

- **Renewal:** `POST /api/auth/renew-session`, authenticated by the bearer header only (a cookie is
  never enough). Returns `{access_token, token_type}`; `access_token` is null while the token is too
  fresh to be worth replacing (less than one day would be gained).
- **Lifetime:** each token still lasts 30 days. A renewed token lasts `min(30 days, what is left of
  the absolute limit)`.
- **Absolute limit for mobile: 365 days** from the original sign-in. Active people sign in at most
  once a year, while a stolen token cannot be kept alive forever. Web keeps 7-day cookies, renewed
  daily, capped 30 days after sign-in, so web users do sign in again every 30 days.
- **Revocation:** nothing is stored. The renewed token copies `sub`, `tv` (token_version) and
  `auth_time` from the token that was presented, after the normal checks (signature, expiry, absolute
  limit, user exists and is active, token_version matches). A version bump that races a renewal
  therefore kills the renewed token too.
- **Web and mobile tokens are told apart** by a new `kind` claim (`bearer` / `cookie`), so a web
  cookie value can never be turned into a year-long mobile session. Tokens without `kind` (issued
  before this) count as bearer only if they were issued for the full 30 days (`exp - auth_time >=
  30 days`, or no `auth_time`). Pre-existing cookies without either claim die within 7 days.
- **The old token stays valid until its own expiry**, so parallel renewals, lost responses and failed
  saves are all harmless.
- **Client:** renews after launch and when the app returns to the foreground, one request at a time,
  at most once per 12 h per token once a check succeeded. Failures are ignored and retried on the next
  foreground. All token writes go through one queue, so a renewal that finishes during logout cannot
  bring the old session back.
- **Only a 401 signs out.** On launch, any other failure keeps the token and shows the last known user
  (`auth:lastUser:v1` in AsyncStorage, cleared on sign-out), and the profile is fetched again with
  backoff and on foreground.
- **Installed builds** are unaffected: their requests, tokens and 30-day expiry do not change. They
  don't send the renewal request, so they need the new build to benefit.

## Deploy

No database change.
