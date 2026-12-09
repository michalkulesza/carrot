import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { SectionHeader } from '../../components/ui'
import EditIngredientGroupCard from './EditIngredientGroupCard'
import type { EditComponent } from './helpers'
import type { AnchorRef } from './useScrollAnchor'

interface EditIngredientsSectionProps {
  components: EditComponent[]
  checkingLines: boolean[][] | null
  showOriginalUnitsCaption?: boolean
  onNameChange: (ci: number, name: string) => void
  onOpenIngredient: (ci: number, ii: number) => void
  onAddIngredient: (ci: number) => void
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
  registerAnchor,
}: EditIngredientsSectionProps) => {
  const { t } = useTranslation()

  const multiComponent = components.length > 1

  return (
    <>
      <SectionHeader
        title={t('recipes.sectionIngredients')}
        count={showOriginalUnitsCaption ? t('recipes.edit.originalUnits') : undefined}
        topGap={SECTION_TOP_GAP}
      />
      {components.map((comp, ci) => (
        <EditIngredientGroupCard
          key={ci}
          comp={comp}
          checkingLines={checkingLines?.[ci]}
          ci={ci}
          multiComponent={multiComponent}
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
