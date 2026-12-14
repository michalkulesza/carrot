import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import * as Haptics from 'expo-haptics'
import { useContextMenu, type ContextMenuAnchor } from '../components/ContextMenu'
import { useHousehold } from '../context/HouseholdContext'

export const useHouseholdMenu = (isFetching: boolean) => {
  const { t } = useTranslation()
  const { openMenu } = useContextMenu()
  const { households, activeHouseholdId, switchHousehold } = useHousehold()
  const [switchingHousehold, setSwitchingHousehold] = useState(false)
  const householdFetchStartedRef = useRef(false)

  const handleSwitch = useCallback(
    (id: string) => {
      if (id === activeHouseholdId) return

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      setSwitchingHousehold(true)
      householdFetchStartedRef.current = false
      switchHousehold(id).catch(() => setSwitchingHousehold(false))
    },
    [activeHouseholdId, switchHousehold],
  )

  const openHouseholdMenu = useCallback(
    (anchor: ContextMenuAnchor) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      openMenu({
        anchor,
        cornerAnchored: true,
        title: t('households.switchContext'),
        items: households.map((h) => ({
          key: h.id,
          label: h.name,
          dotColor: h.color,
          checked: h.id === activeHouseholdId,
          onPress: () => handleSwitch(h.id),
        })),
      })
    },
    [activeHouseholdId, handleSwitch, households, openMenu, t],
  )

  // switchHousehold only awaits the API call; the recipes refetch starts later, so keep the spinner until it starts and finishes.
  useEffect(() => {
    if (!switchingHousehold) return
    if (isFetching) {
      householdFetchStartedRef.current = true
      return
    }
    if (householdFetchStartedRef.current) {
      householdFetchStartedRef.current = false
      setSwitchingHousehold(false)
    }
  }, [isFetching, switchingHousehold])

  return { openHouseholdMenu, switchingHousehold }
}
