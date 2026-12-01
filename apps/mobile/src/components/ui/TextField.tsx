import { memo, useCallback, useEffect, useMemo, useState, type Ref } from 'react'
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { calmTiming, palette, radius, space, typography, useMotion } from '../../theme'
import { useAnnounce } from '../../hooks/useAnnounce'

interface TextFieldProps extends TextInputProps {
  label?: string
  error?: string | null
  ref?: Ref<TextInput>
}

const FIELD_HEIGHT = 54
const BORDER_WIDTH = 1.5

const tone = {
  fill: palette.card,
  border: palette.dividerStrong,
  text: palette.ink,
  placeholder: palette.placeholder,
  label: palette.textSecondary,
  error: palette.error,
  focus: palette.action,
}

const TextField = ({
  label,
  error,
  ref,
  style,
  onFocus,
  onBlur,
  accessibilityLabel,
  ...inputProps
}: TextFieldProps) => {
  const { entering, exiting } = useMotion()
  const [focused, setFocused] = useState(false)
  const focus = useSharedValue(0)

  useAnnounce(error)

  useEffect(() => {
    focus.value = withTiming(focused ? 1 : 0, calmTiming)
  }, [focused, focus])

  const focusStyle = useAnimatedStyle(() => ({ opacity: focus.value }))

  const handleFocus = useCallback<NonNullable<TextInputProps['onFocus']>>(
    (event) => {
      setFocused(true)
      onFocus?.(event)
    },
    [onFocus],
  )

  const handleBlur = useCallback<NonNullable<TextInputProps['onBlur']>>(
    (event) => {
      setFocused(false)
      onBlur?.(event)
    },
    [onBlur],
  )

  const boxStyle = useMemo(
    () => [styles.box, { backgroundColor: tone.fill, borderColor: error ? tone.error : tone.border }],
    [error],
  )
  const focusRingStyle = useMemo(() => [styles.focusRing, { borderColor: tone.focus }, focusStyle], [focusStyle])
  const inputStyle = useMemo(() => [styles.input, typography.bodyLarge, { color: tone.text }, style], [style])

  return (
    <View style={styles.container}>
      {label ? <Text style={[typography.caption, { color: tone.label }]}>{label}</Text> : null}
      <View style={boxStyle}>
        <Animated.View pointerEvents="none" style={focusRingStyle} />
        <TextInput
          ref={ref}
          style={inputStyle}
          placeholderTextColor={tone.placeholder}
          selectionColor={tone.focus}
          onFocus={handleFocus}
          onBlur={handleBlur}
          accessibilityLabel={accessibilityLabel ?? label}
          {...inputProps}
        />
      </View>
      {error ? (
        <Animated.Text
          entering={entering}
          exiting={exiting}
          accessibilityLiveRegion="polite"
          style={[typography.meta, { color: tone.error }]}
        >
          {error}
        </Animated.Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: space.sm },
  box: { height: FIELD_HEIGHT, borderRadius: radius.field, borderWidth: BORDER_WIDTH, justifyContent: 'center' },
  focusRing: { ...StyleSheet.absoluteFill, borderRadius: radius.field, borderWidth: BORDER_WIDTH, margin: -BORDER_WIDTH },
  input: { flex: 1, paddingHorizontal: space.lg },
})

export default memo(TextField)
