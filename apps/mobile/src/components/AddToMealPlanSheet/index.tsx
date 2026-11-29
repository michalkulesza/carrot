import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import type { BottomSheetModal } from '@gorhom/bottom-sheet'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { AppSheet } from '../ui/sheet'
import { Thumbnail } from '../ui'
import AddFooter from './AddFooter'
import DayList from './DayList'
import { HEADER_THUMB_SIZE, styles } from './styles'
import { useAddToMealPlan } from './useAddToMealPlan'
import { useRevealWhenReady } from './useRevealWhenReady'

export interface AddToMealPlanSheetHandle {
  present: () => void
  dismiss: () => void
}

interface AddToMealPlanSheetProps {
  recipe: RecipeOut
}

const SNAP_POINTS = ['85%']
const DEFAULT_WEEK_START_DAY = 1
const HIDDEN_INDEX = -1

type AddToMealPlanPlan = ReturnType<typeof useAddToMealPlan>

interface AddToMealPlanSheetBodyProps {
  recipe: RecipeOut
  locale: string
  plan: AddToMealPlanPlan
  onListReady: () => void
}

const AddToMealPlanSheetBody = ({ recipe, locale, plan, onListReady }: AddToMealPlanSheetBodyProps) => {
  const { t } = useTranslation()

  return (
    <View style={styles.body}>
      <View style={styles.header}>
        <Thumbnail url={recipe.thumbnail_url} size={HEADER_THUMB_SIZE} radiusKey="thumb" />
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>{t('mealPlan.addToMealPlan')}</Text>
          <Text style={styles.headerRecipe} numberOfLines={1}>
            {recipe.title}
          </Text>
        </View>
      </View>
      <DayList
        isLoading={plan.isLoading}
        weeks={plan.weeks}
        todayIso={plan.todayIso}
        selectedIso={plan.selectedIso}
        locale={locale}
        recipeId={recipe.id}
        addedDates={plan.addedDates}
        onSelectDay={plan.handleSelectDay}
        onShowNextWeek={plan.loadNextWeek}
        onReady={onListReady}
      />
      <AddFooter
        ctaLabel={plan.ctaLabel}
        isPlanned={plan.isSelectedPlanned}
        confirmationLabel={plan.confirmationLabel}
        canUndo={plan.canUndo}
        failedAction={plan.failedAction}
        onAdd={plan.handleAdd}
        onUndo={plan.handleUndo}
      />
    </View>
  )
}

// Data hooks run here, outside AppSheet: BottomSheetModal portals its children above ApiClientProvider.
// Stays mounted between opens (a tap during an unmount was lost), so state is reset on dismiss instead.
const AddToMealPlanSheetContent = forwardRef<AddToMealPlanSheetHandle, AddToMealPlanSheetProps>(
  ({ recipe }, ref) => {
    const { i18n } = useTranslation()
    const { preferences } = usePreferences()
    const sheetRef = useRef<BottomSheetModal>(null)

    const locale = i18n.language
    const weekStartDay = preferences?.week_start_day ?? DEFAULT_WEEK_START_DAY

    const { isActive, present, handleReady, handleAnimate, handleDismiss } = useRevealWhenReady(sheetRef)
    const plan = useAddToMealPlan({ recipe, weekStartDay, locale, enabled: isActive })
    const { reset } = plan

    const handleSheetDismiss = useCallback(() => {
      handleDismiss()
      reset()
    }, [handleDismiss, reset])

    useImperativeHandle(ref, () => ({
      present,
      dismiss: () => sheetRef.current?.dismiss(),
    }), [present])

    return (
      <AppSheet
        ref={sheetRef}
        snapPoints={SNAP_POINTS}
        index={HIDDEN_INDEX}
        animateOnMount={false}
        enableDynamicSizing={false}
        enableContentPanningGesture={false}
        onAnimate={handleAnimate}
        onDismiss={handleSheetDismiss}
      >
        <AddToMealPlanSheetBody recipe={recipe} locale={locale} plan={plan} onListReady={handleReady} />
      </AppSheet>
    )
  },
)

AddToMealPlanSheetContent.displayName = 'AddToMealPlanSheetContent'

const AddToMealPlanSheet = forwardRef<AddToMealPlanSheetHandle, AddToMealPlanSheetProps>((props, ref) => {
  const contentRef = useRef<AddToMealPlanSheetHandle>(null)
  const presentPendingRef = useRef(false)
  const [mounted, setMounted] = useState(false)

  useImperativeHandle(ref, () => ({
    present: () => {
      if (contentRef.current) {
        contentRef.current.present()
        return
      }

      presentPendingRef.current = true
      setMounted(true)
    },
    dismiss: () => contentRef.current?.dismiss(),
  }), [])

  useEffect(() => {
    if (!mounted || !presentPendingRef.current) return

    presentPendingRef.current = false
    contentRef.current?.present()
  }, [mounted])

  if (!mounted) return null

  return <AddToMealPlanSheetContent ref={contentRef} {...props} />
})

AddToMealPlanSheet.displayName = 'AddToMealPlanSheet'

export default AddToMealPlanSheet
