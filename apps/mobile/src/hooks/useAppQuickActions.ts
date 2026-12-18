import { useCallback, useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useRouter } from 'expo-router'
import * as QuickActions from 'expo-quick-actions'
import { useAuth } from '../context/AuthContext'
import { useHousehold } from '../context/HouseholdContext'

const SHOPPING_HREF = '/(tabs)/shopping'
const MEAL_PLAN_HREF = '/(tabs)/meal-plan'
const KNOWN_HREFS: readonly string[] = [SHOPPING_HREF, MEAL_PLAN_HREF]

// Once per app start: the hook mounts again when the account changes.
let initialActionHandled = false

type QuickActionStatus = 'pending' | 'ready' | 'blocked'

const getKnownHref = (action: QuickActions.Action): typeof SHOPPING_HREF | typeof MEAL_PLAN_HREF | null => {
  const href = action.params?.href
  if (typeof href !== 'string' || !KNOWN_HREFS.includes(href)) return null

  return href as typeof SHOPPING_HREF | typeof MEAL_PLAN_HREF
}

export const useAppQuickActions = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const { user, loading } = useAuth()
  const { hasNoHouseholds, isHouseholdsUnavailable, isLoadingHouseholds } = useHousehold()

  const hasUser = user !== null
  let status: QuickActionStatus = 'ready'
  if (loading || (hasUser && isLoadingHouseholds)) status = 'pending'
  else if (!hasUser || hasNoHouseholds || isHouseholdsUnavailable) status = 'blocked'

  const statusRef = useRef(status)
  const pendingHrefRef = useRef<string | null>(null)

  const navigateTo = useCallback(
    (href: string) => {
      // Navigate (not push) switches tabs instead of stacking, so repeated taps are no-ops.
      setTimeout(() => router.navigate(href as typeof SHOPPING_HREF, { withAnchor: true }))
    },
    [router],
  )

  useEffect(() => {
    statusRef.current = status
    if (status === 'pending') return

    const pendingHref = pendingHrefRef.current
    pendingHrefRef.current = null
    if (pendingHref && status === 'ready') navigateTo(pendingHref)
  }, [status, navigateTo])

  useEffect(() => {
    if (Platform.OS === 'web') return

    const handleAction = (action: QuickActions.Action) => {
      const href = getKnownHref(action)
      if (!href) return

      if (statusRef.current === 'pending') pendingHrefRef.current = href
      else if (statusRef.current === 'ready') navigateTo(href)
    }

    if (!initialActionHandled) {
      initialActionHandled = true
      if (QuickActions.initial) handleAction(QuickActions.initial)
    }
    const subscription = QuickActions.addListener(handleAction)

    return () => subscription.remove()
  }, [navigateTo])

  useEffect(() => {
    if (Platform.OS === 'web' || status === 'pending') return

    const items: QuickActions.Action[] =
      status === 'ready'
        ? [
            {
              id: 'shopping-list',
              title: t('quickActions.shoppingList'),
              icon: Platform.OS === 'ios' ? 'symbol:cart' : 'shortcut_shopping',
              params: { href: SHOPPING_HREF },
            },
            {
              id: 'meal-plan',
              title: t('quickActions.mealPlan'),
              icon: Platform.OS === 'ios' ? 'symbol:calendar' : 'shortcut_meal_plan',
              params: { href: MEAL_PLAN_HREF },
            },
          ]
        : []

    QuickActions.setItems(items).catch(() => {})
  }, [status, t])
}
