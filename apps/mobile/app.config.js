const PROD_BUNDLE_ID = 'com.kulesza.carrot'
const DEV_BUNDLE_ID = `${PROD_BUNDLE_ID}.dev`
// Public OAuth client for DEV_BUNDLE_ID. Keep in sync with src/utils/appIdentity.ts.
const DEV_GOOGLE_IOS_CLIENT_ID = '596430855267-4dps2d9illdb0hfa3dd1i5dd1u6aheiq.apps.googleusercontent.com'
const GOOGLE_SIGN_IN_PLUGIN = '@react-native-google-signin/google-signin'

const reverseGoogleClientId = (clientId) => `com.googleusercontent.apps.${clientId.replace('.apps.googleusercontent.com', '')}`

const withDevPlugins = (plugins) =>
  plugins.map((plugin) =>
    Array.isArray(plugin) && plugin[0] === GOOGLE_SIGN_IN_PLUGIN
      ? [plugin[0], { ...plugin[1], iosUrlScheme: reverseGoogleClientId(DEV_GOOGLE_IOS_CLIENT_ID) }]
      : plugin,
  )

module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'development') return config

  return {
    ...config,
    name: 'Carrot Dev',
    scheme: 'carrot-dev',
    ios: {
      ...config.ios,
      bundleIdentifier: DEV_BUNDLE_ID,
      entitlements: {
        'com.apple.security.application-groups': [`group.${DEV_BUNDLE_ID}`],
        'keychain-access-groups': [
          `$(AppIdentifierPrefix)${DEV_BUNDLE_ID}`,
          `$(AppIdentifierPrefix)${DEV_BUNDLE_ID}.shared`,
        ],
      },
    },
    plugins: withDevPlugins(config.plugins),
  }
}
