import { memo, useCallback, useMemo } from 'react'
import { Pressable, View } from 'react-native'
import Animated, { type SharedValue } from 'react-native-reanimated'
import { GestureDetector } from 'react-native-gesture-handler'
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { AppText, Button, ProgressBar, SectionHeader, Thumbnail } from '../../components/ui'
import {
  SwipeRowCoordinatorContext,
  useCreateSwipeRowCoordinator,
  useSwipeAction,
} from '../../components/swipeRow'
import { heavyHaptic, lightHaptic } from '../../components/ui/haptics'
import { useRecentActivity, useRecentActivityWriters } from '../../hooks/useRecentActivity'
import { useMotion } from '../../theme'
import HideAction, { HIDE_ACTION_WIDTH } from './HideAction'
import { buildJumpBackRows, type JumpBackRowData } from './helpers'
import { styles } from './styles'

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
  const accessibilityActions = useMemo(() => [{ name: 'dismiss', label: t('home.hideJumpBack') }], [t])

  const handlePress = useCallback(() => {
    if (swipeActiveRef.current) return
    onOpen(row)
  }, [onOpen, row, swipeActiveRef])
  const handleThumbnailPress = useCallback(() => {
    if (swipeActiveRef.current) return
    lightHaptic()
    onOpenRecipe(row)
  }, [onOpenRecipe, row, swipeActiveRef])

  const renderRightActions = useCallback(
    (_progress: SharedValue<number>, translation: SharedValue<number>) => (
      <HideAction
        label={t('home.hideJumpBack')}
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
          <View style={styles.jumpRow}>
            <Pressable
              onPress={handleThumbnailPress}
              accessibilityRole="button"
              accessibilityLabel={openRecipeLabel}
              accessibilityActions={accessibilityActions}
              onAccessibilityAction={requestAction}
            >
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
              accessibilityLabel={`${buttonLabel}: ${row.recipe.title}`}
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
  const { listEntering, listLayout, rowExiting } = useMotion()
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

  const handleDismiss = useCallback((row: JumpBackRowData) => {
    heavyHaptic()
    void dismiss(row.kind, row.recipe.id)
  }, [dismiss])

  if (rows.length === 0) return null

  return (
    <SwipeRowCoordinatorContext.Provider value={swipeCoordinator}>
      <View>
        <SectionHeader title={t('home.jumpBackIn')} />
        <View style={styles.jumpSection}>
          <View style={styles.jumpList}>
            {rows.map((row) => (
              <Animated.View key={row.key} entering={listEntering} layout={listLayout} exiting={rowExiting}>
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
