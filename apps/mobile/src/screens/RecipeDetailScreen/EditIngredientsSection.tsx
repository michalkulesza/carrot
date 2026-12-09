import { memo, useMemo } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { SectionHeader } from '../../components/ui'
import EditIngredientGroupCard from './EditIngredientGroupCard'
import { getReadingMetrics, type EditComponent } from './helpers'
import { HEADER_PILL_HEIGHT } from './ingredientRowLayout'
import { styles } from './styles'
import type { AnchorRef } from './useScrollAnchor'

interface EditIngredientsSectionProps {
  components: EditComponent[]
  checkingLines: boolean[][] | null
  showOriginalUnitsCaption?: boolean
  onNameChange: (ci: number, name: string) => void
  onOpenIngredient: (ci: number, ii: number) => void
  onAddIngredient: (ci: number) => void
  fontSizeIndex: number
  registerAnchor?: (key: string) => AnchorRef
}

const SECTION_TOP_GAP = 32

const EditIngredientsSection = ({
  components,
  checkingLines,
  showOriginalUnitsCaption = false,
  onNameChange,
  onOpenIngredient,
  onAddIngredient,
  fontSizeIndex,
  registerAnchor,
}: EditIngredientsSectionProps) => {
  const { t } = useTranslation()

  const metrics = useMemo(() => getReadingMetrics(fontSizeIndex), [fontSizeIndex])
  const multiComponent = components.length > 1

  return (
    <>
      <SectionHeader
        title={t('recipes.sectionIngredients')}
        count={showOriginalUnitsCaption ? t('recipes.edit.originalUnits') : undefined}
        topGap={SECTION_TOP_GAP}
        trailingMinHeight={HEADER_PILL_HEIGHT}
      />
      {/* Same slot the read form reserves for the link / conversion legend. */}
      <View style={styles.linkLegendSlot} />
      {components.map((comp, ci) => (
        <EditIngredientGroupCard
          key={ci}
          comp={comp}
          checkingLines={checkingLines?.[ci]}
          ci={ci}
          multiComponent={multiComponent}
          metrics={metrics}
          onNameChange={onNameChange}
          onOpenIngredient={onOpenIngredient}
          onAddIngredient={onAddIngredient}
          registerAnchor={registerAnchor}
        />
      ))}
    </>
  )
}

export default memo(EditIngredientsSection)
