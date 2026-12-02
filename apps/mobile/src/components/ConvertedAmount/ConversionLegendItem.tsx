import { memo } from 'react'
import { Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { styles } from './styles'

interface ConversionLegendItemProps {
  unitSetting: 'metric' | 'imperial'
}

const ConversionLegendItem = ({ unitSetting }: ConversionLegendItemProps) => {
  const { t } = useTranslation()

  const toUs = unitSetting === 'imperial'
  const sample = toUs ? 'oz' : 'g'
  const label = t(toUs ? 'conversion.legendUs' : 'conversion.legendMetric')

  return (
    <View style={styles.legendItem}>
      <View style={styles.mark}>
        <Text style={styles.markApprox}>≈</Text>
        <Text style={styles.markText}>{sample}</Text>
      </View>
      <Text style={styles.legendLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  )
}

export default memo(ConversionLegendItem)
