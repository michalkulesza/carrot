import { memo } from 'react'
import { Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import type { ConversionLegendMode } from '@carrot/shared/utils/unitConversions'
import { styles } from './styles'

interface ConversionLegendItemProps {
  unitSetting: ConversionLegendMode
}

const ConversionLegendItem = ({ unitSetting }: ConversionLegendItemProps) => {
  const { t } = useTranslation()

  const toUs = unitSetting === 'imperial'
  const sample = toUs ? 'oz' : 'g'
  const labelKey = {
    metric: 'conversion.legendMetric',
    imperial: 'conversion.legendUs',
    recipe: 'conversion.fromRecipe',
  }[unitSetting]
  const label = t(labelKey)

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
