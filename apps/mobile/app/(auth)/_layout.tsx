import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { Stack, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { BrandMark, PhotoBackdrop } from '../../src/components/ui'

const PHOTOS = [require('../../assets/auth/landing-1.jpg')]

const stackScreenOptions = {
  headerShown: false,
  animation: 'fade' as const,
  contentStyle: { backgroundColor: 'transparent' },
}

const Backdrop = memo(({ landing }: { landing: boolean }) => (
  <>
    <PhotoBackdrop photos={PHOTOS} mode={landing ? 'landing' : 'blurred'} />
    <BrandMark />
  </>
))

const AuthLayout = () => {
  const segments = useSegments() as string[]
  const landing = segments[1] === 'landing'

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Backdrop landing={landing} />
      <Stack screenOptions={stackScreenOptions} />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
})

export default AuthLayout
