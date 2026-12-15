import { memo, useCallback, useMemo, useState } from 'react'
import { View } from 'react-native'
import type { RecipeOut } from '@carrot/shared/types'
import { useTranslation } from 'react-i18next'
import { AppText, Card, Expandable } from '../../components/ui'
import type { IngredientSwapState } from './IngredientSwapContext'
import IngredientRow from './IngredientRow'
import type { IngredientGroup, ReadingMetrics, UnitView } from './helpers'
import { styles } from './styles'
import type { GroceryModeTransition } from './useGroceryRowAnimation'
import type { AnchorRef } from './useScrollAnchor'

interface IngredientGroupCardProps {
  group: IngredientGroup
  title: string
  groceryMode: boolean
  modeTransition: GroceryModeTransition
  selectedKeys: Set<string>
  onToggleSelected: (key: string) => void
  activeAllergens: string[]
  metrics: ReadingMetrics
  unitView: UnitView
  defaultExpanded: boolean
  // When provided, the parent owns the expanded state (survives remounts); otherwise it is local.
  expanded?: boolean
  onToggleGroup?: (key: string) => void
  lazyBody: boolean
  recipesById: Map<string, RecipeOut>
  swapState: IngredientSwapState
  registerAnchor?: (key: string) => AnchorRef
}

const IngredientGroupCard = ({
  group,
  title,
  groceryMode,
  modeTransition,
  selectedKeys,
  onToggleSelected,
  activeAllergens,
  metrics,
  unitView,
  defaultExpanded,
  expanded: controlledExpanded,
  onToggleGroup,
  lazyBody,
  recipesById,
  swapState,
  registerAnchor,
}: IngredientGroupCardProps) => {
  const { t } = useTranslation()
  const [localExpanded, setLocalExpanded] = useState(defaultExpanded)
  const expanded = controlledExpanded ?? localExpanded

  const cardStyle = useMemo(
    () => [styles.groupCard, !expanded && styles.groupCardCollapsed],
    [expanded],
  )
  const lastIndex = group.entries.length - 1

  const selectedCount = selectedKeys.size
  const total = group.entries.length
  const countLabel = groceryMode
    ? t('recipes.selectedOfTotal', { selected: selectedCount, total })
    : t('recipes.ingredientsCount', { count: total })
  const toggleLabel = `${title}. ${countLabel}`

  const groupKey = group.key
  const handleToggle = useCallback(() => {
    if (onToggleGroup) onToggleGroup(groupKey)
    else setLocalExpanded((value) => !value)
  }, [onToggleGroup, groupKey])

  const header = (
    <View style={styles.groupHeader}>
      <AppText variant="groupTitle" style={styles.groupTitle} numberOfLines={2}>
        {title}
      </AppText>
      <AppText variant="meta" tone="textTertiary" tabular>
        {countLabel}
      </AppText>
    </View>
  )

  return (
    <Card style={cardStyle}>
      <Expandable
        header={header}
        expanded={expanded}
        onToggle={handleToggle}
        accessibilityLabel={toggleLabel}
        unclipWhenExpanded
        lazy={lazyBody}
      >
        <View style={styles.groupBody}>
          {group.entries.map((entry, index) => (
            <IngredientRow
              key={entry.key}
              entry={entry}
              linkedRecipeTitle={entry.linkedRecipeId ? recipesById.get(entry.linkedRecipeId)?.title : undefined}
              highlighted={swapState.targetKey === entry.key}
              rewrite={swapState.rewrites.get(entry.key)}
              swapBusy={swapState.busy}
              isLast={index === lastIndex}
              groceryMode={groceryMode}
              modeTransition={modeTransition}
              selected={selectedKeys.has(entry.key)}
              onToggleSelected={onToggleSelected}
              activeAllergens={activeAllergens}
              metrics={metrics}
              unitView={unitView}
              anchorRef={
                expanded ? registerAnchor?.(`ing:${entry.componentIndex}:${entry.ingredientIndex}`) : undefined
              }
            />
          ))}
        </View>
      </Expandable>
    </Card>
  )
}

export default memo(IngredientGroupCard)
