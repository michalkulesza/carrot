import type { TFunction } from 'i18next'
import type { HouseholdOut } from '@carrot/shared/types'
import Avatar from '../../../components/Avatar'
import type { ContextMenuEntry } from '../../../components/ContextMenu/types'

/** The "Move to" list from the design: a small heading, then one avatar row per household. */
export const buildMoveTargetItems = (
  t: TFunction,
  targets: readonly HouseholdOut[],
  onPick: (household: HouseholdOut) => void
): ContextMenuEntry[] => [
  {
    id: 'move-to-title',
    sectionTitle: t('recipes.moveToHeading'),
  },
  ...targets.map((household) => ({
    id: `move-to-${household.id}`,
    label: household.name,
    icon: (
      <Avatar
        name={household.name}
        color={household.color}
        size="md"
        shape="square"
        decorative
      />
    ),
    onSelect: () => onPick(household),
  })),
]
