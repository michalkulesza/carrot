# iOS dev app variant

Goal: development builds install as a separate iOS app next to the production app.

| | Production | Development |
| --- | --- | --- |
| Bundle ID | `com.kulesza.carrot` | `com.kulesza.carrot.dev` |
| Name | Carrot | Carrot Dev |
| URL scheme | `carrot` | `carrot-dev` |
| Share extension | `com.kulesza.carrot.ShareExtension` | `com.kulesza.carrot.dev.ShareExtension` |
| App Group | `group.com.kulesza.carrot` | `group.com.kulesza.carrot.dev` |
| Shared keychain group | `Q8L6CUF7BC.com.kulesza.carrot.shared` | `Q8L6CUF7BC.com.kulesza.carrot.dev.shared` |
| Google iOS client | `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | committed dev client ID |

The dev app gets its own App Group and keychain group so a dev build never reads or writes the
production app's pending share imports, shared auth token or timer state.

## Selecting the variant (build time)

`apps/mobile/app.config.js` wraps `app.json`. The variant is development when
`APP_VARIANT=development`. That variable is set by:

- the `development` profile in `eas.json` (`env.APP_VARIANT`), and
- the `ios` script (`expo run:ios` builds a Debug dev client and only runs on macOS).

Every other build (preview, production, `eas-build-local.mjs`) stays production and is unchanged.

## Reading the variant (run time)

- JS reads the native bundle ID with `expo-application` (`Application.applicationId`) and derives the
  App Group, keychain group and Google iOS client ID from it (`src/utils/appIdentity.ts`). It must
  not rely on `Constants.expoConfig`, because in a dev client that manifest comes from whichever
  `expo start` served it.
- Swift derives the host app bundle ID from `Bundle.main.bundleIdentifier`, dropping the last
  component inside an `.appex`, and builds the App Group and keychain group from it.
- The share extension's `CarrotAppScheme` comes from a `CARROT_APP_SCHEME` build setting set by
  the config plugin, like `CARROT_API_URL`.

## Google Sign-In

Dev builds use their own iOS OAuth client (bundle ID `com.kulesza.carrot.dev`). The client ID is
public, so it is committed as a constant in `app.config.js` (which derives the `iosUrlScheme`, the
reversed client ID `com.googleusercontent.apps.<id>`) and in `src/utils/appIdentity.ts` (used by
`googleAuth.ts` when `IS_DEV_APP`). Production keeps `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`.

- Dev client: `596430855267-4dps2d9illdb0hfa3dd1i5dd1u6aheiq.apps.googleusercontent.com`
- The API accepts the dev client as a token audience via `GOOGLE_IOS_DEV_CLIENT_ID`.

## API

- Google: `google_ios_dev_client_id` (defaults to the committed dev client ID, env
  `GOOGLE_IOS_DEV_CLIENT_ID` overrides) is added to the accepted audiences.
- Apple: `APPLE_DEV_BUNDLE_ID` (default `com.kulesza.carrot.dev`) is also accepted as the identity
  token audience; the authorization code exchange uses the token's own audience as `client_id`.
- APNs: unchanged. Pushes use `APNS_BUNDLE_ID` as topic, so a local API that serves the dev app
  sets `APNS_BUNDLE_ID=com.kulesza.carrot.dev`. Per-device topics are out of scope.

## Out of scope

- A distinct dev app icon.
- Android variants.
