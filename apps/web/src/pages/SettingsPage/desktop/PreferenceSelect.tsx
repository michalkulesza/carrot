import { useMemo } from 'react'
import MenuSelect from '../../../components/ContextMenu/MenuSelect'

interface PreferenceSelectProps {
  label: string
  value: string
  options: { key: string; label: string }[]
  onChange: (key: string) => void
}

/** Compact dropdown at the right of a settings row. */
const PreferenceSelect = ({
  label,
  value,
  options,
  onChange,
}: PreferenceSelectProps) => {
  const menuOptions = useMemo(
    () => options.map((option) => ({ id: option.key, label: option.label })),
    [options]
  )

  return (
    <MenuSelect
      label={label}
      value={value}
      options={menuOptions}
      onChange={onChange}
      className="w-44 shrink-0"
    />
  )
}

export default PreferenceSelect
