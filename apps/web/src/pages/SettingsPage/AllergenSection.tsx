import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Disclosure } from '@heroui/react'
import {
  ALLERGEN_KEYS,
  INTOLERANCE_KEYS,
} from '@carrot/shared/utils/allergenKeys'
import CheckboxGroup from './CheckboxGroup'
import CountPill from './CountPill'
import { useAllergenAutosave } from './useAllergenAutosave'

interface AllergenSectionProps {
  allergens: string[]
  scopeLabel: string
  onSave: (data: string[]) => Promise<void>
}

const AllergenSection = ({
  allergens,
  scopeLabel,
  onSave,
}: AllergenSectionProps) => {
  const { t } = useTranslation()
  const { predefined, toggle: togglePredefined } = useAllergenAutosave(
    allergens,
    onSave
  )

  const allergenCount = useMemo(
    () => ALLERGEN_KEYS.filter((key) => predefined.includes(key)).length,
    [predefined]
  )
  const intoleranceCount = useMemo(
    () => INTOLERANCE_KEYS.filter((key) => predefined.includes(key)).length,
    [predefined]
  )

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-ink-tertiary">{scopeLabel}</p>

      <div className="flex flex-col divide-y divide-divider">
        <Disclosure>
          <Disclosure.Heading>
            <Disclosure.Trigger className="w-full flex items-center justify-between py-2 text-sm font-medium text-ink-body">
              <span className="flex items-center gap-2">
                {t('settings.allergens')}
                <CountPill count={allergenCount} />
              </span>
              <Disclosure.Indicator />
            </Disclosure.Trigger>
          </Disclosure.Heading>
          <Disclosure.Content>
            <Disclosure.Body className="pb-3">
              <CheckboxGroup
                keys={ALLERGEN_KEYS}
                namespace="allergens"
                predefined={predefined}
                onToggle={togglePredefined}
              />
            </Disclosure.Body>
          </Disclosure.Content>
        </Disclosure>

        <Disclosure>
          <Disclosure.Heading>
            <Disclosure.Trigger className="w-full flex items-center justify-between py-2 text-sm font-medium text-ink-body">
              <span className="flex items-center gap-2">
                {t('settings.intolerances')}
                <CountPill count={intoleranceCount} />
              </span>
              <Disclosure.Indicator />
            </Disclosure.Trigger>
          </Disclosure.Heading>
          <Disclosure.Content>
            <Disclosure.Body className="pb-3">
              <CheckboxGroup
                keys={INTOLERANCE_KEYS}
                namespace="intolerances"
                predefined={predefined}
                onToggle={togglePredefined}
              />
            </Disclosure.Body>
          </Disclosure.Content>
        </Disclosure>
      </div>
    </div>
  )
}

export default AllergenSection
