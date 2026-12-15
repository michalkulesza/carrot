import { memo, useCallback, useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { lightHaptic } from '../../components/ui/haptics'
import { parseDurationMatch } from '../../context/TimerContext'
import type { ReadingMetrics } from './helpers'
import type { AnchorRef } from './useScrollAnchor'
import { styles } from './styles'
import { GhostTimerChip } from './TimerChip'

interface EditStepRowProps {
  ci: number
  si: number
  step: string
  metrics: ReadingMetrics
  onPress: (ci: number, si: number) => void
  anchorRef?: AnchorRef
}

const CIRCLE_STYLE = [styles.stepCircle, styles.editStepCircle]
// Edit rows always have a following row (or the add button), so they keep the spaced body and the timeline line.
const BODY_STYLE = [styles.stepBody, styles.stepBodySpaced]

const EditStepRow = ({ ci, si, step, metrics, onPress, anchorRef }: EditStepRowProps) => {
  const { t } = useTranslation()

  const handlePress = useCallback(() => {
    lightHaptic()
    onPress(ci, si)
  }, [onPress, ci, si])

  const hasText = step.length > 0
  const durationMatch = useMemo(() => parseDurationMatch(step), [step])
  const textStyle = useMemo(
    () => [
      styles.stepText,
      { fontSize: metrics.fontSize, lineHeight: metrics.stepLineHeight },
      !hasText && styles.editIngredientPlaceholder,
    ],
    [hasText, metrics.fontSize, metrics.stepLineHeight],
  )

  return (
    <Pressable
      ref={anchorRef}
      collapsable={false}
      onPress={handlePress}
      style={styles.stepRow}
      accessibilityRole="button"
      accessibilityLabel={`${t('recipes.stepLabel', { n: si + 1 })}. ${step}`}
      accessibilityHint={t('recipes.editStep')}
    >
      <View style={styles.stepTimeline}>
        <View style={CIRCLE_STYLE}>
          <Text style={styles.stepNumber}>{si + 1}</Text>
        </View>
        <View style={styles.stepLine} />
      </View>
      <View style={BODY_STYLE}>
        <Text style={textStyle}>{hasText ? step : t('recipes.stepPlaceholder')}</Text>
        {durationMatch ? (
          <View style={styles.timerRow}>
            <GhostTimerChip seconds={durationMatch.seconds} />
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}

export default memo(EditStepRow)
