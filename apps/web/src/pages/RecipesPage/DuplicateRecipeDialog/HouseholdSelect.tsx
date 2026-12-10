import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HouseholdOut } from '@carrot/shared/types'
import Avatar from '../../../components/Avatar'

interface HouseholdSelectProps {
  households: HouseholdOut[]
  value: string
  disabled: boolean
  onChange: (id: string) => void
}

const FIELD_CLASS =
  'flex h-10 w-full cursor-pointer items-center gap-2 rounded-xl bg-control px-3 text-left text-sm font-semibold text-ink transition-colors motion-reduce:transition-none hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-60 disabled:hover:bg-control'
const OPTION_CLASS =
  'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-ink transition-colors motion-reduce:transition-none hover:bg-control-hover focus-visible:bg-control-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action aria-selected:bg-action-tint'

// The HOUSEHOLD field: a row showing the chosen household that opens an inline list.
const HouseholdSelect = ({
  households,
  value,
  disabled,
  onChange,
}: HouseholdSelectProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const selected = households.find((h) => h.id === value) ?? households[0]

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        className={FIELD_CLASS}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Avatar
          name={selected.name}
          color={selected.color}
          size="xs"
          shape="square"
          className="!h-[22px] !w-[22px] !rounded-[7px] !text-[9.5px]"
          decorative
        />
        <span className="min-w-0 flex-1 truncate">{selected.name}</span>
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 text-ink-tertiary transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={t('recipes.duplicateDialog.household')}
          className="flex max-h-40 flex-col gap-0.5 overflow-y-auto rounded-xl bg-control p-1"
        >
          {households.map((h) => (
            <button
              key={h.id}
              type="button"
              role="option"
              aria-selected={h.id === selected.id}
              className={OPTION_CLASS}
              onClick={() => {
                onChange(h.id)
                setOpen(false)
              }}
            >
              <Avatar
                name={h.name}
                color={h.color}
                size="xs"
                shape="square"
                className="!h-[22px] !w-[22px] !rounded-[7px] !text-[9.5px]"
                decorative
              />
              <span className="min-w-0 flex-1 truncate">{h.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default HouseholdSelect
