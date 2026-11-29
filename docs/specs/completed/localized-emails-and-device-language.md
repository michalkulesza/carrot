# Localized emails + mobile follows the device language

Status: complete

## 1. Mobile app follows the device language
Today `apps/mobile/src/i18n.ts` always starts in `en` and switches only to a language saved from Settings (`pk-language` in AsyncStorage). Web already detects the browser language.

- Add `expo-localization`. Install it with `npx expo install expo-localization` in `apps/mobile`, and read the Expo SDK 56 docs at https://docs.expo.dev/versions/v56.0.0/sdk/localization/ before writing code.
- **Language at startup:**
  - A saved choice from Settings wins.
  - Otherwise use the device's first preferred language (`getLocales()[0].languageCode`), passed through `resolveSupportedLocale` (`@carrot/shared/supportedLocales`).
  - Fall back to `en`.
- `getLocales()` is synchronous, so initialise i18next with the device language straight away. The first render must not flash English for a Polish phone. The saved choice (async) still overrides it afterwards.
- **Per-app language in iOS Settings:** declare the 7 supported localizations (en, pl, de, fr, es, it, pt) in `app.json`, using the mechanism the SDK 56 docs recommend (`CFBundleLocalizations` via `ios.infoPlist` and/or the `expo-localization` config plugin). Then Settings → Carrot → Language appears. When the user changes it there, iOS restarts the app and `getLocales()` reflects the choice.
- Don't change the in-app language picker's behaviour.
- This adds a native module, so it needs a new build. Note that in the report.

## 2. Localized transactional emails (`services/api`)
- **String catalog:** add one for emails in 7 languages, next to `services/email.py`. Follow the style of `PUSH_STRINGS` / `localize` in `services/push.py`. Write natural, idiomatic translations for each language.
- **`resolve_email_language(code: str | None) -> str`:** normalise values like `pl-PL` / `pt_BR` to the base code, keep only the 7 supported codes (`SUPPORTED_LANGUAGE_CODES` in `services/extraction_v2/language.py`), and default to `en`.
- **`send_verification_code(to, code, language)`:**
  - Subject: localized "{code} is your Carrot verification code". The code goes in the subject so iOS Mail can offer it for autofill and it shows in notification previews.
  - HTML: put a localized "Your verification code is" label directly before the code block. Keep the existing layout, the 15-minute expiry line and the ignore line, all localized.
  - Plain text: the same content.
- **`send_household_invitation(to, household_name, inviter, language)`:**
  - Localize the subject and body.
  - **HTML-escape** `household_name` and `inviter` in the HTML (`html.escape`). Today they are interpolated raw.
  - Plain text needs no escaping.

### Which language is used
- **Signup code** (`routes/signup.py`, `POST /api/auth/request-signup-code`): add an optional `locale: str | None` to the request body.
  - Use it on both the send and the resend path.
  - Keep the existing `resend` / `code_pending` behaviour exactly as it is. That work is uncommitted in the tree; build on it.
- **Existing-account code** (`routes/auth.py`, the other `send_verification_code` caller): use the user's `UserPreferences.language`, falling back to `en`.
- **Household invitation** (`routes/households.py` `invite_user`): use the invitee's `UserPreferences.language` when the invitee is an existing user, otherwise the inviter's language.

### Clients
- **Shared client** (`packages/shared/src/api/client.ts`): `requestSignupCode(email, options?: { resend?: boolean; locale?: string })` sends `locale`.
- **Mobile and web `AuthContext`s:** pass the current `i18n.language` on every signup-code request, from both Register and Resend.

### Tests (pytest, follow the patterns in `services/api/tests/test_signup_code_reuse.py`)
- `resolve_email_language`: region codes, unsupported codes, `None`.
- Verification email: the subject contains the code and is localized (spot-check pl), the HTML has the label before the code, and unsupported languages fall back to English.
- Invitation email: escapes `<script>` / `&` in the household and inviter names, and is localized.
- Signup route: forwards `locale` to `send_verification_code`.

## Out of scope
- Syncing the app language to `UserPreferences.language` on signup or login.

## Done when
- The API tests pass.
- The mobile and web typechecks pass.
- On a new build, a Polish-language iPhone opens Carrot in Polish, and Settings → Carrot → Language lists the 7 languages.
- The signup code email arrives in the app's language with the code in the subject.
