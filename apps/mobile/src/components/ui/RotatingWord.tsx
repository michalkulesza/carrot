import { memo, useEffect, useState } from 'react'
import { StyleSheet, View, type TextStyle } from 'react-native'
import Animated, { Keyframe, useReducedMotion } from 'react-native-reanimated'
import { settleEasing } from '../../theme'

interface RotatingWordProps {
  words: readonly string[]
  textStyle: TextStyle
  lineHeight: number
  intervalMs?: number
}

const TRAVEL = 28
const TRANSITION_MS = 400

const ENTERING = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -TRAVEL }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: settleEasing },
}).duration(TRANSITION_MS)

const EXITING = new Keyframe({
  0: { opacity: 1, transform: [{ translateY: 0 }] },
  100: { opacity: 0, transform: [{ translateY: TRAVEL }], easing: settleEasing },
}).duration(TRANSITION_MS)

const RotatingWord = ({ words, textStyle, lineHeight, intervalMs = 4000 }: RotatingWordProps) => {
  const reduceMotion = useReducedMotion()
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (words.length < 2) return undefined

    const timer = setInterval(() => setIndex((current) => (current + 1) % words.length), intervalMs)

    return () => clearInterval(timer)
  }, [words.length, intervalMs])

  return (
    <View style={{ height: lineHeight }} accessible accessibilityLabel={words[index]}>
      <Animated.Text
        key={index}
        entering={reduceMotion ? undefined : ENTERING}
        exiting={reduceMotion ? undefined : EXITING}
        style={[styles.word, textStyle]}
      >
        {words[index]}
      </Animated.Text>
    </View>
  )
}

const styles = StyleSheet.create({
  word: { position: 'absolute', left: 0, right: 0 },
})

export default memo(RotatingWord)
