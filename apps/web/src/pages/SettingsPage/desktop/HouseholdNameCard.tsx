import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { HouseholdOut } from '@carrot/shared/types'
import { updateHousehold } from '../../../api/client'
import { useHousehold } from '../../../context/useHousehold'
import { FIELD_FOCUS_RING } from '../../../utils/focusRing'
import ColorSwatchPicker from '../ColorSwatchPicker'
import RowButton from './RowButton'

const MAX_NAME_LENGTH = 100

interface HouseholdNameCardProps {
  household: HouseholdOut
}

const HouseholdNameCard = ({ household }: HouseholdNameCardProps) => {
  const { t } = useTranslation()
  const { refetchHouseholds } = useHousehold()
  const [name, setName] = useState(household.name)
  const [color, setColor] = useState(household.color)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const trimmed = name.trim()
  const dirty = trimmed !== household.name || color !== household.color

  // Follow the saved values when they change underneath the form.
  const savedKey = JSON.stringify([household.name, household.color])
  const [prevSavedKey, setPrevSavedKey] = useState(savedKey)
  if (savedKey !== prevSavedKey) {
    setPrevSavedKey(savedKey)
    setName(household.name)
    setColor(household.color)
  }

  const handleSave = useCallback(async () => {
    if (!dirty || !trimmed || savingRef.current) return

    savingRef.current = true
    setSaving(true)
    try {
      await updateHousehold(household.id, { name: trimmed, color })
      toast.success(t('settings.saved'), { timeout: 2000 })
      refetchHouseholds()
    } catch (e) {
      toast.danger(
        e instanceof Error ? e.message : t('settings.failedToSave'),
        {
          timeout: 3000,
        }
      )
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [dirty, trimmed, household.id, color, refetchHouseholds, t])

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-1 text-label font-extrabold uppercase tracking-caps text-ink-tertiary">
        {t('settingsPage.household.nameAndColour')}
      </h2>
      <div className="flex flex-col gap-4 rounded-card border border-line bg-surface-raised p-5 shadow-segment">
        <input
          type="text"
          aria-label={t('settings.nameLabel')}
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleSave()
          }}
          className={`h-10 rounded-field border border-input-border bg-surface-raised px-3 text-input md:text-sm text-ink ${FIELD_FOCUS_RING}`}
        />
        <ColorSwatchPicker
          value={color}
          onChange={setColor}
          ariaLabel={t('settings.colorLabel')}
          className="gap-2.5"
        />
        <RowButton
          tone="accent"
          onClick={handleSave}
          disabled={saving || !dirty || !trimmed}
          className="self-start"
        >
          {t('settings.saveChanges')}
        </RowButton>
      </div>
    </section>
  )
}

export default HouseholdNameCard
