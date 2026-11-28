import { Stack } from 'expo-router'

const screenOptions = {
  headerBackTitle: ' ',
  headerTransparent: true,
  headerShadowVisible: false,
  headerTitleAlign: 'left' as const,
  scrollEdgeEffects: { top: 'automatic' as const },
}

export default function MealPlanLayout() {
  return <Stack screenOptions={screenOptions} />
}
