import { Platform } from 'react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import * as Crypto from 'expo-crypto'

export interface AppleSignInResult {
  identityToken: string
  nonce: string
  authorizationCode: string | null
  fullName: string | null
}

export const isAppleSignInAvailable = async (): Promise<boolean> => {
  if (Platform.OS !== 'ios') return false
  return AppleAuthentication.isAvailableAsync()
}

export const signInWithApple = async (): Promise<AppleSignInResult> => {
  const nonce = Crypto.randomUUID()
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce)

  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashedNonce,
  })
  if (!credential.identityToken) throw new Error('APPLE_SIGNIN_NO_TOKEN')

  const { givenName, familyName } = credential.fullName ?? {}
  const fullName = [givenName, familyName].filter(Boolean).join(' ') || null

  return {
    identityToken: credential.identityToken,
    nonce,
    authorizationCode: credential.authorizationCode,
    fullName,
  }
}
