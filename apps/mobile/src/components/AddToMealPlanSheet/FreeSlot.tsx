import { memo } from 'react'
import { Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useResolvedTone } from '../../hooks/useResolvedTone'
import { styles } from './styles'

const FreeSlot = ({ selected }: { selected: boolean }) => {
  const { t } = useTranslation()
  const ringColor = useResolvedTone('ring')
  const actionColor = useResolvedTone('action')

  const borderColor = selected ? actionColor : ringColor
  const boxStyle = [styles.freeBox, { borderColor }]
  const labelStyle = [styles.freeLabel, selected && styles.freeLabelSelected]

  return (
    <View style={styles.freeSlot}>
      <View style={boxStyle} />
      <Text style={labelStyle}>{t('mealPlan.free')}</Text>
    </View>
  )
}

export default memo(FreeSlot)
