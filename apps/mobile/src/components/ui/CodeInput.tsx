import { memo, useCallback, useEffect, useMemo, useState, type Ref } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import Animated, {
  cancelAnimation,
  type SharedValue,
  Keyframe,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { palette, radius, space, typography } from '../../theme'
import { errorHaptic } from './haptics'

export type CodeInputVariant = 'default' | 'glass'

interface CodeInputProps {
  value: string
  onChangeText: (value: string) => void
  error?: boolean
  variant?: CodeInputVariant
  length?: number
  autoFocus?: boolean
  editable?: boolean
  accessibilityLabel: string
  ref?: Ref<TextInput>
}

interface CodeBoxProps {
  digit: string | undefined
  active: boolean
  error: boolean
  caretOpacity: SharedValue<number>
  tone: CodeTone
  popIn: typeof POP_IN | undefined
}

const BOX_HEIGHT = 60
const CARET_WIDTH = 2
const CARET_HEIGHT = 28
const BORDER_WIDTH = 1.5
const SHAKE_DISTANCE = 8
const SHAKE_STEP = 50

const TONES = {
  default: {
    fill: palette.card,
    ring: palette.dividerCard,
    ringFilled: palette.dividerStrong,
    active: palette.action,
    errorFill: palette.errorBg,
    error: palette.error,
    text: palette.ink,
  },
  glass: {
    fill: palette.glassCodeFill,
    ring: palette.glassCodeRing,
    ringFilled: palette.glassCodeRingFilled,
    active: palette.glassAction,
    errorFill: palette.glassErrorFill,
    error: palette.glassError,
    text: palette.glassInk,
  },
}

type CodeTone = (typeof TONES)['default']

const POP_IN = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.6 }] },
  100: { opacity: 1, transform: [{ scale: 1 }] },
}).duration(180)

const CodeBox = memo(({ digit, active, error, caretOpacity, tone, popIn }: CodeBoxProps) => {
  const caretStyle = useAnimatedStyle(() => ({ opacity: caretOpacity.value }))

  const ringColor = error ? tone.error : active ? tone.active : digit ? tone.ringFilled : tone.ring
  const boxStyle = useMemo(
    () => [styles.box, { backgroundColor: error ? tone.errorFill : tone.fill, borderColor: ringColor }],
    [error, tone, ringColor],
  )

  return (
    <View style={boxStyle}>
      {digit ? (
        <Animated.Text key={digit} entering={popIn} style={[typography.codeDigit, { color: tone.text }]}>
          {digit}
        </Animated.Text>
      ) : null}
      {active && !digit && !error ? (
        <Animated.View style={[styles.caret, { backgroundColor: tone.active }, caretStyle]} />
      ) : null}
    </View>
  )
})

const CodeInput = ({
  value,
  onChangeText,
  error = false,
  variant = 'default',
  length = 6,
  autoFocus,
  editable = true,
  accessibilityLabel,
  ref,
}: CodeInputProps) => {
  const tone = TONES[variant]
  const reduceMotion = useReducedMotion()
  const [focused, setFocused] = useState(Boolean(autoFocus))
  const caretOpacity = useSharedValue(1)
  const shake = useSharedValue(0)

  useEffect(() => {
    if (reduceMotion) return undefined

    caretOpacity.value = withRepeat(
      withSequence(withDelay(500, withTiming(0, { duration: 1 })), withDelay(500, withTiming(1, { duration: 1 }))),
      -1,
    )

    return () => cancelAnimation(caretOpacity)
  }, [caretOpacity, reduceMotion])

  useEffect(() => {
    if (!error) return

    errorHaptic()
    if (reduceMotion) return

    shake.value = withSequence(
      withTiming(-SHAKE_DISTANCE, { duration: SHAKE_STEP }),
      withTiming(SHAKE_DISTANCE, { duration: SHAKE_STEP }),
      withTiming(-SHAKE_DISTANCE / 2, { duration: SHAKE_STEP }),
      withTiming(SHAKE_DISTANCE / 2, { duration: SHAKE_STEP }),
      withTiming(0, { duration: SHAKE_STEP }),
    )
  }, [error, reduceMotion, shake])

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }))

  const handleFocus = useCallback(() => setFocused(true), [])
  const handleBlur = useCallback(() => setFocused(false), [])

  const handleChangeText = useCallback(
    (next: string) => onChangeText(next.replace(/\D/g, '').slice(0, length)),
    [onChangeText, length],
  )

  const activeIndex = Math.min(value.length, length - 1)
  const popIn = reduceMotion ? undefined : POP_IN
  const indexes = useMemo(() => Array.from({ length }, (_, index) => index), [length])

  return (
    <View>
      <Animated.View style={[styles.row, rowStyle]} pointerEvents="none">
        {indexes.map((index) => (
          <CodeBox
            key={index}
            digit={value[index]}
            active={focused && index === activeIndex}
            error={error}
            caretOpacity={caretOpacity}
            tone={tone}
            popIn={popIn}
          />
        ))}
      </Animated.View>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={handleChangeText}
        onFocus={handleFocus}
        onBlur={handleBlur}
        autoFocus={autoFocus}
        editable={editable}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoCorrect={false}
        maxLength={length}
        caretHidden
        accessibilityLabel={accessibilityLabel}
        style={styles.hiddenInput}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  box: {
    flex: 1,
    height: BOX_HEIGHT,
    borderRadius: radius.control,
    borderWidth: BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caret: { width: CARET_WIDTH, height: CARET_HEIGHT, borderRadius: CARET_WIDTH / 2 },
  hiddenInput: { ...StyleSheet.absoluteFill, opacity: 0.02, color: 'transparent' },
})

export default memo(CodeInput)
