import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AppState, TextInput, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useFocusedInputTracker } from './FocusedInputContext'
import { itemInputProps } from './itemInputProps'
import { FOCUS_UNDERLINE_MS } from './motion'
import { styles } from './styles'

interface ItemTextEditorProps {
  id: string
  initialText: string
  accessibilityLabel: string
  onFocus: () => void
  onEnd: (id: string, initialText: string, nextText: string) => void
}

const ItemTextEditor = ({ id, initialText, accessibilityLabel, onFocus, onEnd }: ItemTextEditorProps) => {
  const [value, setValue] = useState(initialText)
  const endedRef = useRef(false)
  const focus = useSharedValue(0)
  const inputRef = useRef<TextInput>(null)
  const wrapRef = useRef<View>(null)
  const tracker = useFocusedInputTracker()

  const underlineStyle = useAnimatedStyle(() => ({ opacity: focus.value }))

  const handleFocus = useCallback(() => {
    focus.value = withTiming(1, { duration: FOCUS_UNDERLINE_MS })
    tracker.onFocus(wrapRef)
    onFocus()
  }, [focus, onFocus, tracker])

  const handleLayout = useCallback(() => tracker.onLayout(wrapRef), [tracker])

  const commit = useCallback(() => {
    if (endedRef.current) return

    endedRef.current = true
    onEnd(id, initialText, value)
  }, [id, initialText, onEnd, value])

  const handleEnd = useCallback(() => {
    focus.value = withTiming(0, { duration: FOCUS_UNDERLINE_MS })
    tracker.onBlur(wrapRef)
    commit()
  }, [focus, commit, tracker])

  const commitRef = useRef(commit)
  commitRef.current = commit

  // Unmounting while focused (row removed, editor swapped) may skip onBlur; commit so text and the edit lock are never lost.
  useEffect(() => () => commitRef.current(), [])

  // Backgrounding (not 'inactive': Control Center / notification shade) saves the text and releases the edit lock.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'background') return

      inputRef.current?.blur()
      tracker.onBlur(wrapRef)
      commitRef.current()
    })

    return () => subscription.remove()
  }, [tracker])

  return (
    <View ref={wrapRef} style={styles.editWrap} onLayout={handleLayout}>
      <TextInput
        {...itemInputProps}
        // iOS refuses even deletions while the text is over maxLength, and lines added from recipes can be longer.
        maxLength={Math.max(itemInputProps.maxLength, initialText.length)}
        ref={inputRef}
        style={styles.editInput}
        value={value}
        onChangeText={setValue}
        onFocus={handleFocus}
        onSubmitEditing={handleEnd}
        onBlur={handleEnd}
        accessibilityLabel={accessibilityLabel}
      />
      <Animated.View pointerEvents="none" style={[styles.editUnderline, underlineStyle]} />
    </View>
  )
}

export default memo(ItemTextEditor)
