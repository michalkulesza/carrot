# Web redesign: Settings page

Status: ◐ implemented, browser check pending · Branch: `web-redesign` · Status legend: ☐ todo · ◐ in progress · ☑ done

## Context

Implements the redesigned desktop Settings page from the claude.ai design project (artifact
`QoRQGAvyX7tzj94kmzCZ1a`, canvas **App – Settings**, picked option "T2, one column like mobile").
The app shell, dark mode, context menus and tokens already exist from
[web-recipes-redesign.md](web-recipes-redesign.md). Current page:
`apps/web/src/pages/SettingsPage/` (ProfileSection, StatsSection, HouseholdsSection,
ManageHouseholdModal, InvitationsSection, AllergiesSection/AllergenSection, PreferencesSection,
TimerSettingsSection, PrivacySection, DataSection, AccountSection, MyRecipesSection…). Rework it.

## Decisions

| Topic | Decision |
| --- | --- |
| Scope | Web UI + the backend account endpoints below. Mobile UI unchanged; backend changes must not break mobile (keep `PATCH /api/users/me` working for fields mobile uses, e.g. nickname). |
| Pantry staples | Not built. |
| Member diet chips | Not built. |
| Keep screen on toggles (3) | Not on web. |
| Keep ticked items in their aisle | Not built. |
| Sub-pages | Real routes with a "‹ Settings" back link: `/settings/household/:id`, `/settings/allergies`, `/settings/categories`, `/settings/my-recipes`. |
| My recipes | Button in the profile card opens `/settings/my-recipes` (existing MyRecipesSection content). |
| Report an issue / Help & feedback | One row, "Help & feedback", opens the Sentry feedback form (same as the sidebar Help menu). |
| Notifications + timer settings | Not in the design but kept, as rows in Preferences (household activity notifications toggle; existing timer settings). |
| Account | **Built:** change email, change password, disconnect Google, delete account — see Backend. |

### Implementation decisions (backend, made during build)

| Topic | Decision |
| --- | --- |
| Mobile use of `PATCH /users/me` | Mobile only sends `{nickname}` (`apps/mobile/src/api/client.ts`), so email/password are rejected with 400 `USE_ACCOUNT_ENDPOINTS`; nothing else needed. |
| Mobile `DELETE /users/me` | Mobile (and shared `deleteAccount()`) sends a bare DELETE with a bearer token and confirms by typing the email in-app. To avoid breaking shipped builds, a bearer-token DELETE with no credentials is still accepted (`_is_legacy_mobile_delete`). Web uses cookies and must send password/code. Remove this path once mobile sends credentials. |
| "Usable password" | New `users.has_password` (default false). Set on signup with a chosen password, on change/set password, and self-heals to true on any successful password login. Existing password users therefore look passwordless until their next password login and re-authenticate by email code meanwhile (safe direction). |
| Passwordless re-auth | Emailed 6-digit code to the address on file (`account_action_codes` table, one per user+purpose, hashed, 15 min, 5 attempts, single use, 60 s resend cooldown). Accounts that have a password must use it (`USE_PASSWORD`). |
| Change email, passwordless | Needs two codes (new address and current address) so a stolen session alone cannot move the account to another inbox. |
| Change email side effects | Marks verified, sets `google_account=false` (Google sign-in matches by email), notice sent to the old address. |
| Sessions after password change | JWTs are stateless, so other sessions are not invalidated (would need a token version column). Not done. |
| Disconnect Google guard | Requires `has_password` or `apple_sub`; email-code sign-in always exists server-side, but the spec guard is kept. |
| Household handover on delete | Reuses `_detach_and_notify` from `routes/households/common.py` (promotes longest-standing member, wipes empty households, orphan + thumbnail cleanup). Cross-package import, as other routes already do. |
| Wrong password status | 400 not 401 (401 makes clients sign out). Per-user limit 10 wrong guesses / 15 min. |
| Rate limits | Code requests: per IP (shared limits) + 6/h, 15/day per user. Code/password verification: per IP + 20/15 min, 60/day per user. |
| Desktop breakpoint | Same as Shopping (`DESKTOP_QUERY`, 1024px); below it the old single-page Settings stays and `/settings/*` sub-paths redirect to `/settings`. |
| Shopping categories page | New web editor (switch + up/down arrows), mirrors the mobile screen's rules. |
| Timer settings | Row in Preferences opening a modal with the existing timer section. |
| Invite code expiry | Codes don't expire server-side, so only "New code" (rotate, admin) is shown. |

## Layout (desktop, from the design)

Single centred column, 760px wide; sidebar stays while the page scrolls. Title **Settings**
(28px, 800). Section labels are small caps (11.5px, 800, letter-spacing .08em, muted). Cards are
white, 20px radius, rows 14px×18px with a 1px divider; each row: 34px rounded-square icon tile
(muted background), title (14.5px, 600) + optional sub-line (12.5px muted), right-side control
(chevron, toggle, segmented control, select, or outline button).

1. **Profile card** — 56px avatar (initials), name, email; buttons **Edit profile** (outline,
   edits nickname) and **My recipes** (orange). Below: 3 stat tiles (Recipes, Ingredients, Avg
   kcal) from the existing stats.
2. **HOUSEHOLD** — one row per household: colour tile with initials, name, sub-line
   ("Current · 3 people · 125 recipes" / "2 people · 38 recipes"); current household has
   **Manage** + ··· (menu: Leave…); others have **Switch**. Footer row: **+ New household**,
   **Join with code**. Pending invitations (existing InvitationsSection) shown above the list
   when present.
