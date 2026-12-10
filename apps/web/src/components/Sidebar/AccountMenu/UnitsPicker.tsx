import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { analytics } from '@carrot/shared/analytics'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { UnitSystem } from '@carrot/shared/types'
import SegmentedControl from '../../SegmentedControl'

type PickableUnits = Extract<UnitSystem, 'metric' | 'imperial'>

const UnitsPicker = () => {
  const { t } = useTranslation()
  const { preferences, update } = usePreferences()
  const { mutate: updatePreferences } = update
  const units: UnitSystem = preferences?.unit_system ?? 'metric'

  const options = useMemo(
    () => [
      { value: 'metric' as const, label: t('account.unitsMetric') },
      { value: 'imperial' as const, label: t('account.unitsUS') },
    ],
    [t]
  )

  const handleChange = useCallback(
    (next: PickableUnits) => {
      if (next === units) return

      analytics.track('units_changed', {
        units: next === 'imperial' ? 'us' : 'metric',
      })
      // The preferences hook applies the change optimistically and rolls it back on error.
      updatePreferences(
        { unit_system: next },
        {
          onError: () =>
            toast.danger(t('account.unitsFailed'), { timeout: 3000 }),
        }
      )
    },
    [units, updatePreferences, t]
  )

  return (
    <SegmentedControl<UnitSystem>
      options={options}
      value={units}
      onChange={handleChange as (value: UnitSystem) => void}
      ariaLabel={t('account.units')}
    />
  )
}

export default UnitsPicker
