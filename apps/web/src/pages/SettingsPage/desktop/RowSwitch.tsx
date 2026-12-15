import { Switch } from '@heroui/react'

interface RowSwitchProps {
  label: string
  isSelected: boolean
  onChange: (value: boolean) => void
  isDisabled?: boolean
}

/** Toggle at the right of a settings row; `label` is its accessible name. */
const RowSwitch = ({
  label,
  isSelected,
  onChange,
  isDisabled = false,
}: RowSwitchProps) => (
  <Switch
    size="sm"
    aria-label={label}
    isSelected={isSelected}
    isDisabled={isDisabled}
    onChange={onChange}
    className="cursor-pointer"
  >
    <Switch.Control>
      <Switch.Thumb />
    </Switch.Control>
  </Switch>
)

export default RowSwitch
