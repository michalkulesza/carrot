import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AppState, TextInput, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { palette } from '../../theme'
import { useFocusedInputTracker } from './FocusedInputContext'
import { FOCUS_UNDERLINE_MS } from './motion'
import { styles } from './styles'

interface ItemTextEditorProps {
  id: string
  initialText: string
  accessibilityLabel: string
  onEnd: (id: string, initialText: string, nextText: string) => void
}

const stripNewlines = (text: string) => text.replace(/[\r\n]+/g, '')

const ItemTextEditor = ({ id, initialText, accessibilityLabel, onEnd }: ItemTextEditorProps) => {
  const [value, setValue] = useState(initialText)
  const endedRef = useRef(false)
  const focus = useSharedValue(0)
  const inputRef = useRef<TextInput>(null)
  const tracker = useFocusedInputTracker()

  const underlineStyle = useAnimatedStyle(() => ({ opacity: focus.value }))

  const handleChangeText = useCallback((next: string) => setValue(stripNewlines(next)), [])

  const handleFocus = useCallback(() => {
    focus.value = withTiming(1, { duration: FOCUS_UNDERLINE_MS })
    tracker.onFocus(inputRef)
  }, [focus, tracker])

  const handleLayout = useCallback(() => tracker.onLayout(inputRef), [tracker])

  const commit = useCallback(() => {
    if (endedRef.current) return

    endedRef.current = true
    onEnd(id, initialText, value)
  }, [id, initialText, onEnd, value])

  const handleEnd = useCallback(() => {
    focus.value = withTiming(0, { duration: FOCUS_UNDERLINE_MS })
    tracker.onBlur(inputRef)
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
      tracker.onBlur(inputRef)
      commitRef.current()
    })

    return () => subscription.remove()
  }, [tracker])

  return (
    <View style={styles.editWrap}>
      <TextInput
        ref={inputRef}
        style={styles.editInput}
        value={value}
        onChangeText={handleChangeText}
        onFocus={handleFocus}
        onLayout={handleLayout}
        onSubmitEditing={handleEnd}
        onBlur={handleEnd}
        selectionColor={palette.action}
        returnKeyType="done"
        multiline
        scrollEnabled={false}
        submitBehavior="blurAndSubmit"
        keyboardType="default"
        textContentType="none"
        autoFocus
        autoCapitalize="sentences"
        autoCorrect
        accessibilityLabel={accessibilityLabel}
      />
      <Animated.View pointerEvents="none" style={[styles.editUnderline, underlineStyle]} />
    </View>
  )
}

export default memo(ItemTextEditor)
