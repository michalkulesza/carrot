import type { IngredientConversion } from '@carrot/shared/types'
import { formatConversionAmount, getConversionNoteKey } from '@carrot/shared/utils/unitConversions'

export interface ConvertedAmountInfo {
  showingOriginal: boolean
  amount: string
  originalAmount: string
  convertedAmount: string
  name: string
  titleKey: string
  convertedLabelKey: string
  noteKey: string
}

interface BuildConvertedAmountInfoParams {
  conversion: IngredientConversion
  quantity: string
  name: string
  servingScale: number
  unitSetting: string
  showingOriginal: boolean
}

export const buildConvertedAmountInfo = ({
  conversion,
  quantity,
  name,
  servingScale,
  unitSetting,
  showingOriginal,
}: BuildConvertedAmountInfoParams): ConvertedAmountInfo => {
  // An amount the recipe itself stated is always metric, whichever unit system the reader uses.
  const toUs = unitSetting === 'imperial' && conversion.source !== 'recipe'
  const conversionMode = toUs ? 'imperial' : 'metric'
  const originalFormatted = formatConversionAmount(conversion.original_qty, conversion.original_unit, servingScale)
  const convertedFormatted = formatConversionAmount(conversion.converted_qty, conversion.converted_unit, servingScale)

  const fromTitleKey = toUs ? 'conversion.titleFromMetric' : 'conversion.titleFromUs'

  return {
    showingOriginal,
    amount: quantity,
    originalAmount: showingOriginal ? quantity : originalFormatted,
    convertedAmount: showingOriginal ? convertedFormatted : quantity,
    name,
    titleKey: showingOriginal ? 'conversion.titleOriginal' : fromTitleKey,
    convertedLabelKey: toUs ? 'conversion.convertedToUs' : 'conversion.convertedToMetric',
    noteKey: getConversionNoteKey(conversion, conversionMode),
  }
}
