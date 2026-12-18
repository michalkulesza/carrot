# Apple sign-in: ask before creating an account

Status: API and mobile parts built; needs a new app build and a check on a real iPhone.

## Problem

An Apple login that matches no account (typically Hide My Email) silently creates a second, empty one.

## Flow

1. The new build sends `confirm_new_account: true` to `POST /api/auth/apple`. Builds that don't send
   it keep today's behaviour exactly (account created straight away).
2. A match by Apple ID, or by an email **Apple says is verified**, signs in as today.
3. No match: nothing is created. The response is `{"status": "account_choice", "pending_token",
   "email", "can_create"}` with no session. `can_create` is false when Apple shared no verified email.
4. The app shows one screen: **Create a new account** (one tap), or sign in to the existing account by
   email code or Google.
   - Create: `POST /api/auth/apple/complete-signup {pending_token}` then the usual name step, with the
     name Apple gave prefilled.
   - Existing account: after signing in the app asks whether to link Apple, then calls
     `POST /api/users/me/apple/connect-pending {pending_token}`.
5. Settings (iOS) has "Sign in with Apple": `POST /api/users/me/apple/connect` with a fresh Apple login.

## Pending login

Table `pending_apple_logins`, one row per Apple ID (a new attempt replaces the old one): SHA-256 of the
random token, Apple ID, verified email, name, encrypted Apple refresh token, created and expiry times.
30 minutes, single use: the row is locked, used and deleted in one transaction.

The authorization code is exchanged up front because it dies after 5 minutes, and the refresh token is
needed to revoke access when the account is deleted (App Store rule). It is encrypted with a key derived
from the server secret and the pending token. Only the phone has that token, so the stored value can't be
read from the database, even with the server secret. No raw token is stored.

Expired rows are deleted on every insert and by an hourly task in the API.

## Linking rules

- `complete-signup` never attaches to an existing account by email: if one with that email appeared in
  the meantime it answers 409 `ACCOUNT_EXISTS`. Only `POST /api/auth/apple` keeps today's rule of signing
  in and linking an account whose email equals an **Apple-verified** email.
- Never by email alone. The caller must be signed in, and must have proved it recently: either the
  session started after the pending login was created (they just signed in), or they give the account
  password / an emailed code (`apple_link`). A stolen session alone cannot add an Apple ID.
- Settings shortcut (only for a person already signed in to that account): if Apple's verified email equals the account email, it links at once, the same
  rule Google linking uses. Otherwise `connect` answers `{"status": "reauth_required",
  "pending_token"}` and the app asks for the password or an emailed code, then calls
  `connect-pending`.
- An Apple ID linked to another account: 409 `APPLE_LINKED_ELSEWHERE`. Account already has a different
  Apple ID: 409 `APPLE_ALREADY_CONNECTED`. Linking the same one again succeeds.
- Failed linking doesn't use up the pending token; wrong codes and passwords are capped as elsewhere.

## Deploy

`create_all` creates the new table at startup. Nothing existing is changed. The API and the worker both
run `create_all` when they start, so both now take the same transaction-level advisory lock first;
otherwise starting together could make one of them fail with "already exists" and restart.

## Out of scope

Disconnecting Apple; Google sign-in (which creates accounts the same way).
