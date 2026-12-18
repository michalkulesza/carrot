import { useMemo } from 'react'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useResolvedColorScheme } from '../../src/context/ColorSchemeContext'
import { palette, paletteTones } from '../../src/theme'

const stackScreenOptions = {
  headerShown: false,
  animation: 'fade' as const,
  contentStyle: { backgroundColor: palette.background },
}

const AuthLayout = () => {
  const colorScheme = useResolvedColorScheme()

  const backHeaderOptions = useMemo(
    () => ({
      headerShown: true,
      headerTransparent: true,
      headerTitle: '',
      headerShadowVisible: false,
      headerBackButtonDisplayMode: 'minimal' as const,
      headerTintColor: paletteTones.ink[colorScheme === 'dark' ? 1 : 0],
    }),
    [colorScheme],
  )

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={stackScreenOptions}>
        <Stack.Screen name="email" options={backHeaderOptions} />
        <Stack.Screen name="verify" options={backHeaderOptions} />
        <Stack.Screen name="apple-choice" options={backHeaderOptions} />
        <Stack.Screen name="name" options={{ gestureEnabled: false }} />
        <Stack.Screen name="ai-consent" options={{ gestureEnabled: false }} />
      </Stack>
    </>
  )
}

export default AuthLayout
