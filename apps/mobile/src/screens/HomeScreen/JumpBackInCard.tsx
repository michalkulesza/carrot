import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, View, type AccessibilityActionEvent } from 'react-native'
import Animated, { type SharedValue } from 'react-native-reanimated'
import { GestureDetector } from 'react-native-gesture-handler'
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { AppText, Button, ProgressBar, SectionHeader, Thumbnail } from '../../components/ui'
import {
  SwipeAction,
  SwipeRowCoordinatorContext,
  useCreateSwipeRowCoordinator,
  useSwipeAction,
} from '../../components/swipeRow'
import { heavyHaptic, lightHaptic } from '../../components/ui/haptics'
import { useRecentActivity, useRecentActivityWriters } from '../../hooks/useRecentActivity'
import { palette, space, useMotion } from '../../theme'
import { buildJumpBackRows, type JumpBackRowData } from './helpers'
import { styles } from './styles'

const HIDE_TILE_WIDTH = 96
const HIDE_ACTION_WIDTH = HIDE_TILE_WIDTH + space.sm
const HIDE_ANIMATION_MS = 400
const DISMISS_ACTION = 'dismiss'
const OPEN_RECIPE_ACTION = 'openRecipe'

interface JumpBackRowProps {
  row: JumpBackRowData
  onOpen: (row: JumpBackRowData) => void
  onOpenRecipe: (row: JumpBackRowData) => void
  onDismiss: (row: JumpBackRowData) => void
}

const JumpBackRow = ({ row, onOpen, onOpenRecipe, onDismiss }: JumpBackRowProps) => {
  const { t } = useTranslation()
  const isCook = row.kind === 'cook'
  const kicker = isCook ? t('home.cookModeKicker') : t('home.lastViewed')
  const buttonLabel = isCook ? t('home.resume') : t('home.open')

  const openRecipeLabel = `${t('home.open')}: ${row.recipe.title}`
  const rowLabel = `${buttonLabel}: ${row.recipe.title}`

  const handleAction = useCallback(() => onDismiss(row), [onDismiss, row])
  const {
    swipeableRef,
    swipeActiveRef,
    armed,
    fullSwipeGesture,
    requestAction,
    handleRowLayout,
    handleBindTranslation,
    handleOpenStartDrag,
    handleCloseStartDrag,
    handleWillOpen,
    handleWillClose,
    handleClose,
  } = useSwipeAction({
    id: row.key,
    enabled: true,
    collapsing: false,
    onAction: handleAction,
    armFromClosed: true,
    actionWidth: HIDE_ACTION_WIDTH,
    onReveal: lightHaptic,
  })

  const handlePress = useCallback(() => {
    if (swipeActiveRef.current) return
    onOpen(row)
  }, [onOpen, row, swipeActiveRef])
  const handleThumbnailPress = useCallback(() => {
    if (swipeActiveRef.current) return
    lightHaptic()
    onOpenRecipe(row)
  }, [onOpenRecipe, row, swipeActiveRef])

  const accessibilityActions = useMemo(
    () => [
      ...(isCook ? [{ name: OPEN_RECIPE_ACTION, label: openRecipeLabel }] : []),
      { name: DISMISS_ACTION, label: t('home.hideJumpBack') },
    ],
    [isCook, openRecipeLabel, t],
  )
  const handleAccessibilityAction = useCallback(
    (e: AccessibilityActionEvent) => {
      const { actionName } = e.nativeEvent
      if (actionName === DISMISS_ACTION) requestAction()
      else if (actionName === OPEN_RECIPE_ACTION) onOpenRecipe(row)
      else if (actionName === 'activate') onOpen(row)
    },
    [requestAction, onOpenRecipe, onOpen, row],
  )

  const renderRightActions = useCallback(
    (_progress: SharedValue<number>, translation: SharedValue<number>) => (
      <SwipeAction
        label={t('home.hideJumpBack')}
        caption={t('home.hideJumpBack')}
        icon="xmark"
        tint={palette.error}
        fill={palette.errorBg}
        width={HIDE_ACTION_WIDTH}
        translation={translation}
        armed={armed}
        onBindTranslation={handleBindTranslation}
        onPress={requestAction}
      />
    ),
    [t, armed, handleBindTranslation, requestAction],
  )

  return (
    <GestureDetector gesture={fullSwipeGesture}>
      <View onLayout={handleRowLayout} collapsable={false}>
        <ReanimatedSwipeable
          ref={swipeableRef}
          renderRightActions={renderRightActions}
          overshootRight
          simultaneousWithExternalGesture={fullSwipeGesture}
          onSwipeableOpenStartDrag={handleOpenStartDrag}
          onSwipeableCloseStartDrag={handleCloseStartDrag}
          onSwipeableWillOpen={handleWillOpen}
          onSwipeableWillClose={handleWillClose}
          onSwipeableClose={handleClose}
        >
          <View
            style={styles.jumpRow}
            accessible
            accessibilityRole="button"
            accessibilityLabel={rowLabel}
            accessibilityActions={accessibilityActions}
            onAccessibilityAction={handleAccessibilityAction}
          >
            <Pressable onPress={handleThumbnailPress} accessible={false}>
              <Thumbnail url={row.recipe.thumbnail_url} size="sm" radiusKey="control" />
            </Pressable>
            <View style={styles.jumpRowText}>
              <AppText variant="kicker" tone="actionText">
                {kicker}
              </AppText>
              <AppText variant="rowTitle" numberOfLines={1}>
                {row.recipe.title}
              </AppText>
              {isCook ? <ProgressBar value={row.progress} /> : null}
            </View>
            <Button
              label={buttonLabel}
              icon={isCook ? 'play.fill' : undefined}
              size="sm"
              onPress={handlePress}
            />
          </View>
        </ReanimatedSwipeable>
      </View>
    </GestureDetector>
  )
}

