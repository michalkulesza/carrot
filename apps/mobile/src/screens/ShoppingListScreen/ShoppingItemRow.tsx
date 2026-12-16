import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated, { useReducedMotion, type SharedValue } from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import { SymbolView } from 'expo-symbols'
import { GestureDetector } from 'react-native-gesture-handler'
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable'
import { DraxHandle } from 'react-native-drax'
import { AppText, Checkbox } from '../../components/ui'
import { SwipeAction, useSwipeAction } from '../../components/swipeRow'
import { lightHaptic } from '../../components/ui/haptics'
import { palette } from '../../theme'
import { displayItemText, isMovePhase, type RowPhase } from './helpers'
import ItemTextEditor from './ItemTextEditor'
import { freshEntering } from './motion'
import StrikeLines from './StrikeLines'
import { checkboxHitSlop, styles } from './styles'
import { useRowCollapse } from './useRowCollapse'
import { useStrike } from './useStrike'

interface ShoppingItemRowProps {
  id: string
  text: string
  completed: boolean
  phase: RowPhase
  fresh: boolean
  editing: boolean
  lockName?: string
  lockColor?: string
  onToggle: (id: string) => void
  onDelete: (id: string) => void
  onEditStart: (id: string) => void
  onEditEnd: (id: string, initialText: string, nextText: string) => void
}

const ShoppingItemRow = ({
  id,
  text,
  completed,
  phase,
  fresh,
  editing,
  lockName,
  lockColor,
  onToggle,
  onDelete,
  onEditStart,
  onEditEnd,
}: ShoppingItemRowProps) => {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const [editorFocused, setEditorFocused] = useState(false)
  // A closing editor stays mounted until it blurs, so focus passes straight to the next input and the keyboard stays up.
  const showEditor = editing || editorFocused
  const { handleLayout, wrapperStyle, contentStyle } = useRowCollapse({ phase, ticked: completed && !showEditor })
  const { layout: strikeLayout, progress: strikeProgress, handleTextLayout } = useStrike({ completed, phase })

  const displayText = useMemo(() => displayItemText(text, t), [text, t])
  const collapsing = phase === 'collapsing' || phase === 'removing'
  // Emptying the text deletes the row; stay blank while it collapses instead of flashing the saved text.
  const [blanked, setBlanked] = useState(false)
  const previousCollapsingRef = useRef(collapsing)
  const locked = lockName !== undefined && !showEditor
  const interactive = !locked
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
  } = useSwipeAction({ id, enabled: interactive, collapsing, onAction: onDelete, onReveal: lightHaptic })
  const lockLabel = lockName === undefined ? undefined : t('shoppingList.presenceEditing', { name: lockName })
  const checkboxLabel = t('shoppingList.gotItLabel', { item: displayText })
  const textLabel = lockLabel ?? displayText
  const editHint = locked ? undefined : t('shoppingList.editItemHint')
  const entering = fresh && !reduceMotion ? freshEntering : undefined
  const accessibilityActions = useMemo(() => [{ name: 'delete', label: t('common.delete') }], [t])
  const rowPointerEvents = isMovePhase(phase) ? 'none' : 'auto'
  const clipStyle = useMemo(() => [styles.clip, wrapperStyle], [wrapperStyle])
  const itemRowStyle = useMemo(() => [styles.itemRow, contentStyle], [contentStyle])
  const lockDotStyle = useMemo(() => [styles.lockDot, { backgroundColor: lockColor }], [lockColor])

  const handleToggle = useCallback(() => onToggle(id), [id, onToggle])

  const handleEditorFocus = useCallback(() => setEditorFocused(true), [])

  const handleEditEnd = useCallback((itemId: string, initialText: string, nextText: string) => {
    setEditorFocused(false)
    if (!nextText.trim()) setBlanked(true)
    onEditEnd(itemId, initialText, nextText)
  }, [onEditEnd])

  // A failed delete restores the row (collapsing -> not collapsing); show its text again.
  useEffect(() => {
    const previous = previousCollapsingRef.current
    previousCollapsingRef.current = collapsing
    if (previous && !collapsing) setBlanked(false)
  }, [collapsing])

  const handleTextPress = useCallback(() => {
    if (swipeActiveRef.current) return
    onEditStart(id)
  }, [id, onEditStart, swipeActiveRef])


  const renderRightActions = useCallback(
    (_progress: SharedValue<number>, translation: SharedValue<number>) => (locked ? null : (
      <SwipeAction
        label={t('common.delete')}
        icon="trash"
        tint={palette.error}
        fill={palette.errorBg}
        translation={translation}
        armed={armed}
        onBindTranslation={handleBindTranslation}
        onPress={requestAction}
      />
    )),
    [locked, t, armed, handleBindTranslation, requestAction],
  )

  return (
    <GestureDetector gesture={fullSwipeGesture}>
      <View onLayout={handleRowLayout} collapsable={false}>
        <ReanimatedSwipeable
          ref={swipeableRef}
          enabled={interactive}
          renderRightActions={renderRightActions}
          overshootRight
          simultaneousWithExternalGesture={fullSwipeGesture}
          onSwipeableOpenStartDrag={handleOpenStartDrag}
          onSwipeableCloseStartDrag={handleCloseStartDrag}
          onSwipeableWillOpen={handleWillOpen}
          onSwipeableWillClose={handleWillClose}
          onSwipeableClose={handleClose}
        >
          <Animated.View style={clipStyle} pointerEvents={rowPointerEvents}>
            <Animated.View entering={entering}>
              <View style={styles.rowSurface} onLayout={handleLayout}>
                <Animated.View style={itemRowStyle}>
                  <Checkbox
                    checked={completed}
                    onToggle={handleToggle}
                    accessibilityLabel={checkboxLabel}
                    celebrate
                    haptic="none"
                    hitSlop={checkboxHitSlop}
                    disabled={locked}
                  />
                  <DraxHandle style={styles.textArea}>
                    {showEditor ? (
                      <ItemTextEditor
                        id={id}
                        initialText={text}
                        accessibilityLabel={t('shoppingList.itemField')}
                        onFocus={handleEditorFocus}
                        onEnd={handleEditEnd}
                      />
                    ) : (
                      <Pressable
                        onPress={handleTextPress}
                        disabled={!interactive}
                        accessibilityRole="button"
                        accessibilityLabel={textLabel}
                        accessibilityHint={editHint}
                        accessibilityActions={accessibilityActions}
                        onAccessibilityAction={requestAction}
                      >
                        <AppText variant="bodyLarge" onTextLayout={handleTextLayout}>{blanked ? '' : displayText}</AppText>
                        {strikeLayout ? <StrikeLines layout={strikeLayout} progress={strikeProgress} /> : null}
                        {locked ? (
                          <View style={styles.lockBadge}>
                            <View style={lockDotStyle} />
                            <AppText variant="badge" tone="textSecondary">{lockLabel}</AppText>
                          </View>
                        ) : null}
                      </Pressable>
                    )}
                  </DraxHandle>
                  {locked ? <SymbolView name="lock" size={14} tintColor={palette.textTertiary} /> : null}
                </Animated.View>
              </View>
            </Animated.View>
          </Animated.View>
        </ReanimatedSwipeable>
      </View>
    </GestureDetector>
  )
}

export default memo(ShoppingItemRow)