3. **KITCHEN** — Allergies & intolerances (sub-line summary, yellow "1 avoided" pill, chevron →
   sub-page); Shopping categories ("Order and which aisles you use", count, chevron → sub-page);
   Auto-apply substitutes (toggle).
4. **PREFERENCES** — Units (segmented Metric / US — map to existing unit_system values, keep
   "original" if the current UI offers it), Language (select), Week starts on (select, sub-line
   "Meal plan and Insights"), Look (segmented Light / Dark / Auto — existing theme), Household
   activity notifications (toggle), Timer settings (existing).
5. **SHOPPING LIST** — Show completed items (toggle, sub "On the shopping list").
6. **PRIVACY & DATA** — Share anonymous usage data (toggle, sub "Helps improve Carrot. No email,
   names or recipes are sent."), Export recipes (**Export CSV**), Import recipes (**Choose file**).
7. **HELP** — Help & feedback (chevron, Sentry form), Privacy policy (chevron, link).
8. **ACCOUNT** — Email (sub = address, **Change**), Password (sub "Last changed …" or "Not set",
   **Change** / **Set password**), Signed in with Google (only if linked, **Disconnect**), Log out
   (sub "Signed in as …", **Log out**), Delete account (red tile/text, sub "Removes your recipes
   and leaves all households. Can’t be undone.", red-tint **Delete account** button).

**Household sub-page**: back link, title "Household"; header card (56px colour tile, name,
"3 people · 125 recipes · current household"); **Members** card (avatar, name "(you)", role line
"Admin · can edit everything" / "Member · can add and edit recipes", ··· menu with existing
actions: promote, remove); **Invite someone** card (segmented "Link or code" / "Email"; code in
a large monospace field with **Copy** and **Share link**; "Code expires … · New code" which rotates;
Email tab uses existing invite endpoint); **Name and colour** card (name field, 7 colour swatches);
red **Leave <name>** row.

**Allergies sub-page**: EU-14 allergens as toggle chips, intolerances with a short explanation, a
yellow info banner — restyle the existing allergies UI into this layout.

**Categories sub-page**: existing shopping-categories editor (order + which aisles are used),
restyled.

Phone widths keep today's layout, as with other redesigned pages.

## Backend (account)

Move `/api/users/me` routes out of `main.py` into a `routes/users/` package (one endpoint per
file, `common.py` for shared helpers) without changing their paths.

- **Change email** — two steps: `POST /api/users/me/email/request` `{new_email, current_password?}`
  sends a 6-digit code to the new address (reuse the existing email-code machinery, rate limits and
  attempt limits; no enumeration — same response whether or not the address is taken);
  `POST /api/users/me/email/confirm` `{new_email, code}` swaps the email if still free, marks it
  verified, and sends a notice to the old address. Users with a password must give
  `current_password` in step 1; passwordless users re-verify via the code only.
- **Change / set password** — `POST /api/users/me/password` `{current_password?, new_password}`.
  `current_password` required when the user has a usable password. Store `password_changed_at`
  (new nullable column, added the same way as other columns in `main.py`'s startup migrations) and
  expose it on `UserRead` together with `has_password: bool`. Invalidate other sessions if the
  token strategy allows it cheaply; otherwise note it in the spec.
- **Close the hole**: `PATCH /api/users/me` must no longer change `email` or `password` (reject with
  400 pointing to the new endpoints). Check mobile does not rely on it for those fields; if it does,
  keep accepting password there only with `current_password`, and record the decision.
- **Disconnect Google** — `POST /api/users/me/google/disconnect`: allowed only if the user still
  has another way to sign in (usable password or Apple); else 409 with a clear code. Sets
  `google_account = false`. Idempotent.
- **Delete account** — keep `DELETE /api/users/me` but require confirmation: body
  `{current_password}` for password users, or a fresh email code (reuse request/verify) for
  passwordless users. Before deleting: for each household, if the user is the only member delete
  the household and its data; if they are the only admin and others remain, promote the
  longest-standing member. Keep the existing Apple token revoke and orphan-recipe cleanup; make
  sure orphaned thumbnails are removed via `delete_unreferenced_thumbnail`. Showcase account stays
  protected. Idempotent / safe on double submit.
- Tests for every endpoint: happy path, wrong password, rate limits, no enumeration, last-login-
  method guard, household handover, showcase protection.

Web UI for these: modals following the existing modal style. Change email: new address (+ current
password if set) → code step → success. Password: current (if set), new, confirm. Disconnect
Google: confirm dialog. Delete account: explains consequences (lists households that will be
deleted vs. handed over), asks for password or email code, then type the email to confirm; red
destructive button; on success sign out and go to the landing page.

## Conventions

Follow root/web CLAUDE.md, general.md, typescript-react-guidelines.md: Tailwind + tokens, light and
dark, hover/focus on every clickable element, repeated clicks safe (buttons disable in flight,
endpoints idempotent), all new strings in en, pl, de, fr, es, it, pt.

## Tasks

- ☑ A1 Move `/api/users/me` routes into `routes/users/`; block email/password in PATCH
- ☑ A2 Change email (request/confirm) + tests
- ☑ A3 Change/set password + `password_changed_at`, `has_password` + tests
- ☑ A4 Disconnect Google + tests
- ☑ A5 Delete account confirmation + household handover + tests
- ☑ W1 Main Settings page layout (profile, household, kitchen, preferences, shopping, privacy, help, account)
- ☑ W2 Sub-page routes: household, allergies, categories, my recipes
- ☑ W3 Account modals (email, password, Google, delete)
- ☑ W4 Dark mode pass, locales, states
- ◐ V Verify: pytest, tsc (web, shared, mobile), web tests done; browser check light + dark NOT done (Chrome extension not connected)