const JumpBackInCard = ({ recipes }: { recipes: RecipeOut[] }) => {
  const { t } = useTranslation()
  const router = useRouter()
  const { activity } = useRecentActivity()
  const { dismiss } = useRecentActivityWriters()
  const { listLayout, rowExiting } = useMotion()
  const [hidingRow, setHidingRow] = useState<JumpBackRowData | null>(null)
  const swipeCoordinator = useCreateSwipeRowCoordinator()

  const recipesById = useMemo(() => new Map(recipes.map((recipe) => [recipe.id, recipe])), [recipes])
  const rows = useMemo(() => buildJumpBackRows(activity, recipesById), [activity, recipesById])

  const handleOpen = useCallback(
    (row: JumpBackRowData) => {
      const params = { id: row.recipe.id, title: row.recipe.title }
      router.push({ pathname: row.kind === 'cook' ? '/recipe/[id]/cook' : '/recipe/[id]', params })
    },
    [router],
  )

  const handleOpenRecipe = useCallback(
    (row: JumpBackRowData) =>
      router.push({ pathname: '/recipe/[id]', params: { id: row.recipe.id, title: row.recipe.title } }),
    [router],
  )

  // The row is removed only after its exit animation is registered, so this can't move into handleDismiss.
  useEffect(() => {
    if (!hidingRow) return

    void dismiss(hidingRow.kind, hidingRow.recipe.id)
    const timeout = setTimeout(() => setHidingRow(null), HIDE_ANIMATION_MS)

    return () => clearTimeout(timeout)
  }, [hidingRow, dismiss])

  const handleDismiss = useCallback((row: JumpBackRowData) => {
    heavyHaptic()
    setHidingRow(row)
  }, [])

  // New and reordered rows are simply there. Only hiding a row animates: it fades out and the rest move up.
  if (rows.length === 0) return null

  return (
    <SwipeRowCoordinatorContext.Provider value={swipeCoordinator}>
      <View>
        <SectionHeader title={t('home.jumpBackIn')} />
        <View style={styles.jumpSection}>
          <View style={styles.jumpList}>
            {rows.map((row) => (
              <Animated.View
                key={row.key}
                layout={hidingRow ? listLayout : undefined}
                exiting={hidingRow?.key === row.key ? rowExiting : undefined}
              >
                <JumpBackRow row={row} onOpen={handleOpen} onOpenRecipe={handleOpenRecipe} onDismiss={handleDismiss} />
              </Animated.View>
            ))}
          </View>
        </View>
      </View>
    </SwipeRowCoordinatorContext.Provider>
  )
}

export default memo(JumpBackInCard)
