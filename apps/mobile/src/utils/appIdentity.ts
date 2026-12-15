import * as Application from 'expo-application'

const PROD_BUNDLE_ID = 'com.kulesza.carrot'
const TEAM_ID = 'Q8L6CUF7BC'

// Public OAuth client for the dev app. Keep in sync with app.config.js.
const DEV_GOOGLE_IOS_CLIENT_ID = '596430855267-4dps2d9illdb0hfa3dd1i5dd1u6aheiq.apps.googleusercontent.com'

const bundleId = Application.applicationId ?? PROD_BUNDLE_ID

export const IS_DEV_APP = bundleId.endsWith('.dev')
export const APP_GROUP_ID = `group.${bundleId}`
export const SHARED_KEYCHAIN_ACCESS_GROUP = `${TEAM_ID}.${bundleId}.shared`
export const GOOGLE_IOS_CLIENT_ID = IS_DEV_APP ? DEV_GOOGLE_IOS_CLIENT_ID : process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
