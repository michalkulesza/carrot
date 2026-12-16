import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { HouseholdOut } from '@carrot/shared/types'
import { updateHousehold } from '../../../api/client'
import { useHousehold } from '../../../context/HouseholdContext'
import { buildColorSwatchStyle, PRESET_COLORS } from '../helpers'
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

  useEffect(() => {
    setName(household.name)
    setColor(household.color)
  }, [household.name, household.color])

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
      <h2 className="px-1 text-label-lg font-extrabold uppercase tracking-caps text-ink-tertiary">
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
          className="h-10 rounded-field border border-input-border bg-surface-raised px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-action/30"
        />
        <div
          role="radiogroup"
          aria-label={t('settings.colorLabel')}
          className="flex flex-wrap gap-2.5"
        >
          {PRESET_COLORS.map((candidate) => (
            <button
              key={candidate}
              type="button"
              role="radio"
              aria-checked={candidate === color}
              aria-label={candidate}
              className="size-8 cursor-pointer rounded-full border-2 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
              style={buildColorSwatchStyle(candidate, color)}
              onClick={() => setColor(candidate)}
            />
          ))}
        </div>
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
