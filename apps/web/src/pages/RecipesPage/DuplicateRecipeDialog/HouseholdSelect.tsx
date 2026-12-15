import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { HouseholdOut } from '@carrot/shared/types'
import Avatar from '../../../components/Avatar'
import MenuSelect from '../../../components/ContextMenu/MenuSelect'

interface HouseholdSelectProps {
  households: HouseholdOut[]
  value: string
  disabled: boolean
  onChange: (id: string) => void
}

// The HOUSEHOLD field: a row showing the chosen household that opens the shared menu.
const HouseholdSelect = ({
  households,
  value,
  disabled,
  onChange,
}: HouseholdSelectProps) => {
  const { t } = useTranslation()
  const options = useMemo(
    () =>
      households.map((household) => ({
        id: household.id,
        label: household.name,
        icon: (
          <Avatar
            name={household.name}
            color={household.color}
            size="xs"
            shape="square"
            className="!h-[22px] !w-[22px] !rounded-[7px] !text-[9.5px]"
            decorative
          />
        ),
      })),
    [households]
  )

  return (
    <MenuSelect
      label={t('recipes.duplicateDialog.household')}
      value={value}
      options={options}
      disabled={disabled}
      placement="below-start"
      onChange={onChange}
    />
  )
}

export default HouseholdSelect
